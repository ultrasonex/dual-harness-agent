import json
from collections.abc import AsyncIterator
from functools import wraps

import anthropic
from deepagents import GeneralPurposeSubagentProfile, HarnessProfile, create_deep_agent, register_harness_profile
from langchain.agents.middleware import ModelFallbackMiddleware
from langchain_anthropic import ChatAnthropic
from langchain_core.exceptions import ModelRefusalError
from langchain_core.messages import AIMessage, AIMessageChunk, ToolMessage
from langchain_core.tools import StructuredTool, ToolException
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from langgraph.errors import GraphRecursionError

from ..config import settings
from ..db import pool
from ..tools import Tool, build_tools
from .base import STOP_KINDS, SYSTEM_PROMPT, Event, Turn, error, kind_for_status

# No subagents unless the user adds one.
register_harness_profile(
    "anthropic", HarnessProfile(general_purpose_subagent=GeneralPurposeSubagentProfile(enabled=False)))

# "direct" keeps this a plain search, without the code-execution step newer versions add.
WEB_SEARCH = {"type": "web_search_20260318", "name": "web_search", "max_uses": 5, "allowed_callers": ["direct"]}

SUBAGENT_MODELS = {"sonnet": "claude-sonnet-5-6", "haiku": "claude-haiku-5-5", "opus": "claude-opus-5-6"}

# USD per million tokens: input, output, cache read, cache write (5 minutes). Checked 2026-12-22.
PRICES = {
    "claude-opus": (4.00, 20.00, 0.20, 5.00),
    "claude-sonnet": (2.00, 10.00, 0.10, 2.50),
    "claude-haiku": (0.10, 0.50, 0.01, 0.125),
}


def chat_model(name: str) -> ChatAnthropic:
    return ChatAnthropic(
        model=name,
        api_key=settings.anthropic_api_key or "missing",
        base_url=settings.anthropic_base_url or None,
        max_tokens=32_000,
        max_retries=2,
        streaming=True,
    )


# region: agent
def as_langchain_tool(function: Tool) -> StructuredTool:
    @wraps(function)  # keeps the name, docstring and signature the model sees
    async def call(*args, **kwargs) -> str:
        try:
            return await function(*args, **kwargs)
        except Exception as failure:  # the model reads this and can recover
            raise ToolException(f"Tool failed: {failure}") from failure

    return StructuredTool.from_function(coroutine=call, handle_tool_error=True)


def build_agent(turn: Turn):
    available = {name: as_langchain_tool(fn) for name, fn in build_tools(turn.user_id).items()}
    available["web_search"] = WEB_SEARCH
    main_tools = ["search_documents", "web_search"] + ["save_memory"] * turn.memory_enabled
    return create_deep_agent(
        model=chat_model(settings.model),
        system_prompt=SYSTEM_PROMPT,
        tools=[available[name] for name in main_tools],
        subagents=[
            {
                "name": agent["name"],
                "description": agent["description"],
                "system_prompt": agent["instructions"],
                "tools": [available[name] for name in agent["tools"]],
                "model": chat_model(SUBAGENT_MODELS.get(agent["model"], settings.model)),
            }
            for agent in turn.subagents
        ],
        middleware=[ModelFallbackMiddleware(
            chat_model(settings.fallback_model),
            # Only for an overloaded model. A bad request or refusal would fail the same way again.
            fallback_on=(anthropic.InternalServerError, anthropic.RateLimitError),
        )],
        checkpointer=AsyncPostgresSaver(pool),
        name="main",
    )
# endregion


def cost_of(message: AIMessage) -> float:
    usage = message.usage_metadata
    if not usage:
        return 0.0
    model = message.response_metadata.get("model_name", settings.model)
    prices = next((p for prefix, p in PRICES.items() if model.startswith(prefix)), PRICES["claude-opus"])
    details = usage.get("input_token_details", {})
    read, write = details.get("cache_read") or 0, details.get("cache_creation") or 0
    counts = (usage["input_tokens"] - read - write, usage["output_tokens"], read, write)
    return sum(count * price for count, price in zip(counts, prices)) / 1_000_000


def messages_in(update: dict) -> list:
    """Every complete message produced by a graph step, whichever node made it."""
    found = []
    for state in update.values():
        messages = state.get("messages") if isinstance(state, dict) else None
        found += messages if isinstance(messages, list) else []
    return found


# region: run
class DeepAgentsHarness:
    async def run(self, turn: Turn) -> AsyncIterator[Event]:
        agents: dict[tuple, str] = {}  # graph namespace -> subagent name
        seen: set[str] = set()
        cost, tokens_in, tokens_out = 0.0, 0, 0
        stream = build_agent(turn).astream(
            {"messages": [{"role": "user", "content": turn.prompt}]},
            config={"configurable": {"thread_id": turn.session_id}, "recursion_limit": settings.max_turns * 8},
            stream_mode=["messages", "updates"],
            subgraphs=True,
            version="v2",
        )
        try:
            async for part in stream:
                namespace = tuple(part["ns"])
                if part["type"] == "messages":
                    chunk, metadata = part["data"]
                    if namespace:
                        agents[namespace] = metadata.get("lc_agent_name", "agent")
                    elif isinstance(chunk, AIMessageChunk) and chunk.text:
                        yield {"type": "text", "text": chunk.text}
                    continue
                for message in messages_in(part["data"]):
                    if message.id in seen:
                        continue
                    seen.add(message.id)
                    if isinstance(message, AIMessage):
                        cost += cost_of(message)
                        usage = message.usage_metadata or {}
                        tokens_in += usage.get("input_tokens", 0)
                        tokens_out += usage.get("output_tokens", 0)
                        for event in tool_calls(message, agents.get(namespace)):
                            yield event
                        if kind := STOP_KINDS.get(message.response_metadata.get("stop_reason", "")):
                            raise error(kind, cost)
                        if cost > settings.max_budget_usd:
                            raise error("budget_limit", cost)
                    elif isinstance(message, ToolMessage):
                        yield {"type": "tool_end", "id": message.tool_call_id, "output": message.text,
                               "error": message.status == "error"}
        except GraphRecursionError as failure:
            raise error("turn_limit", cost) from failure
        except ModelRefusalError as failure:
            raise error("refused", cost) from failure
        except anthropic.APIStatusError as failure:
            raise error(kind_for_status(failure.status_code, str(failure)), cost) from failure
        except anthropic.APIConnectionError as failure:
            raise error("rate_limited", cost) from failure
        yield {"type": "done", "cost_usd": cost, "input_tokens": tokens_in, "output_tokens": tokens_out}
# endregion


def tool_calls(message: AIMessage, caller: str | None) -> list[Event]:
    events: list[Event] = []
    for call in message.tool_calls:
        name = call["args"].get("subagent_type", "agent") if call["name"] == "task" else call["name"]
        events.append({"type": "tool_start", "id": call["id"], "name": name, "input": call["args"], "agent": caller})
    # Anthropic runs web search itself, so the call and its result arrive inside one message.
    for block in message.content if isinstance(message.content, list) else []:
        if not isinstance(block, dict):
            continue
        if block.get("type") == "server_tool_use":
            events.append({"type": "tool_start", "id": block["id"], "name": block["name"],
                           "input": block.get("input") or {}, "agent": caller})
        elif block.get("type") == "web_search_tool_result":
            events.append(search_result(block))
    return events


def search_result(block: dict) -> Event:
    content = block.get("content")
    if not isinstance(content, list):  # a failed search returns one error object instead of a list
        code = (content or {}).get("error_code", "unknown")
        return {"type": "tool_end", "id": block["tool_use_id"], "output": f"Web search failed: {code}", "error": True}
    results = [{"source": r.get("title", ""), "url": r.get("url", "")} for r in content]
    return {"type": "tool_end", "id": block["tool_use_id"], "output": json.dumps({"results": results}), "error": False}
