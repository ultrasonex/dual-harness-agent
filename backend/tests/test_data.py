import pytest

from app import db
from app.documents import UnreadableDocument, chunk, extract_pages, ingest, search
from app.memory import recall, save_memory, sweep


def test_chunks_cover_the_text_and_overlap():
    text = " ".join(f"Sentence number {i} ends here." for i in range(400))
    chunks = chunk(text, size=500, overlap=100)
    assert all(len(c) <= 500 for c in chunks)
    position = 0
    for previous, current in zip(chunks, chunks[1:]):
        position = text.index(current, position)
        assert position < text.index(previous) + len(previous)  # no gap between neighbours
    assert text.endswith(chunks[-1])


def test_chunk_edge_cases():
    assert chunk("") == [] == chunk(" \n ")
    assert chunk("short") == ["short"]
    assert "".join(chunk("x" * 1000, size=100, overlap=0)) == "x" * 1000  # no break points at all
    with pytest.raises(ValueError):
        chunk("text", size=100, overlap=100)


def test_unreadable_files_explain_themselves():
    for name, data in [("a.pdf", b"not a pdf"), ("a.exe", b"MZ"), ("a.txt", b"\xff\xfe\x00"), ("a.md", b"  ")]:
        with pytest.raises(UnreadableDocument):
            extract_pages(name, data)


async def test_semantic_search_finds_meaning_and_cites_the_page(harbor):
    await ingest("niloy", "refund-policy.pdf", (harbor / "refund-policy.pdf").read_bytes())
    results = await search("niloy", "How long do EU merchants have to refund?")
    assert (results[0]["source"], results[0]["page"]) == ("refund-policy.pdf", 4)
    # No shared keywords with "Reversal procedure" on page 3, but it still reaches the agent.
    assert 3 in [r["page"] for r in await search("niloy", "customer wants the money back before settlement")]


async def test_users_cannot_see_each_other(harbor):
    await ingest("niloy", "refund-policy.pdf", (harbor / "refund-policy.pdf").read_bytes())
    await save_memory("niloy", "Covers EU merchants")
    assert await search("marco", "refund window") == []
    assert await recall("marco", "which merchants?", 5) == []
    assert await recall("niloy", "which merchants?", 5) == ["Covers EU merchants"]


async def test_same_file_is_stored_once(harbor):
    data = (harbor / "payments-api.md").read_bytes()
    assert (await ingest("niloy", "a.md", data))["id"] == (await ingest("niloy", "b.md", data))["id"]


async def test_expired_memory_is_hidden_then_deleted():
    await save_memory("niloy", "On call this week")
    await db.execute("update memories set updated_at = now() - interval '10 days'")
    assert await recall("niloy", "on call?", 5) == ["On call this week"]

    await db.execute("update users set memory_ttl_days = 7 where id = 'niloy'")  # applies to old rows
    assert await recall("niloy", "on call?", 5) == []
    assert (await db.fetch_one("select count(*) as n from memories"))["n"] == 1

    await sweep()
    assert (await db.fetch_one("select count(*) as n from memories"))["n"] == 0


async def test_blank_ttl_keeps_memory_forever():
    await db.execute("update users set memory_ttl_days = null where id = 'niloy'")
    await save_memory("niloy", "Covers EU merchants")
    await db.execute("update memories set updated_at = now() - interval '20 years'")
    await sweep()
    assert await recall("niloy", "merchants", 5) == ["Covers EU merchants"]


async def test_saving_again_renews_a_memory():
    await save_memory("niloy", "Covers EU merchants")
    await db.execute("update memories set updated_at = now() - interval '80 days'")
    await save_memory("niloy", "Covers EU merchants")
    row = await db.fetch_one(
        "select count(*) as n, max(updated_at) > now() - interval '1 minute' as fresh from memories")
    assert row == {"n": 1, "fresh": True}
