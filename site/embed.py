"""Precompute the vector map: real embeddings of Harbor's refund policy, projected to 2D with PCA.
Run from backend/:  uv run python ../site/embed.py"""
import asyncio
import json
from pathlib import Path

import numpy as np

from app.documents import chunk, extract_pages
from app.embeddings import embed_passages, embed_query

ROOT = Path(__file__).parents[1]
QUERIES = [
    "How long do EU merchants have to refund?",
    "customer wants the money back before settlement",
    "Who approves a 4,500 EUR refund?",
    "merchant was charged a fee",
    "the bank opened a dispute",
    "Is Banco Norte down right now?",
]


async def main():
    pages = extract_pages("refund-policy.pdf", (ROOT / "samples/harbor/refund-policy.pdf").read_bytes())
    pieces = [(n, p) for n, page in enumerate(pages, 1) for p in chunk(page)]
    passages = np.array([np.asarray(v) for v in await embed_passages([p for _, p in pieces])])
    queries = np.array([np.asarray(await embed_query(q)) for q in QUERIES])
    centre = passages.mean(0)
    _, _, axes = np.linalg.svd(passages - centre, full_matrices=False)
    dots, asked = (passages - centre) @ axes[:2].T, (queries - centre) @ axes[:2].T
    low, size = dots.min(0), np.ptp(dots, axis=0)
    points = np.vstack([(dots - low) / size, np.clip((asked - low) / size, 0, 1)])
    scores = queries @ passages.T
    n = len(pieces)
    (ROOT / "site/src/data/vectors.json").write_text(json.dumps({
        "chunks": [{"page": page, "text": text, "xy": points[i].round(3).tolist()} for i, (page, text) in enumerate(pieces)],
        "queries": [{"text": q, "xy": points[n + i].round(3).tolist(), "scores": scores[i].round(3).tolist()}
                    for i, q in enumerate(QUERIES)],
    }, indent=1))


asyncio.run(main())
