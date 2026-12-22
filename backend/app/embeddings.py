import asyncio
from functools import cache

import numpy as np
from fastembed import TextEmbedding

MODEL_NAME = "BAAI/bge-small-en-v1.5"  # 384 dimensions, matches schema.sql


@cache
def _model() -> TextEmbedding:
    return TextEmbedding(MODEL_NAME)


async def embed_passages(texts: list[str]) -> list[np.ndarray]:
    return await asyncio.to_thread(lambda: list(_model().passage_embed(texts)))


async def embed_query(text: str) -> np.ndarray:
    return await asyncio.to_thread(lambda: next(iter(_model().query_embed(text))))
