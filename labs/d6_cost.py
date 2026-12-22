"""Domain 6 lab: the bill tripled and the first word is late. No API key, no cost.

    uv run python ../labs/d6_cost.py

Prices are USD per million tokens, checked on 22 December 2026. Update PRICE before you use this at work:
https://platform.claude.com/docs/en/about-claude/pricing

Tasks
1. Find the line in `broken_request` that breaks the cache, then fix it and run again.
2. How good must the cheap model be before routing pays? Change `cheap_solves`.
3. Which gives the user a faster first word: a shorter answer or fewer turns before it?
"""

import asyncio
import json
import time

PRICE = {  # input, output, cache read
    "claude-opus-5-6": (4.00, 20.00, 0.20),
    "claude-sonnet-5-6": (2.00, 10.00, 0.10),
}
WRITE = 1.25  # a five-minute cache write costs 1.25 times the input price


# skill: cost
def reply_cost(
    model: str, cached: bool, turns: int = 3, prefix: int = 8_000, per_turn: int = 2_000, output: int = 250
) -> float:
    price_in, price_out, price_read = PRICE[model]
    total, known = 0.0, 0
    for turn in range(turns):
        size = prefix + per_turn * turn
        total += (known * price_read + (size - known) * price_in * WRITE) if cached else size * price_in
        total += output * price_out
        known = size if cached else 0
    return total / 1e6


def broken_request(second: int) -> dict:
    return {
        "tools": [{"name": "search_documents"}, {"name": "save_memory"}],
        "system": f"The time is 09:00:{second:02}. You are Harbor's support agent. " + "Policy text. " * 40,
        "messages": [{"role": "user", "content": "How long is the EU refund window?"}],
    }


def first_difference(a: dict, b: dict) -> str:
    """Compare in cache order: tools, then system, then messages."""
    for part in ("tools", "system", "messages"):
        x, y = json.dumps(a[part]), json.dumps(b[part])
        if x != y:
            at = next((i for i, (p, q) in enumerate(zip(x, y)) if p != q), min(len(x), len(y)))
            return f"“{part}”, character {at}: …{x[max(0, at - 18) : at + 6]}…"
    return "nothing: the cache can match"


def costs() -> None:
    model, replies = "claude-opus-5-6", 30_000
    for name, cached in (("cache working", True), ("cache broken", False)):
        each = reply_cost(model, cached)
        print(f"  {name:14} ${each:.4f} a reply, ${each * replies:,.0f} a month")
    print(f"  Two requests first differ in {first_difference(broken_request(1), broken_request(2))}")
    cheap, strong, cheap_solves = reply_cost("claude-sonnet-5-6", True), reply_cost(model, True), 0.85
    print(
        f"  Always the strong model: ${strong:.4f}. Cheap first, strong when it fails: ${cheap + (1 - cheap_solves) * strong:.4f} (if you can tell that it failed)"
    )
    print(
        f"  Grading 40,000 answers overnight: ${40_000 * reply_cost(model, False, 1):,.0f} live, ${20_000 * reply_cost(model, False, 1):,.0f} as a batch"
    )


# skill: latency
async def latency() -> None:
    async def lookup() -> None:
        await asyncio.sleep(0.2)

    start = time.perf_counter()
    for _ in range(3):
        await lookup()
    middle = time.perf_counter()
    await asyncio.gather(lookup(), lookup(), lookup())
    print(f"  Three lookups: {middle - start:.1f} s in turn, {time.perf_counter() - middle:.1f} s together")
    think, tool, words, speed = 1.5, 0.5, 400, 80
    first = 2 * (think + tool) + think
    print(
        f"  Two tool turns, then {words} tokens at {speed}/s (example numbers): first word at {first:.1f} s, last at {first + words / speed:.1f} s"
    )
    print(
        f"  Half the answer: first word still at {first:.1f} s. One tool turn fewer: first word at {first - think - tool:.1f} s"
    )


if __name__ == "__main__":
    print("Cost: the same reply, with and without the cache")
    costs()
    print("Latency: what moves the first word?")
    asyncio.run(latency())
