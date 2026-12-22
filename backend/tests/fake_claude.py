"""A scripted stand-in for the Claude API. Both real SDKs talk to it over HTTP, so tests cover the
true streaming, tool and session code without a key or a bill. It follows simple rules, not a model."""
import asyncio
import json
import re
from itertools import count

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, StreamingResponse

app = FastAPI()
requests: list[dict] = []  # every request body, for assertions
headers: list[dict] = []  # and the headers of each
ids = count(1)


def text_of(content) -> str:
    if isinstance(content, str):
        return content
    return "\n".join(b.get("text", "") for b in content if b.get("type") == "text")


def said_in(body: dict) -> str:
    """The new message only: markers inside replayed history or memories must not fire again."""
    last = [m for m in body["messages"] if m["role"] == "user"][-1]
    return re.split(r"</conversation>|</memories>", text_of(last["content"]))[-1]


def decide(body: dict) -> list[dict]:
    tools = {t["name"].removeprefix("mcp__app__"): t["name"] for t in body.get("tools", [])}
    last = [m for m in body["messages"] if m["role"] == "user"][-1]
    blocks = last["content"] if isinstance(last["content"], list) else []
    results = [b for b in blocks if b.get("type") == "tool_result"]
    if results:
        content = results[-1].get("content")
        seen = content if isinstance(content, str) else text_of(content or [])
        return [{"type": "text", "text": f"Answer based on: {seen[:3000]}"}]

    said = said_in(body)

    def use(name: str, **arguments) -> list[dict]:
        return [{"type": "text", "text": "Let me check."},
                {"type": "tool_use", "id": f"toolu_{next(ids):06}", "name": tools[name], "input": arguments}]

    if match := re.search(r"\[delegate:([a-z0-9-]+)\]", said):
        delegate = "Agent" if "Agent" in tools else "task"
        if delegate in tools:
            return use(delegate, subagent_type=match[1], **({"description": "Check"} if delegate == "Agent" else {}),
                       **{"prompt" if delegate == "Agent" else "description": "[search] is the bank down?"})
        return [{"type": "text", "text": "No subagents are available."}]
    if "[search]" in said and "search_documents" in tools:
        return use("search_documents", query="refund window")
    if "[live]" in said and "tavily_search" in tools:
        return use("tavily_search", query="bank outage")
    if match := re.search(r"\[remember:(.+?)\]", said):
        return use("save_memory", content=match[1])
    return [{"type": "text", "text": f"You said: {said[-2000:]}"}]


def stop_for(body: dict, blocks: list[dict]) -> str:
    said = said_in(body)
    if "[refuse-always]" in json.dumps(body["messages"]):
        return "refusal"
    if "[refuse]" in said:
        return "refusal"
    if "[cutoff]" in said:
        return "max_tokens"
    return "tool_use" if blocks[-1]["type"] == "tool_use" else "end_turn"


@app.post("/v1/messages")
async def create(request: Request):
    body = await request.json()
    requests.append(body)
    headers.append(dict(request.headers))
    said = said_in(body)
    if "[unauthorized]" in said:
        problem = {"type": "authentication_error", "message": "invalid x-api-key"}
        return JSONResponse({"type": "error", "error": problem}, 401)
    if "[overloaded]" in said and "opus-5-6" in body["model"]:
        return JSONResponse({"type": "error", "error": {"type": "overloaded_error", "message": "Overloaded"}}, 529,
                            headers={"x-should-retry": "false"})
    blocks = decide(body)
    stop = stop_for(body, blocks)
    message = {"id": f"msg_{next(ids):06}", "type": "message", "role": "assistant", "model": body["model"],
               "stop_reason": None, "stop_sequence": None, "content": [],
               "usage": {"input_tokens": 1000, "output_tokens": 1}}
    if not body.get("stream"):
        return message | {"content": blocks, "stop_reason": stop, "usage": {"input_tokens": 1000, "output_tokens": 100}}

    async def events():
        def sse(kind: str, **data) -> str:
            return f"event: {kind}\ndata: {json.dumps({'type': kind, **data})}\n\n"

        yield sse("message_start", message=message)
        for index, block in enumerate(blocks):
            if block["type"] == "text":
                yield sse("content_block_start", index=index, content_block={"type": "text", "text": ""})
                for piece in re.findall(r".{1,40}", block["text"], re.S):
                    if "[slow]" in said:
                        await asyncio.sleep(0.5)
                    yield sse("content_block_delta", index=index, delta={"type": "text_delta", "text": piece})
            else:
                yield sse("content_block_start", index=index, content_block=block | {"input": {}})
                yield sse("content_block_delta", index=index,
                          delta={"type": "input_json_delta", "partial_json": json.dumps(block["input"])})
            yield sse("content_block_stop", index=index)
        yield sse("message_delta", delta={"stop_reason": stop, "stop_sequence": None}, usage={"output_tokens": 100})
        yield sse("message_stop")

    return StreamingResponse(events(), media_type="text/event-stream")


@app.post("/v1/messages/count_tokens")
async def count_tokens():
    return {"input_tokens": 1000}
