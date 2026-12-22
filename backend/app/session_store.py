from claude_agent_sdk import SessionKey, SessionStore, SessionStoreEntry
from psycopg.types.json import Json

from .db import execute, fetch, pool


# region: store
class PostgresSessionStore(SessionStore):
    """Keeps Claude Agent SDK transcripts in Postgres, separated by user."""

    def __init__(self, user_id: str):
        self.user_id = user_id

    def _where(self, key: SessionKey) -> tuple:
        return self.user_id, key["project_key"], key["session_id"], key.get("subpath") or ""

    async def append(self, key: SessionKey, entries: list[SessionStoreEntry]) -> None:
        async with pool.connection() as conn, conn.transaction(), conn.cursor() as cur:
            # The SDK may resend a batch after a timeout; the unique index drops repeats.
            await cur.executemany(
                """insert into claude_session_entries (user_id, project_key, session_id, subpath, uuid, entry)
                   values (%s, %s, %s, %s, %s, %s) on conflict do nothing""",
                [(*self._where(key), entry.get("uuid"), Json(entry)) for entry in entries],
            )

    async def load(self, key: SessionKey) -> list[SessionStoreEntry] | None:
        rows = await fetch(
            """select entry from claude_session_entries
               where user_id = %s and project_key = %s and session_id = %s and subpath = %s order by seq""",
            *self._where(key),
        )
        return [row["entry"] for row in rows] or None

    async def list_subkeys(self, key) -> list[str]:
        rows = await fetch(
            """select distinct subpath from claude_session_entries
               where user_id = %s and project_key = %s and session_id = %s and subpath <> ''""",
            self.user_id, key["project_key"], key["session_id"],
        )
        return [row["subpath"] for row in rows]

    async def delete(self, key: SessionKey) -> None:
        user_id, project_key, session_id, subpath = self._where(key)
        await execute(
            """delete from claude_session_entries
               where user_id = %s and project_key = %s and session_id = %s and (%s = '' or subpath = %s)""",
            user_id, project_key, session_id, subpath, subpath,
        )
# endregion
