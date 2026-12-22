import asyncio
import os
from pathlib import Path

# Each parallel test worker gets its own database and port.
WORKER = int(os.environ.get("PYTEST_XDIST_WORKER", "gw0")[2:])
SERVER = "postgresql://agent:agent@127.0.0.1:5433"
os.environ["DATABASE_URL"] = f"{SERVER}/agent_test_{WORKER}"
os.environ["ANTHROPIC_API_KEY"] = "test-key"
os.environ["ANTHROPIC_BASE_URL"] = f"http://127.0.0.1:{8899 + WORKER}"
os.environ["CLAUDE_CODE_OAUTH_TOKEN"] = ""
os.environ["TAVILY_API_KEY"] = ""

import httpx  # noqa: E402
import psycopg  # noqa: E402
import pytest  # noqa: E402
import pytest_asyncio  # noqa: E402
import uvicorn  # noqa: E402
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver  # noqa: E402

from app import db  # noqa: E402
from app.main import app  # noqa: E402
from tests import fake_claude  # noqa: E402

HARBOR = Path(__file__).parents[2] / "samples" / "harbor"


@pytest_asyncio.fixture(scope="session", autouse=True)
async def database():
    async with await psycopg.AsyncConnection.connect(f"{SERVER}/agent", autocommit=True) as conn:
        await conn.execute(f"drop database if exists agent_test_{WORKER}")
        await conn.execute(f"create database agent_test_{WORKER}")
    await db.migrate()
    await db.pool.open()
    await AsyncPostgresSaver(db.pool).setup()
    yield
    await db.pool.close()


@pytest_asyncio.fixture(autouse=True)
async def clean(database):
    await db.execute("truncate users, checkpoints, checkpoint_writes, checkpoint_blobs cascade")
    await db.execute("insert into users (id, name) values ('niloy', 'Niloy'), ('marco', 'Marco')")


@pytest.fixture
def harbor() -> Path:
    return HARBOR


@pytest_asyncio.fixture(scope="session")
async def claude_api():
    server = uvicorn.Server(uvicorn.Config(fake_claude.app, port=8899 + WORKER, log_level="error"))
    task = asyncio.create_task(server.serve())
    while not server.started:
        await asyncio.sleep(0.05)
    yield fake_claude
    server.should_exit = True
    await task


@pytest_asyncio.fixture
async def client(claude_api):
    claude_api.requests.clear()
    claude_api.headers.clear()
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url="http://test",
                                 headers={"X-User-Id": "niloy"}, timeout=120) as client:
        yield client
