import inspect
import tempfile
from collections.abc import AsyncIterator

from claude_agent_sdk import (
    AgentDefinition,
    AssistantMessage,
    ClaudeAgentOptions,
    ClaudeSDKClient,
    ClaudeSDKError,
    ResultMessage,
    StreamEvent,
    ToolAnnotations,
    ToolResultBlock,
    ToolUseBlock,
    UserMessage,
    create_sdk_mcp_server,
    tool,
)

from ..config import settings
from ..session_store import PostgresSessionStore
from ..tools import Tool, build_tools
from .base import STOP_KINDS, SYSTEM_PROMPT, Event, Turn, error, kind_for_status

PREFIX = "mcp__app__"


# region: tools
def as_sdk_tool(name: str, function: Tool):
    [parameter] = inspect.signature(function).parameters

    @tool(name, inspect.getdoc(function), {parameter: str},
          annotations=ToolAnnotations(readOnlyHint=name != "save_memory"))
    async def call(args: dict) -> dict:
        try:
            return {"content": [{"type": "text", "text": await function(args[parameter])}]}
        except Exception as failure:  # the model reads this and can recover
            return {"content": [{"type": "text", "text": f"Tool failed: {failure}"}], "is_error": True}

    return call


def tool_name(name: str) -> str:
    """The app's own tools arrive through an in-process MCP server; WebSearch is built in."""
    return "WebSearch" if name == "web_search" else PREFIX + name
# endregion


# region: options
def build_options(turn: Turn, config_dir: str) -> ClaudeAgentOptions:
    tools = build_tools(turn.user_id)
    main_tools = ["search_documents", "web_search"] + ["save_memory"] * turn.memory_enabled
    agents = {
        agent["name"]: AgentDefinition(
            description=agent["description"],
            prompt=agent["instructions"],
            tools=[tool_name(name) for name in agent["tools"]],
            model=agent["model"],
            maxTurns=10,
            background=False,
        )
        for agent in turn.subagents
    }
    used = set(main_tools).union(*(agent["tools"] for agent in turn.subagents))
    workspace = settings.data_dir / turn.user_id
    workspace.mkdir(parents=True, exist_ok=True)

    return ClaudeAgentOptions(
        model=settings.model,
        fallback_model=settings.fallback_model,
        system_prompt=SYSTEM_PROMPT,
        # Availability: the only built-in tools that exist. No shell, no files.
        tools=["WebSearch"] + ["Agent"] * bool(agents),
        # Permission: anything not listed is denied, because nobody is there to approve it.
        allowed_tools=[tool_name(name) for name in sorted(used)] + ["Agent"] * bool(agents),
        disallowed_tools=["Agent(fork)"],
        permission_mode="dontAsk",
        mcp_servers={"app": create_sdk_mcp_server(
            "app", tools=[as_sdk_tool(name, fn) for name, fn in tools.items() if name in used])},
        strict_mcp_config=True,
        setting_sources=[],
        agents=agents or None,
        session_store=PostgresSessionStore(turn.user_id),
        **({"resume": turn.session_id} if turn.resume else {"session_id": turn.session_id}),
        cwd=workspace,
        max_turns=settings.max_turns,
        max_budget_usd=settings.max_budget_usd,
        include_partial_messages=True,
        env={
            "ANTHROPIC_API_KEY": settings.anthropic_api_key,  # wins over the plan token when both are set
            "CLAUDE_CODE_OAUTH_TOKEN": settings.claude_code_oauth_token,
            **({"ANTHROPIC_BASE_URL": settings.anthropic_base_url} if settings.anthropic_base_url else {}),
            "CLAUDE_CONFIG_DIR": config_dir,
            "CLAUDE_CODE_DISABLE_AUTO_MEMORY": "1",
            "CLAUDE_AGENT_SDK_DISABLE_BUILTIN_AGENTS": "1",
            "CLAUDE_CODE_DISABLE_BACKGROUND_TASKS": "1",  # a reply waits for its subagents
            "CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH": "1",
            "CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS": "3",
            "CLAUDE_CODE_MAX_RETRIES": "3",  # the default of 10 can leave a bad key hanging for minutes
            "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC": "1",
            "ENABLE_TOOL_SEARCH": "false",  # a handful of tools: load them up front
        },
    )
# endregion


def result_text(block: ToolResultBlock) -> str:
    if isinstance(block.content, str):
        return block.content
    return "\n".join(part.get("text", "") for part in block.content or [])


# region: run
class ClaudeHarness:
    async def run(self, turn: Turn) -> AsyncIterator[Event]:
        agents: dict[str, str] = {}  # Agent tool call id -> subagent name
        # The SDK writes a transcript to disk first. A temporary directory keeps Postgres the only copy.
        with tempfile.TemporaryDirectory(prefix="claude-") as config_dir:
            try:
                async with ClaudeSDKClient(build_options(turn, config_dir)) as client:
                    await client.query(turn.prompt)
                    async for message in client.receive_response():
                        match message:
                            case StreamEvent(event={"type": "content_block_delta",
                                                    "delta": {"type": "text_delta", "text": text}}):
                                yield {"type": "text", "text": text}
                            case AssistantMessage() | UserMessage() if isinstance(message.content, list):
                                caller = agents.get(message.parent_tool_use_id)
                                for block in message.content:
                                    if isinstance(block, ToolUseBlock):
                                        name = block.name.removeprefix(PREFIX)
                                        if name == "Agent":
                                            name = agents[block.id] = block.input.get("subagent_type", "agent")
                                        yield {"type": "tool_start", "id": block.id, "agent": caller,
                                               "name": "web_search" if name == "WebSearch" else name,
                                               "input": block.input}
                                    elif isinstance(block, ToolResultBlock):
                                        yield {"type": "tool_end", "id": block.tool_use_id,
                                               "output": result_text(block), "error": bool(block.is_error)}
                            case ResultMessage():
                                yield finish(message)
            except ClaudeSDKError as failure:
                raise error("internal") from failure
# endregion


def finish(result: ResultMessage) -> Event:
    cost = result.total_cost_usd or 0.0
    if kind := STOP_KINDS.get(result.stop_reason or ""):
        raise error(kind, cost)
    if result.is_error:
        kinds = {"error_max_turns": "turn_limit", "error_max_budget_usd": "budget_limit"}
        detail = result.result or " ".join(result.errors or [])
        raise error(kinds.get(result.subtype) or kind_for_status(result.api_error_status, detail), cost)
    usage = result.usage or {}
    return {
        "type": "done",
        "cost_usd": cost,
        "input_tokens": sum(usage.get(key) or 0 for key in
                            ("input_tokens", "cache_read_input_tokens", "cache_creation_input_tokens")),
        "output_tokens": usage.get("output_tokens") or 0,
    }
