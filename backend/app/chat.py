import asyncio
import json
import logging
from collections.abc import AsyncIterator
from uuid import uuid4

from psycopg.types.json import Json

from . import memory
from .config import settings
from .db import execute, fetch, fetch_one
from .harness.base import Event, Harness, HarnessError, Turn, error
from .harness.claude import ClaudeHarness
from .harness.deep import DeepAgentsHarness
from .tracing import TurnTrace

log = logging.getLogger(__name__)

HARNESSES: dict[str, Harness] = {"claude": ClaudeHarness(), "deep": DeepAgentsHarness()}
HISTORY_CHARS = 40_000


class Busy(Exception):
    pass


# region: prompt
def build_prompt(message: str, memories: list[str], history: list[dict]) -> str:
    """Context goes in the user's turn, so the system prompt stays identical and cacheable."""
    parts = []
    if memories:
        parts.append(f"<memories>\n{json.dumps(memories, ensure_ascii=False)}\n</memories>")
    if history:
        turns, size = [], 0
        for row in reversed(history):
            size += len(row["content"])
            if size > HISTORY_CHARS:
                turns.append({"role": "note", "content": "Earlier messages were left out because of length."})
                break
            turns.append({"role": row["role"], "content": row["content"]})
        turns.reverse()
        parts.append("The conversation so far, continued from another session:\n<conversation>\n"
                     f"{json.dumps(turns, ensure_ascii=False)}\n</conversation>")
    return "\n\n".join([*parts, message])
# endregion


# region: switch
async def prepare(conversation: dict, user: dict, harness: str, message: str) -> Turn:
    """Resume the harness's own session, or start one seeded from the visible chat after a switch."""
    resume = conversation["harness"] == harness and conversation["native_session_id"] is not None
    history = [] if resume else await fetch(
        "select role, content from messages where conversation_id = %s and content <> '' order by id",
        conversation["id"],
    )
    recalled = await memory.recall(user["id"], message, user["recall_limit"]) if user["memory_enabled"] else []
    return Turn(
        user_id=user["id"],
        session_id=str(conversation["native_session_id"] if resume else uuid4()),
        resume=resume,
        prompt=build_prompt(message, recalled, history),
        memory_enabled=user["memory_enabled"],
        subagents=await usable_subagents(user["id"]),
    )
# endregion


async def usable_subagents(user_id: str) -> list[dict]:
    agents = await fetch("select * from subagents where user_id = %s and enabled order by name", user_id)
    if not settings.tavily_api_key:
        agents = [{**a, "tools": [t for t in a["tools"] if t != "tavily_search"]} for a in agents]
    return [agent for agent in agents if agent["tools"]]


# region: lease
async def acquire(conversation_id, user_id: str) -> dict:
    """One turn at a time. The lease expires, so a crashed server cannot lock a chat forever."""
    row = await fetch_one(
        """update conversations set running_until = now() + make_interval(secs => %s), last_activity = now()
           where id = %s and user_id = %s and (running_until is null or running_until < now())
           returning *""",
        settings.turn_timeout_s + 60, conversation_id, user_id,
    )
    if not row:
        raise Busy
    return row
# endregion


# region: turn
async def run_turn(conversation: dict, user: dict, harness: str, message: str, emit) -> None:
    text, steps, status, cost, completed = "", {}, "done", 0.0, False
    old_session = conversation["harness"], conversation["native_session_id"]
    turn, trace = None, TurnTrace(str(conversation["id"]), harness)
    try:
        turn = await prepare(conversation, user, harness, message)
        await execute("insert into messages (conversation_id, role, content) values (%s, 'user', %s)",
                      conversation["id"], message)
        if conversation["title"] == "New chat":
            await execute("update conversations set title = %s where id = %s", message[:60], conversation["id"])
        async with asyncio.timeout(settings.turn_timeout_s):
            after_tool = False
            async for event in HARNESSES[harness].run(turn):
                trace.record(event)
                if event["type"] == "text":
                    if after_tool and text:
                        event["text"] = "\n\n" + event["text"]
                    after_tool = False
                    text += event["text"]
                elif event["type"] == "tool_start":
                    after_tool = True
                    steps[event["id"]] = {k: event[k] for k in ("id", "name", "input", "agent")}
                elif event["type"] == "tool_end" and event["id"] in steps:
                    steps[event["id"]] |= {"output": event["output"], "error": event["error"]}
                elif event["type"] == "done":
                    cost, completed = event["cost_usd"], True
                    continue  # sent below, once the turn is saved
                emit(event)
    except asyncio.CancelledError:
        status = "stopped"
    except HarnessError as failure:
        status, cost = failure.kind, failure.cost_usd
        emit({"type": "error", "kind": failure.kind, "message": str(failure)})
    except TimeoutError:
        status = "timeout"
        emit({"type": "error", "kind": status, "message": str(error(status))})
    except Exception:
        log.exception("turn failed")
        status = "internal"
        emit({"type": "error", "kind": status, "message": str(error(status))})
    finally:
        trace.finish(status, cost)
        # One statement, so a saved reply always means a free chat, even after a crash.
        # An interrupted native session may be half written. Drop it; the next turn is seeded from messages.
        await execute(
            """with saved as (
                 insert into messages (conversation_id, role, content, harness, steps, status, cost_usd)
                 values (%s, 'assistant', %s, %s, %s, %s, %s))
               update conversations set harness = %s, native_session_id = %s, running_until = null,
                      last_activity = now() where id = %s""",
            conversation["id"], text, harness, Json(list(steps.values())), status, cost,
            harness, turn.session_id if completed else None, conversation["id"],
        )
        if turn and not completed:
            await memory.delete_native_session(user["id"], harness, turn.session_id)
        if turn and not turn.resume:
            await memory.delete_native_session(user["id"], *old_session)
        if completed:
            emit({"type": "done", "cost_usd": cost, "harness": harness})
        emit(None)
# endregion


# region: sse
async def stream_turn(conversation: dict, user: dict, harness: str, message: str) -> AsyncIterator[str]:
    """Server-sent events. If the browser disconnects or presses Stop, the agent is cancelled."""
    queue: asyncio.Queue[Event | None] = asyncio.Queue()
    task = asyncio.create_task(run_turn(conversation, user, harness, message, queue.put_nowait))
    try:
        while True:
            try:
                event = await asyncio.wait_for(queue.get(), timeout=15)
            except TimeoutError:
                yield ": keep-alive\n\n"
                continue
            if event is None:
                break
            yield f"data: {json.dumps(event)}\n\n"
    finally:
        task.cancel()
# endregion
