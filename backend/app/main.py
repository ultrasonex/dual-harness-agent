import asyncio
import logging
from contextlib import asynccontextmanager
from typing import Annotated, Literal
from uuid import UUID

from fastapi import Depends, FastAPI, Header, HTTPException, UploadFile
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from psycopg.errors import UniqueViolation
from pydantic import BaseModel, Field, StringConstraints

from . import db, documents, memory
from .chat import HARNESSES, Busy, acquire, stream_turn
from .config import settings
from .tools import SUBAGENT_TOOLS
from .tracing import setup as setup_tracing

log = logging.getLogger(__name__)


async def sweep_hourly() -> None:
    while True:
        try:
            await memory.sweep()
        except Exception:
            log.exception("sweep failed, retrying in an hour")
        await asyncio.sleep(3600)


@asynccontextmanager
async def lifespan(_: FastAPI):
    setup_tracing()
    await db.migrate()
    await db.pool.open()
    await AsyncPostgresSaver(db.pool).setup()
    sweeper = asyncio.create_task(sweep_hourly())
    yield
    sweeper.cancel()
    await db.pool.close()


app = FastAPI(title="Dual-harness agent", lifespan=lifespan)
# Stops a malicious website from reaching this local server under its own domain name.
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "test"])


# region: identity
async def current_user(x_user_id: Annotated[str, Header()]) -> dict:
    """DEMO ONLY: trusts the browser. Before exposing this app, verify a signed session here instead.
    Every route already depends on this function, so this is the only place to change."""
    user = await db.fetch_one("select * from users where id = %s", x_user_id)
    if not user:
        raise HTTPException(401, "Unknown user.")
    return user


User = Annotated[dict, Depends(current_user)]
# endregion


def found(count: int) -> None:
    if not count:
        raise HTTPException(404, "Not found.")


@app.get("/api/health")
async def health():
    await db.fetch_one("select 1")
    return {"ok": True}


@app.get("/api/users")
async def users():
    return await db.fetch("select id, name from users order by name desc")


@app.get("/api/config")
async def config():
    return {
        "model": settings.model,
        "ready": {"claude": bool(settings.anthropic_api_key or settings.claude_code_oauth_token),
                  "deep": bool(settings.anthropic_api_key)},
        "tools": [{"name": name, "available": name != "tavily_search" or bool(settings.tavily_api_key)}
                  for name in SUBAGENT_TOOLS],
    }


# region: settings
Days = Annotated[int, Field(ge=1, le=3650)]


class UserSettings(BaseModel):
    memory_enabled: bool
    recall_limit: Annotated[int, Field(ge=1, le=20)]
    memory_ttl_days: Days | None
    chat_ttl_days: Days | None


@app.get("/api/settings")
async def get_settings(user: User) -> UserSettings:
    return UserSettings(**user)


@app.post("/api/settings/impact")
async def settings_impact(new: UserSettings, user: User):
    """How much a shorter TTL would delete. The UI shows this before saving."""
    return await db.fetch_one(
        """select (select count(*) from live_memories where user_id = %s
                   and updated_at <= now() - make_interval(days => %s)) as memories,
                  (select count(*) from live_conversations where user_id = %s
                   and last_activity <= now() - make_interval(days => %s)) as chats""",
        user["id"], new.memory_ttl_days, user["id"], new.chat_ttl_days,
    )


@app.put("/api/settings")
async def put_settings(new: UserSettings, user: User) -> UserSettings:
    await db.execute(
        """update users set memory_enabled = %s, recall_limit = %s, memory_ttl_days = %s, chat_ttl_days = %s
           where id = %s""",
        new.memory_enabled, new.recall_limit, new.memory_ttl_days, new.chat_ttl_days, user["id"],
    )
    return new
# endregion


@app.get("/api/usage")
async def usage(user: User):
    return await db.fetch_one(
        """select coalesce(sum(m.cost_usd), 0) as cost_usd, count(*) filter (where role = 'assistant') as replies
           from messages m join conversations c on c.id = m.conversation_id
           where c.user_id = %s and m.created_at > now() - interval '30 days'""", user["id"])


@app.get("/api/conversations")
async def conversations(user: User):
    return await db.fetch(
        """select id, title, harness, last_activity from live_conversations
           where user_id = %s order by last_activity desc""", user["id"])


@app.post("/api/conversations", status_code=201)
async def create_conversation(user: User):
    return await db.fetch_one(
        "insert into conversations (user_id) values (%s) returning id, title, harness, last_activity", user["id"])


async def owned(conversation_id: UUID, user: User) -> dict:
    row = await db.fetch_one(
        "select * from live_conversations where id = %s and user_id = %s", conversation_id, user["id"])
    if not row:
        raise HTTPException(404, "Chat not found.")
    return row


Conversation = Annotated[dict, Depends(owned)]


@app.get("/api/conversations/{conversation_id}/messages")
async def messages(conversation: Conversation):
    return await db.fetch(
        """select id, role, content, harness, steps, status, cost_usd, created_at
           from messages where conversation_id = %s order by id""", conversation["id"])


@app.delete("/api/conversations/{conversation_id}", status_code=204)
async def delete_conversation(conversation: Conversation):
    try:  # taking the lease stops a running turn from writing to a deleted chat
        await memory.delete_conversations([await acquire(conversation["id"], conversation["user_id"])])
    except Busy:
        raise HTTPException(409, "Stop the running reply first.") from None


class NewMessage(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=20_000)]
    harness: Literal["claude", "deep"]


@app.post("/api/conversations/{conversation_id}/messages")
async def send_message(conversation: Conversation, new: NewMessage, user: User):
    try:
        leased = await acquire(conversation["id"], user["id"])
    except Busy:
        raise HTTPException(409, "This chat is still answering. Wait or press Stop.") from None
    return StreamingResponse(
        stream_turn(leased, user, new.harness, new.text), media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.get("/api/documents")
async def list_documents(user: User):
    return await db.fetch(
        """select d.id, d.name, d.pages, d.created_at, count(c.id) as chunks
           from documents d left join chunks c on c.document_id = d.id
           where d.user_id = %s group by d.id order by d.created_at desc""", user["id"])


@app.post("/api/documents", status_code=201)
async def upload_document(file: UploadFile, user: User):
    data = await file.read(settings.max_upload_bytes + 1)
    if len(data) > settings.max_upload_bytes:
        raise HTTPException(413, "Files can be up to 20 MB.")
    try:
        return await documents.ingest(user["id"], file.filename or "untitled", data)
    except documents.UnreadableDocument as problem:
        raise HTTPException(422, str(problem)) from problem


@app.delete("/api/documents/{document_id}", status_code=204)
async def delete_document(document_id: UUID, user: User):
    found(await db.execute("delete from documents where id = %s and user_id = %s", document_id, user["id"]))


@app.get("/api/memories")
async def list_memories(user: User):
    return await db.fetch(
        """select m.id, m.content, m.updated_at, m.updated_at + make_interval(days => u.memory_ttl_days) as expires_at
           from live_memories m join users u on u.id = m.user_id
           where m.user_id = %s order by m.updated_at desc""", user["id"])


@app.delete("/api/memories/{memory_id}", status_code=204)
async def delete_memory(memory_id: UUID, user: User):
    found(await db.execute("delete from memories where id = %s and user_id = %s", memory_id, user["id"]))


# region: subagents
class Subagent(BaseModel):
    name: Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9-]{1,39}$")]
    description: Annotated[str, StringConstraints(strip_whitespace=True, min_length=10, max_length=500)]
    instructions: Annotated[str, StringConstraints(strip_whitespace=True, min_length=10, max_length=8000)]
    # No save_memory here: text a subagent reads on the web must not become a lasting memory.
    tools: Annotated[list[Literal[SUBAGENT_TOOLS]], Field(min_length=1)]
    model: Literal["inherit", "opus", "sonnet", "haiku"] = "inherit"
    enabled: bool = True


MAX_SUBAGENTS = 10


@app.get("/api/subagents")
async def list_subagents(user: User):
    return await db.fetch(
        """select id, name, description, instructions, tools, model, enabled
           from subagents where user_id = %s order by name""", user["id"])


@app.post("/api/subagents", status_code=201)
async def create_subagent(new: Subagent, user: User):
    try:
        row = await db.fetch_one(
            """insert into subagents (user_id, name, description, instructions, tools, model, enabled)
               select %s, %s, %s, %s, %s, %s, %s
               where (select count(*) from subagents where user_id = %s) < %s returning id""",
            user["id"], new.name, new.description, new.instructions, new.tools, new.model, new.enabled,
            user["id"], MAX_SUBAGENTS)
    except UniqueViolation:
        raise HTTPException(409, "You already have an agent with this name.") from None
    if not row:
        raise HTTPException(409, f"You can have up to {MAX_SUBAGENTS} agents.")
    return row


@app.put("/api/subagents/{subagent_id}", status_code=204)
async def update_subagent(subagent_id: UUID, new: Subagent, user: User):
    try:
        found(await db.execute(
            """update subagents set name = %s, description = %s, instructions = %s, tools = %s, model = %s,
                      enabled = %s where id = %s and user_id = %s""",
            new.name, new.description, new.instructions, new.tools, new.model, new.enabled,
            subagent_id, user["id"]))
    except UniqueViolation:
        raise HTTPException(409, "You already have an agent with this name.") from None


@app.delete("/api/subagents/{subagent_id}", status_code=204)
async def delete_subagent(subagent_id: UUID, user: User):
    found(await db.execute("delete from subagents where id = %s and user_id = %s", subagent_id, user["id"]))
# endregion


assert set(HARNESSES) == set(NewMessage.model_fields["harness"].annotation.__args__)

if settings.web_dir.is_dir():
    app.mount("/", StaticFiles(directory=settings.web_dir, html=True))
