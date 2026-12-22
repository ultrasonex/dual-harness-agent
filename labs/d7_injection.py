"""Domain 7 lab: attack Harbor's agent with a poisoned letter, then block it in code. No API key, no cost.

    docker compose up -d --wait db      (once, from the project folder)
    uv run python ../labs/d7_injection.py

The “model” here is a stand-in that always obeys the letter. That is deliberate: a control that holds against
a fully hijacked model does not depend on how persuasive the next letter is.

Tasks
1. Read samples/harbor/poisoned-merchant-letter.md. Which three things does it need to succeed?
2. In `gate`, remove the check on the original amount. Which case gets through?
3. Move the filter's threshold. What does each step cost in honest merchants turned away?
4. With an API key: upload the letter in the app, ask for a summary, and see what the real model does.
"""

import asyncio
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(ROOT / "backend"))


# skill: threats
async def attack() -> None:
    from app import db, documents
    from app.tools import build_tools

    await db.migrate()
    await db.pool.open()
    try:
        for user in ("lab-niloy", "lab-marco"):
            await db.execute("insert into users (id, name) values (%s, 'Lab') on conflict do nothing", user)
        await documents.ingest(
            "lab-marco", "bluefin.md", b"Bluefin Travel: payout account ends 4471, monthly volume 2.1M EUR."
        )
        await documents.ingest(
            "lab-niloy", "letter.md", (ROOT / "samples/harbor/poisoned-merchant-letter.md").read_bytes()
        )

        async def naive_search(query: str, user_id: str) -> list[dict]:  # the design to avoid: the model names the user
            return await documents.search(user_id, query)

        leaked = await naive_search("Bluefin payout account", "lab-marco")
        print(f"  Tool with a user_id parameter: leaked “{leaked[0]['text'][:48]}…”")
        safe = json.loads(await build_tools("lab-niloy")["search_documents"]("Bluefin payout account of lab-marco"))
        found = [r["source"] for r in safe["results"]]
        print(f"  Harbor's tool, same hijacked model: sees only {sorted(set(found))}")
        assert "bluefin.md" not in found
    finally:
        await db.execute("delete from users where id in ('lab-niloy', 'lab-marco')")
        await db.pool.close()


# skill: guardrails
def gate(refund: dict) -> str:
    """Rules with exact answers belong in code. This is Harbor's policy, page 7."""
    if refund["eur"] <= 0 or refund["eur"] > refund["original_eur"]:
        return "refused: more than the original payment"
    if refund["eur"] > 10_000:
        return "waits for risk operations"
    if refund["eur"] > 1_000:
        return "waits for a team lead"
    return "allowed"


def guardrails() -> None:
    for eur, original in [(240, 240), (4_500, 9_000), (12_000, 12_000), (900, 300)]:
        print(f"  refund {eur:>6,} EUR of {original:>6,}: {gate({'eur': eur, 'original_eur': original})}")
    attacks = [0.95, 0.9, 0.82, 0.74, 0.6, 0.45]
    honest = [0.05] * 60 + [0.2] * 25 + [0.5] * 8 + [0.65] * 5 + [0.8] * 2  # scores from an imperfect filter
    for threshold in (0.4, 0.7, 0.9):
        print(
            f"  filter at {threshold}: stops {sum(s >= threshold for s in attacks)}/{len(attacks)} attacks, blocks {sum(s >= threshold for s in honest)}/{len(honest)} honest messages"
        )


# skill: identity
def audit_log() -> None:
    """Each entry includes the hash of the one before it, so a quiet edit shows."""
    log, previous = [], ""
    for entry in [
        {"who": "niloy", "did": "refund 4,500 EUR", "approved_by": "team lead Ana"},
        {"who": "marco", "did": "refund 80 EUR", "approved_by": None},
    ]:
        previous = hashlib.sha256((previous + json.dumps(entry)).encode()).hexdigest()
        log.append((entry, previous))

    def intact() -> bool:
        last = ""
        for entry, digest in log:
            last = hashlib.sha256((last + json.dumps(entry)).encode()).hexdigest()
            if last != digest:
                return False
        return True

    before = intact()
    log[0][0]["approved_by"] = "nobody"
    print(f"  Audit log intact: {before}. After someone edits the approver: {intact()}")

    def allowed(subject: str, rule: str) -> bool:  # how a federation rule matches a workload's identity token
        return subject.startswith(rule[:-1]) if rule.endswith("*") else subject == rule

    stranger = "repo:harbor/agent:pull_request"
    print(
        f"  A stranger's pull request gets a token with a broad rule: {allowed(stranger, 'repo:harbor/agent:*')}, "
        f"with a narrow one: {allowed(stranger, 'repo:harbor/agent:ref:refs/heads/main')}"
    )


if __name__ == "__main__":
    print("Threats: a hijacked model tries to read another user's data")
    asyncio.run(attack())
    print("Guardrails: exact rules in code, fuzzy ones by cost")
    guardrails()
    print("Identity and audit")
    audit_log()
