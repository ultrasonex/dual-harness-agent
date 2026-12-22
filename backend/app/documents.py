import asyncio
import hashlib
import io
import re
from pathlib import PurePath

from pypdf import PdfReader
from pypdf.errors import PyPdfError

from .db import fetch, fetch_one, pool
from .embeddings import embed_passages, embed_query

CHUNK_SIZE = 1200  # characters: about 300 tokens, inside the embedding model's 512-token limit
CHUNK_OVERLAP = 200


class UnreadableDocument(ValueError):
    """The message is shown to the user."""


# region: extract
def extract_pages(name: str, data: bytes) -> list[str]:
    suffix = PurePath(name).suffix.lower()
    if suffix == ".pdf":
        try:
            pages = [page.extract_text() or "" for page in PdfReader(io.BytesIO(data)).pages]
        except (PyPdfError, ValueError, KeyError) as error:
            raise UnreadableDocument("This PDF is damaged or password protected.") from error
    elif suffix in {".md", ".txt"}:
        try:
            pages = [data.decode("utf-8-sig")]
        except UnicodeDecodeError as error:
            raise UnreadableDocument("Text files must be UTF-8.") from error
    else:
        raise UnreadableDocument("Upload a PDF, Markdown or text file.")
    pages = [page.replace("\x00", "") for page in pages]  # Postgres text cannot hold NUL
    if not any(page.strip() for page in pages):
        raise UnreadableDocument("No text found. Scanned PDFs need OCR first.")
    return pages
# endregion


# region: chunk
def chunk(text: str, size: int = CHUNK_SIZE, overlap: int = CHUNK_OVERLAP) -> list[str]:
    """Cut at the last paragraph, sentence or word break that fits, then step back by `overlap`."""
    if not 0 <= overlap < size // 2:
        raise ValueError("overlap must be less than half of size")
    text, chunks, start = text.strip(), [], 0
    while start < len(text):
        end = min(start + size, len(text))
        if end < len(text):
            window = text[start:end]
            for pattern in (r"\n\s*\n", r"[.!?]\s", r"\s"):
                breaks = [m.end() for m in re.finditer(pattern, window) if m.end() > size // 2]
                if breaks:
                    end = start + breaks[-1]
                    break
        if piece := text[start:end].strip():
            chunks.append(piece)
        if end == len(text):
            break
        start = end - overlap
    return chunks
# endregion


# region: ingest
async def ingest(user_id: str, name: str, data: bytes) -> dict:
    digest = hashlib.sha256(data).hexdigest()
    if existing := await fetch_one(
        "select id, name, pages from documents where user_id = %s and sha256 = %s", user_id, digest
    ):
        return existing
    pages = await asyncio.to_thread(extract_pages, name, data)
    pieces = [(number, piece) for number, page in enumerate(pages, 1) for piece in chunk(page)]
    vectors = await embed_passages([piece for _, piece in pieces])
    async with pool.connection() as conn, conn.transaction(), conn.cursor() as cur:
        await cur.execute(
            """insert into documents (user_id, name, sha256, pages) values (%s, %s, %s, %s)
               on conflict (user_id, sha256) do nothing returning id, name, pages""",
            (user_id, name, digest, len(pages)),
        )
        document = await cur.fetchone()
        if document:
            await cur.executemany(
                """insert into chunks (document_id, user_id, page, content, embedding)
                   values (%s, %s, %s, %s, %s)""",
                [(document["id"], user_id, page, piece, vector)
                 for (page, piece), vector in zip(pieces, vectors, strict=True)],
            )
    # The same file was uploaded twice at once: the other request won.
    return document or await ingest(user_id, name, data)
# endregion


# region: search
async def search(user_id: str, query: str, limit: int = 6) -> list[dict]:
    vector = await embed_query(query)
    return await fetch(
        """select d.name as source, c.page, c.content as text,
                  round((1 - (c.embedding <=> %s))::numeric, 3)::float as similarity
           from chunks c join documents d on d.id = c.document_id
           where c.user_id = %s
           order by c.embedding <=> %s limit %s""",
        vector, user_id, vector, limit,
    )
# endregion
