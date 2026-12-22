"""Domain 1 lab: a dispute that survives a crash. No API key, no cost.

    uv run python ../labs/d1_durable.py

Tasks
1. Before reading the output, predict how many refunds the first run makes.
2. Move the checkpoint before the refund. Which new failure do you create?
3. In COMPARE, set workers_share_facts to True. When does the supervisor stop being worth it?
4. Extension with an account: build the same agent on Managed Agents and list what you no longer maintain.
   https://platform.claude.com/docs/en/managed-agents/quickstart
"""

import asyncio
import json
import subprocess
import sys
import tempfile
import time
from pathlib import Path

STEPS = ["read_case", "check_policy", "issue_refund", "write_reply", "close_case"]


# skill: durable
def work(folder: Path, idempotent: bool, crash: bool) -> None:
    """Run the steps in a separate process, so that a crash is a real crash."""
    state, ledger = folder / "checkpoint.json", folder / "ledger.json"
    done = json.loads(state.read_text()) if state.exists() else []
    for step in STEPS[len(done) :]:
        if step == "issue_refund":
            refunds = json.loads(ledger.read_text()) if ledger.exists() else []
            key = "case-17:issue_refund"
            if not (idempotent and any(r["key"] == key for r in refunds)):  # the payment service checks the key
                refunds.append({"key": key, "eur": 240})
                ledger.write_text(json.dumps(refunds))
            if crash:
                sys.exit("killed after the refund, before the checkpoint")
        done.append(step)
        state.write_text(json.dumps(done))


def crash_and_resume(idempotent: bool) -> int:
    with tempfile.TemporaryDirectory() as folder:
        for crash in ("crash", "ok"):
            subprocess.run(
                [sys.executable, __file__, "work", folder, str(int(idempotent)), crash], stderr=subprocess.DEVNULL
            )
        assert json.loads((Path(folder) / "checkpoint.json").read_text()) == STEPS, "the resumed run must finish"
        return len(json.loads((Path(folder) / "ledger.json").read_text()))


# skill: orchestration
async def orchestrate() -> None:
    async def worker(name: str, brief: str) -> str:
        await asyncio.sleep(0.3)  # stands in for a model call
        return f"{name}: {brief or 'NO BRIEF, had to guess'}"

    start = time.perf_counter()
    evidence, policy = await asyncio.gather(
        worker("evidence", "case 17, parcel 881"), worker("policy", "EU, card, day 150")
    )
    reply = await worker("reply", f"use [{evidence}] and [{policy}]")
    print(f"  Two independent workers together, then the reply: {time.perf_counter() - start:.1f} s instead of 0.9 s")
    print(f"  {reply}")


# skill: selection
COMPARE = {"facts": 6_000, "report": 400, "answer": 500, "workers_share_facts": False}


def compare_designs() -> None:
    """Rough input tokens for one dispute that needs three separate pieces of evidence."""
    facts, report, answer = COMPARE["facts"], COMPARE["report"], COMPARE["answer"]
    single = sum(1_500 + facts * read for read in range(4))  # every turn resends what was read so far
    workflow = 3 * (800 + facts) + 800 + 3 * report
    reads = 3 if COMPARE["workers_share_facts"] else 1
    supervisor = 1_500 + 3 * (1_500 + facts * reads + 1_500) + 1_500 + 3 * report + answer
    for name, tokens, fit in [
        ("single agent", single, "the path is unknown"),
        ("workflow", workflow, "the path is always the same"),
        ("supervisor", supervisor, "parts are independent and bulky"),
    ]:
        print(f"  {name:13} {tokens:>7,} input tokens. Choose it when {fit}.")


# skill: context
def context_growth(turns: int = 40, per_turn: int = 2_000, limit: int = 30_000) -> None:
    def total(compact: bool) -> int:
        history = paid = 0
        for _ in range(turns):
            history += per_turn
            if compact and history > limit:
                history = 3_000  # the summary that replaces older turns
            paid += history
        return paid

    print(f"  {turns} turns without compaction: {total(False):,} input tokens. With compaction: {total(True):,}.")
    print("  Decisions that must survive a summary belong in a file or a table, not only in the chat.")


def main() -> None:
    print("Durable execution: crash after the refund, then resume")
    for idempotent in (False, True):
        count = crash_and_resume(idempotent)
        print(f"  {'With' if idempotent else 'Without'} an idempotency key: {count} refund(s)")
        assert count == (1 if idempotent else 2)
    print("Orchestration: order follows dependencies")
    asyncio.run(orchestrate())
    print("Architecture selection: the same dispute in three designs (rough model)")
    compare_designs()
    print("Context: what forty turns cost")
    context_growth()


if __name__ == "__main__":
    if sys.argv[1:2] == ["work"]:
        work(Path(sys.argv[2]), sys.argv[3] == "1", sys.argv[4] == "crash")
    else:
        main()
