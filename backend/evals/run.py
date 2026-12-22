"""Run Harbor's test cases through a harness and grade the answers. Calls the Claude API and costs money.

    uv run python -m evals.run --harness claude --min-pass 0.9
"""
import argparse
import asyncio
import json
import sys
from pathlib import Path
from uuid import uuid4

from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver

from app import db, documents
from app.chat import HARNESSES
from app.harness.base import HarnessError, Turn

HARBOR = Path(__file__).parents[2] / "samples" / "harbor"
DOCUMENTS = ("refund-policy.pdf", "webhooks-runbook.md", "payments-api.md")


# region: grade
def grade(case: dict, answer: str, tools: list[str]) -> list[str]:
    """Return what is wrong with an answer. Cheap checks first; an LLM judge is for what these cannot see."""
    lower, problems = answer.lower(), []
    problems += [f"missing '{text}'" for text in case.get("expect", []) if text.lower() not in lower]
    if options := case.get("expect_any"):
        problems += [] if any(text in lower for text in options) else ["does not admit the documents lack this"]
    if (source := case.get("source")) and source not in answer:
        problems.append(f"does not cite {source}")
    if "search_documents" not in tools:
        problems.append("answered without searching the documents")
    return problems
# endregion


async def run_case(user: str, harness: str, case: dict) -> dict:
    answer, tools, cost = "", [], 0.0
    try:
        async for event in HARNESSES[harness].run(Turn(user, str(uuid4()), False, case["question"], False)):
            if event["type"] == "text":
                answer += event["text"]
            elif event["type"] == "tool_start":
                tools.append(event["name"])
            elif event["type"] == "done":
                cost = event["cost_usd"]
        problems = grade(case, answer, tools)
    except HarnessError as failure:
        problems = [f"failed: {failure.kind}"]
    return {"id": case["id"], "problems": problems, "answer": answer, "tools": tools, "cost_usd": cost}


async def main(harness: str, min_pass: float, output: Path | None) -> int:
    await db.migrate()
    await db.pool.open()
    await AsyncPostgresSaver(db.pool).setup()
    user = f"eval-{uuid4().hex[:8]}"
    await db.execute("insert into users (id, name) values (%s, 'Eval')", user)
    try:
        for name in DOCUMENTS:
            await documents.ingest(user, name, (HARBOR / name).read_bytes())
        limit = asyncio.Semaphore(3)

        async def limited(case):
            async with limit:
                return await run_case(user, harness, case)

        results = await asyncio.gather(*map(limited, json.loads((HARBOR / "cases.json").read_text())))
    finally:
        await db.execute("delete from users where id = %s", user)
        await db.pool.close()
    for result in results:
        print("PASS" if not result["problems"] else "FAIL", result["id"], "; ".join(result["problems"]))
    passed = sum(not result["problems"] for result in results) / len(results)
    print(f"{harness}: {passed:.0%} passed, ${sum(r['cost_usd'] for r in results):.3f}")
    if output:
        output.write_text(json.dumps(results, indent=1))
    return 0 if passed >= min_pass else 1


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--harness", choices=sorted(HARNESSES), required=True)
    parser.add_argument("--min-pass", type=float, default=0.9)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    sys.exit(asyncio.run(main(args.harness, args.min_pass, args.output)))
