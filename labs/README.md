# Labs

One lab for each CCDV-P exam domain, all on Harbor's data. They run offline and cost nothing. Data that is made up says so.

From `backend/`, run for example `uv run python ../labs/d1_durable.py`. The tasks are at the top of each file.

| Lab | Needs |
|---|---|
| `d1_durable.py`, `d3_traces.py`, `d4_blind.py`, `d5_judge.py`, `d6_cost.py` | Nothing |
| `d2_reliability.py` | Internet on the first run, for a small reranking model (about 80 MB) |
| `d7_injection.py` | The database: `docker compose up -d --wait db` |
| `d8_fleet.py` | Git |

`templates/` holds one-page documents for the capstone. Use them at work.
