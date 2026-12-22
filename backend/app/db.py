from pathlib import Path

import psycopg
from pgvector.psycopg import register_vector_async
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

from .config import settings

pool = AsyncConnectionPool(
    settings.database_url,
    open=False,
    min_size=2,
    max_size=20,
    # LangGraph's checkpointer shares this pool and requires these three settings.
    kwargs={"autocommit": True, "row_factory": dict_row, "prepare_threshold": 0},
    configure=register_vector_async,
)


async def migrate() -> None:
    """Apply the schema before the pool opens: the vector type must exist first."""
    async with await psycopg.AsyncConnection.connect(settings.database_url) as conn:
        await conn.execute("select pg_advisory_xact_lock(4242)")  # replicas may start together
        await conn.execute(Path(__file__).with_name("schema.sql").read_text())


async def fetch(sql: str, *args) -> list[dict]:
    async with pool.connection() as conn:
        return await (await conn.execute(sql, args)).fetchall()


async def fetch_one(sql: str, *args) -> dict | None:
    async with pool.connection() as conn:
        return await (await conn.execute(sql, args)).fetchone()


async def execute(sql: str, *args) -> int:
    async with pool.connection() as conn:
        return (await conn.execute(sql, args)).rowcount
