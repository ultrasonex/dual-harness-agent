import asyncio
import json

import pytest
from claude_agent_sdk.testing import run_session_store_conformance

from app import db
from app.session_store import PostgresSessionStore

HARNESSES = pytest.mark.parametrize("harness", ["claude", "deep"])


async def new_chat(client) -> str:
    return (await client.post("/api/conversations")).json()["id"]


async def send(client, chat: str, text: str, harness: str) -> list[dict]:
    response = await client.post(f"/api/conversations/{chat}/messages", json={"text": text, "harness": harness})
    assert response.status_code == 200, response.text
    return [json.loads(line[6:]) for line in response.text.splitlines() if line.startswith("data: ")]


def text(events) -> str:
    return "".join(e["text"] for e in events if e["type"] == "text")


async def upload(client, path):
    response = await client.post("/api/documents", files={"file": (path.name, path.read_bytes())})
    assert response.status_code == 201, response.text


async def test_session_store_meets_the_sdk_contract():
    users = iter(range(100))

    async def fresh():
        user = f"store-{next(users)}"
        await db.execute("insert into users (id, name) values (%s, 'x')", user)
        return PostgresSessionStore(user)

    await run_session_store_conformance(fresh)


@HARNESSES
async def test_answers_from_documents(client, harbor, harness):
    await upload(client, harbor / "refund-policy.pdf")
    events = await send(client, await new_chat(client), "[search] EU refund window?", harness)
    kinds = [e["type"] for e in events]
    start = next(e for e in events if e["type"] == "tool_start")
    assert start["name"] == "search_documents" and start["agent"] is None
    assert kinds.index("tool_start") < kinds.index("tool_end") < kinds.index("done")
    assert "refund-policy.pdf" in text(events)
    assert events[-1]["cost_usd"] > 0


@HARNESSES
async def test_second_message_resumes_the_native_session(client, claude_api, harness):
    chat = await new_chat(client)
    await send(client, chat, "first message", harness)
    claude_api.requests.clear()
    await send(client, chat, "second message", harness)
    sent = json.dumps(claude_api.requests[-1]["messages"])
    assert "first message" in sent and "second message" in sent
    assert "continued from another session" not in sent


@pytest.mark.parametrize("first,second", [("claude", "deep"), ("deep", "claude")])
async def test_switching_harness_carries_the_chat_over(client, claude_api, first, second):
    chat = await new_chat(client)
    await send(client, chat, "my reference is HB-20418", first)
    claude_api.requests.clear()
    events = await send(client, chat, "what was it?", second)
    assert "HB-20418" in json.dumps(claude_api.requests[-1]["messages"])
    assert events[-1]["harness"] == second
    # The old harness's session is gone, not orphaned.
    entries = (await db.fetch_one("select count(*) as n from claude_session_entries"))["n"]
    threads = (await db.fetch_one("select count(*) as n from checkpoints"))["n"]
    assert (entries == 0) == (second == "deep") and (threads == 0) == (second == "claude")


@HARNESSES
async def test_memory_is_saved_and_recalled_in_a_new_chat(client, claude_api, harness):
    await send(client, await new_chat(client), "[remember:Covers EU merchants]", harness)
    claude_api.requests.clear()
    await send(client, await new_chat(client), "what do I cover?", harness)
    assert "Covers EU merchants" in json.dumps(claude_api.requests[-1]["messages"])

    client.headers["X-User-Id"] = "marco"
    claude_api.requests.clear()
    await send(client, await new_chat(client), "what do I cover?", harness)
    assert "Covers EU merchants" not in json.dumps(claude_api.requests)


@HARNESSES
async def test_model_only_gets_the_tools_it_should(client, claude_api, harness):
    await send(client, await new_chat(client), "hello", harness)
    tools = {t["name"].removeprefix("mcp__app__") for t in claude_api.requests[-1]["tools"]}
    assert {"search_documents", "save_memory"} <= tools
    assert not tools & {"Bash", "Read", "Write", "Edit", "Agent", "Task", "task", "execute", "tavily_search"}

    await db.execute("update users set memory_enabled = false")
    await send(client, await new_chat(client), "hello", harness)
    assert not any("save_memory" in t["name"] for t in claude_api.requests[-1]["tools"])


@HARNESSES
async def test_subagent_is_called_only_while_it_exists(client, harbor, harness):
    await upload(client, harbor / "refund-policy.pdf")
    created = await client.post("/api/subagents", json={
        "name": "live-checker", "description": "Checks time-sensitive facts.",
        "instructions": "Search, then report what you found.", "tools": ["search_documents"]})
    assert created.status_code == 201
    chat = await new_chat(client)
    events = await send(client, chat, "[delegate:live-checker]", harness)
    starts = {e["name"]: e for e in events if e["type"] == "tool_start"}
    assert starts["live-checker"]["agent"] is None
    assert starts["search_documents"]["agent"] == "live-checker"
    outer = next(e for e in events if e["type"] == "tool_end" and e["id"] == starts["live-checker"]["id"])
    assert "refund" in outer["output"].lower(), "the reply must wait for the subagent's report"
    assert events[-1]["type"] == "done"

    client.headers["X-User-Id"] = "marco"
    assert (await client.get("/api/subagents")).json() == []
    events = await send(client, await new_chat(client), "[delegate:live-checker]", harness)
    assert not [e for e in events if e["type"] == "tool_start"], "one user's agent must not run for another"
    client.headers["X-User-Id"] = "niloy"

    [agent] = (await client.get("/api/subagents")).json()
    body = {k: agent[k] for k in ("name", "description", "instructions", "tools", "model")} | {"enabled": False}
    assert (await client.put(f"/api/subagents/{agent['id']}", json=body)).is_success
    events = await send(client, chat, "[delegate:live-checker]", harness)
    assert not [e for e in events if e["type"] == "tool_start"], "an agent that is off must not run"

    await client.delete(f"/api/subagents/{created.json()['id']}")
    events = await send(client, chat, "[delegate:live-checker]", harness)
    assert not [e for e in events if e["type"] == "tool_start"]


@HARNESSES
@pytest.mark.parametrize("marker,kind", [("[refuse-always]", "refused"), ("[unauthorized]", "auth")])
async def test_failures_are_reported_as_what_they_are(client, harness, marker, kind):
    chat = await new_chat(client)
    events = await send(client, chat, f"{marker} hello", harness)
    assert events[-1]["type"] == "error" and events[-1]["kind"] == kind
    await db.execute("delete from messages")  # the marker would fire again from the replayed history
    assert (await send(client, chat, "are you still there?", harness))[-1]["type"] == "done"


async def test_the_harnesses_treat_a_cut_off_answer_differently(client):
    """The Claude harness asks the model to continue. Deep Agents stops, so we report it."""
    assert (await send(client, await new_chat(client), "[cutoff] hello", "claude"))[-1]["type"] == "done"
    assert (await send(client, await new_chat(client), "[cutoff] hello", "deep"))[-1]["kind"] == "output_limit"


@HARNESSES
async def test_stopping_keeps_the_partial_answer_and_frees_the_chat(client, harness):
    from app.chat import acquire, stream_turn

    chat = await new_chat(client)
    user = await db.fetch_one("select * from users where id = 'niloy'")
    stream = stream_turn(await acquire(chat, "niloy"), user, harness, "[slow] " + "tell me more " * 30)
    async for line in stream:
        if '"text"' in line:
            break
    await stream.aclose()  # what happens when the browser disconnects
    for _ in range(100):
        rows = (await client.get(f"/api/conversations/{chat}/messages")).json()
        if len(rows) == 2:
            break
        await asyncio.sleep(0.05)
    assert rows[1]["status"] == "stopped" and rows[1]["content"].startswith("You said")
    assert (await send(client, chat, "continue", harness))[-1]["type"] == "done"


@HARNESSES
async def test_overloaded_model_falls_back(client, claude_api, harness):
    events = await send(client, await new_chat(client), "[overloaded] hello", harness)
    assert events[-1]["type"] == "done", events[-1]
    assert claude_api.requests[-1]["model"] == "claude-opus-5-5"


@HARNESSES
async def test_deleting_a_chat_leaves_nothing_behind(client, harness):
    chat = await new_chat(client)
    await send(client, chat, "hello", harness)
    assert (await client.delete(f"/api/conversations/{chat}")).status_code == 204
    for table in ("messages", "claude_session_entries", "checkpoints", "checkpoint_writes", "checkpoint_blobs"):
        assert (await db.fetch_one(f"select count(*) as n from {table}"))["n"] == 0, table


async def test_expired_chat_is_hidden_then_deleted_with_its_transcript(client):
    from app.memory import sweep

    chat = await new_chat(client)
    await send(client, chat, "hello", "claude")
    await db.execute("update conversations set last_activity = now() - interval '31 days'")
    assert (await client.get("/api/conversations")).json() == []
    assert (await client.get(f"/api/conversations/{chat}/messages")).status_code == 404
    await sweep()
    assert (await db.fetch_one("select count(*) as n from claude_session_entries"))["n"] == 0


async def test_one_reply_at_a_time_and_no_cross_user_access(client):
    chat = await new_chat(client)
    await db.execute("update conversations set running_until = now() + interval '1 minute'")
    body = {"text": "hi", "harness": "claude"}
    assert (await client.post(f"/api/conversations/{chat}/messages", json=body)).status_code == 409
    client.headers["X-User-Id"] = "marco"
    assert (await client.get(f"/api/conversations/{chat}/messages")).status_code == 404
    assert (await client.post(f"/api/conversations/{chat}/messages", json=body)).status_code == 404
    client.headers["X-User-Id"] = "nobody"
    assert (await client.get("/api/conversations")).status_code == 401


async def test_settings_show_what_a_shorter_ttl_deletes(client):
    from app.memory import save_memory

    await save_memory("niloy", "On call this week")
    await db.execute("update memories set updated_at = now() - interval '10 days'")
    new = {"memory_enabled": True, "recall_limit": 5, "memory_ttl_days": 7, "chat_ttl_days": None}
    assert (await client.post("/api/settings/impact", json=new)).json() == {"memories": 1, "chats": 0}
    assert (await client.put("/api/settings", json=new)).json() == new
    assert (await client.get("/api/memories")).json() == []


async def test_a_claude_plan_token_runs_the_claude_harness_only(client, claude_api, monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "anthropic_api_key", "")
    monkeypatch.setattr(settings, "claude_code_oauth_token", "plan-token")
    assert (await client.get("/api/config")).json()["ready"] == {"claude": True, "deep": False}
    assert (await send(client, await new_chat(client), "hello", "claude"))[-1]["type"] == "done"
    assert claude_api.headers and all(
        h.get("authorization") == "Bearer plan-token" and not h.get("x-api-key") for h in claude_api.headers)
