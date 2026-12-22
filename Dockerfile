FROM node:22-slim AS web
WORKDIR /web
COPY web/package*.json ./
RUN npm ci
COPY web ./
RUN npm run build

FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.9 /uv /bin/uv
RUN useradd --create-home agent && mkdir /data && chown agent /data
WORKDIR /app/backend
ENV UV_COMPILE_BYTECODE=1 PATH="/app/backend/.venv/bin:$PATH" FASTEMBED_CACHE_PATH=/models DATA_DIR=/data
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-dev
# The embedding model is part of the image, so documents are never sent anywhere to be indexed.
RUN python -c "from fastembed import TextEmbedding; TextEmbedding('BAAI/bge-small-en-v1.5')" && chmod -R a+rX /models
COPY backend/app ./app
COPY backend/evals ./evals
COPY samples /app/samples
COPY --from=web /web/dist /app/web/dist
USER agent
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
