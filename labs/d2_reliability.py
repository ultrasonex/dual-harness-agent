"""Domain 2 lab: failures, crowds, change and missed policy answers. No API key, no cost.
The first run downloads a small reranking model (about 80 MB) from Hugging Face.

    uv run python ../labs/d2_reliability.py

Tasks
1. Remove the jitter in `retry_times`. What happens to the busiest moment?
2. Set the bulk tenant's quota to 20. Who pays for it?
3. Make version B only two points worse. How many requests does the canary need to notice?
4. Add your own question to QUESTIONS that only keyword search finds, and one that only meaning finds.
"""

import asyncio
import math
import random
import re
import sys
from collections import Counter, deque
from pathlib import Path

ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(ROOT / "backend"))
random.seed(7)


# skill: resilience
def next_step(status: int, stop_reason: str | None) -> str:
    """Rate limits, refusals and full contexts look similar in a log and need different answers."""
    if status in (429, 500, 529):
        return "wait and retry"
    if status != 200:
        return "stop: a retry cannot fix this"
    return {
        "end_turn": "use it",
        "tool_use": "run the tool",
        "pause_turn": "send it back unchanged",
        "max_tokens": "continue: it is cut off",
        "refusal": "fall back to another model",
        "model_context_window_exceeded": "compact, then retry",
    }.get(stop_reason or "", "stop: unknown reason")


def retry_times(clients: int, jitter: bool) -> int:
    """How many of the clients retry in the same busiest 100 ms?"""
    moments = Counter()
    for _ in range(clients):
        for attempt in range(4):
            wait = 2**attempt
            moments[round((random.uniform(0, wait) if jitter else wait) * 10)] += 1
    return max(moments.values())


def breaker(calls: int = 30, down_for: int = 25, timeout: int = 30) -> tuple[int, int]:
    """Seconds spent waiting on a dead service, without and with a circuit breaker."""
    without = min(calls, down_for) * timeout
    waited = failures = 0
    for call in range(calls):
        is_open = failures >= 3 and call % 10 != 0  # when open, let one call in ten test for recovery
        if not is_open:
            failed = call < down_for
            waited += timeout * failed
            failures = failures + 1 if failed else 0
    return without, waited


# skill: throughput
def longest_wait(fair: bool, quota: int = 3) -> int:
    """One tenant sends 200 requests, nine send one each. Ten requests are served per tick."""
    jobs = [("bulk", i) for i in range(200)] + [(f"tenant{i}", 0) for i in range(9)]
    queue, tick, worst = deque(jobs), 0, 0
    while queue:
        tick, served, later = tick + 1, Counter(), []
        while queue and served.total() < 10:
            tenant, n = queue.popleft()
            if fair and served[tenant] >= quota:
                later.append((tenant, n))
                continue
            served[tenant] += 1
            if tenant != "bulk":
                worst = max(worst, tick)
        queue.extendleft(reversed(later))
    return worst


# skill: change
def canary(quality_a: float, quality_b: float, share: float = 0.05, needed: int = 150) -> tuple[int, int]:
    """Send a share of traffic to B. Roll back when B is clearly worse. Returns (requests seen by B, all requests)."""
    good, seen = Counter(), Counter()
    for request in range(1, 100_001):
        version = "B" if random.random() < share else "A"
        seen[version] += 1
        good[version] += random.random() < (quality_b if version == "B" else quality_a)
        if seen["B"] >= needed:
            a, b = good["A"] / seen["A"], good["B"] / seen["B"]
            error = math.sqrt(a * (1 - a) / seen["A"] + b * (1 - b) / seen["B"])
            if b < a - 3 * error:
                return seen["B"], request
    return seen["B"], 100_000


async def remote_tools() -> None:
    """A real remote MCP server with two tool versions. Who is asking comes from a checked token, never from the model."""
    import uvicorn
    from mcp import Client
    from mcp.client.streamable_http import streamable_http_client
    from mcp.server.auth.middleware.auth_context import get_access_token
    from mcp.server.auth.provider import AccessToken
    from mcp.server.auth.settings import AuthSettings
    from mcp.server.mcpserver import MCPServer
    from mcp.shared._httpx_utils import create_mcp_http_client

    users = {"token-niloy": "niloy", "token-marco": "marco"}  # stands in for your identity provider
    tickets = {"niloy": ["T-1 payout late"], "marco": ["T-2 webhook twice"]}
    used = Counter()

    url = "http://127.0.0.1:8877"

    class Tokens:
        async def verify_token(self, token: str) -> AccessToken | None:
            return (
                AccessToken(token=token, client_id=users[token], scopes=["tickets"], resource=f"{url}/mcp")
                if token in users
                else None
            )

    server = MCPServer(
        "tickets",
        token_verifier=Tokens(),
        log_level="ERROR",
        auth=AuthSettings(
            issuer_url=url, resource_server_url=f"{url}/mcp", required_scopes=["tickets"], validate_token_resource=True
        ),
    )

    def find(version: str, text: str) -> str:
        used[version] += 1
        return (
            ", ".join(t for t in tickets[get_access_token().client_id] if text.lower() in t.lower())
            or "No ticket matches."
        )

    @server.tool()
    def find_ticket(q: str) -> str:
        """Old version. Use find_ticket_v2."""
        return find("v1", q)

    @server.tool()
    def find_ticket_v2(query: str) -> str:
        """Find the signed-in user's support tickets by words in the title."""
        return find("v2", query)

    async def call(token: str, name: str, arguments: dict) -> str:
        async with create_mcp_http_client(headers={"Authorization": f"Bearer {token}"}) as http:
            async with Client(streamable_http_client(f"{url}/mcp", http_client=http)) as client:
                return (await client.call_tool(name, arguments)).content[0].text

    web = uvicorn.Server(uvicorn.Config(server.streamable_http_app(), port=8877, log_level="critical"))
    task = asyncio.create_task(web.serve())
    while not web.started:
        await asyncio.sleep(0.05)
    try:
        print("  Marco asks for “webhook”:", await call("token-marco", "find_ticket_v2", {"query": "webhook"}))
        print("  Niloy asks the same:     ", await call("token-niloy", "find_ticket", {"q": "webhook"}))
        try:
            await call("stolen", "find_ticket_v2", {"query": "webhook"})
            raise AssertionError("an unknown token must be refused")
        except AssertionError:
            raise
        except Exception:
            print("  An unknown token is refused before any tool runs")
        print(f"  Calls by version: {dict(used)}. Remove v1 when its count stays at zero.")
    finally:
        web.should_exit = True
        await task


# skill: retrieval
QUESTIONS = [
    ("How long do EU merchants have to refund?", 4),
    ("customer wants the money back before settlement", 3),
    ("Who approves a 4,500 EUR refund?", 7),
    ("the bank opened a dispute", 8),
    ("the customer's card has expired, where does the refund go", 9),
    ("what must I never promise a merchant", 11),
]
# Sixty error codes that differ only by number: meaning cannot tell them apart.
REASONS = [
    "the card issuer declined the refund",
    "the settlement account is closed",
    "the currency does not match the payment",
    "the refund window has passed",
    "an approval is missing",
]
ACTIONS = [
    "Ask the merchant to retry after one hour.",
    "Tell the merchant to contact the acquirer.",
    "Open a ticket with payments operations.",
    "Check the payment page for the current status.",
]
ERRORS = [f"HB-{20400 + i}: {REASONS[i % 5]}. {ACTIONS[i % 4]}" for i in range(60)]
CODES = [(f"What does error HB-{20400 + n} mean?", n + 1) for n in (18, 3, 27, 41)]


def words(text: str) -> list[str]:
    return re.findall(r"[a-z0-9_:.,]*[a-z0-9]", text.lower())


def bm25(query: str, texts: list[str]) -> list[float]:
    docs = [Counter(words(t)) for t in texts]
    mean = sum(d.total() for d in docs) / len(docs)
    scores = [0.0] * len(docs)
    for term in set(words(query)):
        n = sum(term in d for d in docs)
        idf = math.log(1 + (len(docs) - n + 0.5) / (n + 0.5))
        for i, d in enumerate(docs):
            scores[i] += idf * d[term] * 2.2 / (d[term] + 1.2 * (0.25 + 0.75 * d.total() / mean))
    return scores


def ranks(scores: list[float]) -> list[int]:
    order = sorted(range(len(scores)), key=lambda i: -scores[i])
    return [order.index(i) + 1 for i in range(len(scores))]


async def compare(texts: list[str], questions: list[tuple[str, int]]) -> None:
    import numpy as np
    from fastembed.rerank.cross_encoder import TextCrossEncoder

    from app.embeddings import embed_passages, embed_query

    vectors = np.array(await embed_passages(texts))
    reranker = TextCrossEncoder("Xenova/ms-marco-MiniLM-L-6-v2")
    names, found = ["meaning", "keywords", "merged", "reranked"], []
    print(f"  {'rank of the right passage':56}" + "".join(f"{n:>10}" for n in names))
    for question, right in questions:
        semantic = ranks((vectors @ np.asarray(await embed_query(question))).tolist())
        keyword = ranks(bm25(question, texts))
        merged = ranks([1 / (60 + s) + 1 / (60 + k) for s, k in zip(semantic, keyword)])  # reciprocal rank fusion
        top = [i for i in range(len(texts)) if merged[i] <= 20]
        scores = dict(zip(top, reranker.rerank(question, [texts[i] for i in top])))
        reranked = ranks([scores.get(i, -math.inf) for i in range(len(texts))])
        found.append([r[right - 1] for r in (semantic, keyword, merged, reranked)])
        print(f"  {question:56}" + "".join(f"{rank:>10}" for rank in found[-1]))
    print(
        f"  {'mean reciprocal rank (1 is perfect)':56}"
        + "".join(f"{sum(1 / f[i] for f in found) / len(found):>10.2f}" for i in range(4))
    )


async def retrieval() -> None:
    from app.documents import extract_pages

    policy = extract_pages("refund-policy.pdf", (ROOT / "samples/harbor/refund-policy.pdf").read_bytes())
    await compare(policy, QUESTIONS)
    await compare(ERRORS, CODES)
    print(
        "  On prose, keywords add noise. On codes, they are essential. Measure on your own questions before you add a stage."
    )


async def main() -> None:
    print("Reliability: one answer for each kind of stop")
    for status, reason in [
        (200, "end_turn"),
        (200, "refusal"),
        (200, "max_tokens"),
        (200, "model_context_window_exceeded"),
        (529, None),
        (401, None),
    ]:
        print(f"  {status} {reason or '-':32} {next_step(status, reason)}")
    print(
        f"  Busiest moment for 200 retrying clients: {retry_times(200, False)} at once without jitter, {retry_times(200, True)} with it"
    )
    without, waited = breaker()
    print(f"  Waiting on a dead service: {without} s without a circuit breaker, {waited} s with one")
    print("Throughput: how long do small tenants wait behind a bulk import?")
    print(f"  One queue for all: {longest_wait(False)} ticks. Fair queue with quotas: {longest_wait(True)} ticks")
    print("Change: a bad prompt behind a 5% canary")
    seen, total = canary(0.92, 0.75)
    print(f"  Rolled back after {total:,} requests. Only {seen} of them saw the bad version.")
    await remote_tools()
    print("Retrieval: which method finds the right page?")
    await retrieval()


if __name__ == "__main__":
    asyncio.run(main())
