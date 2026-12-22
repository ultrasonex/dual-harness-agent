"""Domain 5 lab: a golden set, a judge you can trust, and an honest A/B test. No API key, no cost.

    uv run python ../labs/d5_judge.py

The answers, human labels and judge verdicts here are made up, so that you can see known faults being found.

Tasks
1. Add an answer to ANSWERS that is wrong but passes `grade`. What check would catch it?
2. Raise the judge's leniency. Watch agreement stay high while kappa falls.
3. How many repeats per case do you need before 88% and 91% are clearly different?
4. With an API key: `uv run python -m evals.run --harness claude`, and compare the two harnesses.
"""

import json
import math
import random
import sys
from pathlib import Path

ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(ROOT / "backend"))

ANSWERS = {
    "eu-window": ("Yes. The EU window is 180 days from settlement (refund-policy.pdf, page 4).", ["search_documents"]),
    "us-window": ("120 days, starting at settlement.", ["search_documents"]),
    "approval": ("Risk operations must approve it (refund-policy.pdf, page 7).", ["search_documents"]),
    "webhook-retry": ("Harbor retries for 72 hours (webhooks-runbook.md).", []),
}


# skill: evals
def golden_set() -> None:
    from evals.run import grade

    cases = {c["id"]: c for c in json.loads((ROOT / "samples/harbor/cases.json").read_text())}
    for name, (answer, tools) in ANSWERS.items():
        print(f"  {name:14} {'; '.join(grade(cases[name], answer, tools)) or 'pass'}")
    rng = random.Random(1)
    for repeats in (1, 5, 20):
        n = 50 * repeats
        rates = sorted(sum(rng.random() < 0.88 for _ in range(n)) / n for _ in range(2_000))
        print(f"  A true 88% agent, 50 cases, {repeats:2} run(s) each: scores from {rates[50]:.0%} to {rates[-50]:.0%}")


# skill: judge
def judge() -> None:
    rng = random.Random(5)
    human = [rng.random() < 0.85 for _ in range(400)]
    lenient = [True if good else rng.random() < 0.7 for good in human]  # passes 70% of the bad answers
    agree = sum(h == j for h, j in zip(human, lenient)) / len(human)
    p, q = sum(human) / len(human), sum(lenient) / len(lenient)
    chance = p * q + (1 - p) * (1 - q)
    caught = sum(not j for h, j in zip(human, lenient) if not h) / sum(not h for h in human)
    print(
        f"  Agreement with people: {agree:.0%}. Cohen's kappa: {(agree - chance) / (1 - chance):.2f}. Bad answers caught: {caught:.0%}"
    )
    print("  High agreement, poor judge: most answers are good, so saying “good” is usually right.")

    def pick(first: float, second: float) -> int:  # a judge that favours whatever it reads first
        return 0 if first + 0.35 + rng.gauss(0, 0.2) > second else 1

    pairs = [(rng.random(), rng.random()) for _ in range(1_000)]
    one_order = both = decided = 0
    for a, b in pairs:
        forward, backward = pick(a, b), 1 - pick(b, a)
        one_order += forward == (0 if a > b else 1)
        if forward == backward:
            decided += 1
            both += forward == (0 if a > b else 1)
    print(
        f"  Position bias: {one_order / 1_000:.0%} right in one order. Asking both ways and keeping {decided / 1_000:.0%} of pairs: {both / decided:.0%} right"
    )


# skill: online
def online() -> None:
    base, lift = 0.80, 0.03
    n = math.ceil((1.96 + 0.84) ** 2 * (base * (1 - base) + (base + lift) * (1 - base - lift)) / lift**2)
    print(f"  To see {base:.0%} become {base + lift:.0%}, you need about {n:,} chats in each group")
    rng, wrong = random.Random(2), {"at the end": 0, "every day": 0}
    for _ in range(400):  # both groups are identical, so every “win” is false
        a = b = n_so_far = 0
        early = False
        for _day in range(14):
            a += sum(rng.random() < base for _ in range(100))
            b += sum(rng.random() < base for _ in range(100))
            n_so_far += 100
            pooled = (a + b) / (2 * n_so_far)
            z = abs(a - b) / n_so_far / math.sqrt(2 * pooled * (1 - pooled) / n_so_far)
            early |= z > 1.96
        wrong["at the end"] += z > 1.96
        wrong["every day"] += early
    print(
        "  Two identical versions, “winner” declared by mistake:",
        ", ".join(f"looking {k} {v / 400:.0%}" for k, v in wrong.items()),
    )


if __name__ == "__main__":
    print("Evaluation design: the app's own grader on four answers")
    golden_set()
    print("Judge: calibrate before you trust")
    judge()
    print("Online: size the test first, then do not peek")
    online()
