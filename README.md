# Dual-harness agent

A document-answering support agent that runs on two harnesses, the **Claude Agent SDK** and LangChain's **Deep Agents**, and lets you switch between them in the middle of a chat. An interactive tutorial explains every part of it and prepares you for the Claude Certified Developer, Professional exam (CCDV-P).

**[Read the tutorial](https://ultrasonex.github.io/dual-harness-agent/)**

- Streaming chat with sources, tool steps, cost and a Stop button
- PDF, Markdown and text upload, with local embeddings and pgvector search
- Web search when your documents do not have the answer
- Memory for each user, with separate expiry times for memories and chats
- Subagents that users add in the interface. None are installed to begin with
- Fallback models, spending limits, traces without customer text, and an evaluation gate

## Run it

You need Docker and one of these:

| You have | Put in `.env` | Harnesses | Paid by |
|---|---|---|---|
| An [Anthropic API key](https://platform.claude.com/keys/api-keys) | `ANTHROPIC_API_KEY` | Both | Use, up to 1 USD a reply |
| A paid Claude plan, such as Pro | `CLAUDE_CODE_OAUTH_TOKEN`, from `claude setup-token` | Claude Agent SDK only | Your plan's usage limits |

The plan token is for running the app yourself. Anthropic [does not allow](https://code.claude.com/docs/en/legal-and-compliance) serving other people through your plan, so use an API key for that. If both are set, the API key is used. On a plan, the cost shown under a reply is an estimate, not a bill.

```bash
cp .env.example .env        # add your key or token
docker compose up --build
```

Open http://localhost:8000. Upload `refund-policy.pdf` from `samples/harbor` and ask: “A merchant in Spain wants to refund a payment from 150 days ago. Can they?”

`TAVILY_API_KEY` is optional. It lets subagents search the web with Tavily.

> **There is no sign-in.** The user switcher is a demo, and anyone who can open the page can act as any user. The port is published to your own machine only. Replace `current_user` in `backend/app/main.py` before you change that.

**What leaves your machine:** questions, chat history, recalled memories and the passages that match a question go to Anthropic. Tavily receives search queries if you use it. Whole documents and embeddings stay local. Claude Opus 5.6 needs 30-day data retention. With a zero-retention account, set `MODEL=claude-opus-5-5`.

## Work on it

```bash
docker compose up -d --wait db
cd backend && uv run uvicorn app.main:app --reload      # API on port 8000
cd web && npm install && npm run dev                    # interface on port 5199
cd site && npm install && npm run dev                   # tutorial on port 4321
```

| Check | Command | Cost |
|---|---|---|
| Backend and labs | `cd backend && uv run pytest -n 4` | Free. Both SDKs run against a scripted stand-in for the Claude API |
| Interface | `cd web && npm test && npm run build` | Free |
| Tutorial, exam coverage and links | `cd site && npm run build && npm run links` | Free |
| Answer quality | `cd backend && uv run python -m evals.run --harness claude` | Calls the live API |

## Find your way around

| Folder | Contents |
|---|---|
| `backend/app` | API, tools, memory, documents. `harness/claude.py` and `harness/deep.py` are the two adapters |
| `web` | The app's interface |
| `site` | The tutorial. Code samples are read from the real source when it is built |
| `labs` | Eight exam labs and document templates |
| `samples/harbor` | Documents and test cases for Harbor, a fictional company. `poisoned-merchant-letter` contains an attack on purpose |

The tutorial is unofficial. It is not affiliated with or endorsed by Anthropic, and all its questions are original.
