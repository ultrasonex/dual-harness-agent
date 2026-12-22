from uuid import UUID

from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver

from .db import execute, fetch, pool
from .embeddings import embed_passages, embed_query


# region: memory
async def save_memory(user_id: str, content: str) -> None:
    [vector] = await embed_passages([content])
    await execute(
        """insert into memories (user_id, content, embedding) values (%s, %s, %s)
           on conflict (user_id, content) do update set updated_at = now()""",
        user_id, content, vector,
    )


async def recall(user_id: str, query: str, limit: int) -> list[str]:
    vector = await embed_query(query)
    rows = await fetch(
        "select content from live_memories where user_id = %s order by embedding <=> %s limit %s",
        user_id, vector, limit,
    )
    return [row["content"] for row in rows]
# endregion


async def delete_native_session(user_id: str, harness: str | None, session_id: UUID | None) -> None:
    if harness == "claude" and session_id:
        await execute(
            "delete from claude_session_entries where user_id = %s and session_id = %s",
            user_id, str(session_id),
        )
    elif harness == "deep" and session_id:
        await AsyncPostgresSaver(pool).adelete_thread(str(session_id))


async def delete_conversations(rows: list[dict]) -> None:
    for row in rows:
        await delete_native_session(row["user_id"], row["harness"], row["native_session_id"])
        await execute("delete from conversations where id = %s", row["id"])


# region: sweep
async def sweep() -> None:
    """Delete expired rows. Reads already hide them, so running late is harmless."""
    await execute("delete from memories m where not exists (select 1 from live_memories l where l.id = m.id)")
    await delete_conversations(await fetch(
        """select * from conversations c
           where not exists (select 1 from live_conversations l where l.id = c.id)"""
    ))
# endregion
