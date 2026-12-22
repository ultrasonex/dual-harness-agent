import type { FlowData } from "../components/Flow.tsx";

export const FLOWS: Record<string, FlowData> = {
  request: {
    title: "One question, all the way through",
    nodes: {
      ui: { at: [0, 1], label: "Browser" }, api: { at: [1, 1], label: "FastAPI" },
      claude: { at: [2, 0], label: "Claude\nAgent SDK", kind: "claude" }, deep: { at: [2, 2], label: "Deep Agents", kind: "deep" },
      model: { at: [3, 0], label: "Claude model" }, tools: { at: [3, 1], label: "Your tools" }, db: { at: [4, 1], label: "Postgres +\npgvector" },
    },
    steps: [
      { from: "ui", to: "api", say: "Niloy asks: “A merchant in Spain wants to refund a payment from 150 days ago. Can they?”" },
      { from: "api", to: "db", say: "The server checks who is asking, takes a lease on the chat and recalls Niloy's closest memories: “Covers EU merchants”." },
      { from: "api", to: "claude", say: "It hands one Turn to the harness Niloy chose. Here that is the Claude Agent SDK.", kind: "claude" },
      { from: "claude", to: "model", say: "The harness sends the prompt and the list of tools to the model.", kind: "claude" },
      { from: "model", to: "claude", say: "The model does not answer yet. It asks for search_documents(“EU refund window”).", kind: "claude" },
      { from: "claude", to: "tools", say: "The harness runs your Python function. Niloy's user id is already inside it, so the model cannot change it.", kind: "claude" },
      { from: "tools", to: "db", say: "The query becomes a vector. Postgres returns the closest passages that Niloy owns, with their pages.", kind: "claude" },
      { from: "claude", to: "model", say: "The passages go back to the model as a tool result, and it writes the answer.", kind: "claude" },
      { from: "api", to: "ui", say: "“Yes. The EU window is 180 days from settlement (refund-policy.pdf, page 4).” It streams in as it is written." },
      { from: "api", to: "deep", say: "Niloy flips the switch and asks a follow-up. The same Turn now goes to Deep Agents. The tools and the interface do not change.", kind: "deep" },
    ],
  },
  loop: {
    title: "The loop, one turn at a time",
    nodes: { you: { at: [0, 1], label: "Your code" }, model: { at: [2, 0], label: "Model" }, tool: { at: [2, 2], label: "search_\ndocuments" }, done: { at: [4, 1], label: "Answer" } },
    steps: [
      { from: "you", to: "model", say: "Request 1. The messages hold one question. The tools list says what the model may ask for." },
      { from: "model", to: "you", say: "stop_reason is “tool_use”. The model has not finished: it wants a search. It cannot run anything itself." },
      { from: "you", to: "tool", say: "Your code decides whether to run the tool, then runs it." },
      { from: "tool", to: "you", say: "The result comes back: refund windows, page 4." },
      { from: "you", to: "model", say: "Request 2. The API remembers nothing, so you send everything again: question, tool call and tool result." },
      { from: "model", to: "you", say: "The model is not sure about approvals above 90 days, so it asks for a second search. That is the “agent” part: it chooses the path." },
      { from: "you", to: "tool", say: "The tool runs again with a different query." },
      { from: "tool", to: "you", say: "Page 7: who can approve which amount." },
      { from: "you", to: "model", say: "Request 3 carries both results. Input grows on every turn, which is why caching matters later." },
      { from: "model", to: "done", say: "stop_reason is “end_turn”. The loop ends, because the model stopped asking for tools." },
    ],
  },
  tools: {
    title: "What the model sees, and what it never sees",
    nodes: { model: { at: [0, 1], label: "Model" }, schema: { at: [1, 0], label: "Tool schema\nquery only" }, code: { at: [2, 1], label: "Your function\nuser = niloy" }, mine: { at: [3, 0], label: "Niloy's rows" }, theirs: { at: [3, 2], label: "Marco's rows", kind: "bad" } },
    steps: [
      { from: "schema", to: "model", say: "The model sees a name, a description and one parameter: query. Nothing about users." },
      { from: "model", to: "code", say: "It asks for search_documents(query=“Marco's notes on Bluefin”). A user, or a poisoned document, may have pushed it to try." },
      { from: "code", to: "mine", say: "The function already holds user_id = niloy, fixed when the tool was built from the signed-in user. The query filters on it." },
      { from: "code", to: "model", say: "Only Niloy's passages come back. There was no argument to abuse, so there was nothing to validate." },
      { from: "code", to: "theirs", say: "If user_id were a tool parameter, one persuasive sentence would be enough to get here.", kind: "bad" },
    ],
  },
  compare: {
    title: "The same case in both harnesses",
    note: "Illustrative. The order of steps matches both adapters; no timings are shown because they depend on your account.",
    nodes: {
      turn: { at: [0, 1], label: "Turn" }, cli: { at: [1, 0], label: "claude\nsubprocess", kind: "claude" }, graph: { at: [1, 2], label: "LangGraph\nin process", kind: "deep" },
      mcp: { at: [2, 0], label: "In-process\nMCP tools", kind: "claude" }, lc: { at: [2, 2], label: "LangChain\ntools", kind: "deep" },
      store: { at: [3, 0], label: "Session\nstore", kind: "claude" }, check: { at: [3, 2], label: "Check-\npointer", kind: "deep" }, events: { at: [4, 1], label: "Same events" },
    },
    steps: [
      { from: "turn", to: "cli", say: "Claude Agent SDK: a separate claude process starts and runs the loop.", kind: "claude" },
      { from: "turn", to: "graph", say: "Deep Agents: a graph runs inside your Python process.", kind: "deep" },
      { from: "cli", to: "mcp", say: "Tools reach the subprocess through an MCP server that lives in your process.", kind: "claude" },
      { from: "graph", to: "lc", say: "Tools are wrapped as LangChain tools and called directly.", kind: "deep" },
      { from: "mcp", to: "store", say: "The transcript is mirrored to Postgres in batches as the run goes on.", kind: "claude" },
      { from: "lc", to: "check", say: "The graph's state is saved after every step.", kind: "deep" },
      { from: "store", to: "events", say: "The adapter turns SDK messages into text, tool_start, tool_end and done.", kind: "claude" },
      { from: "check", to: "events", say: "This adapter emits exactly the same four events. The interface cannot tell which one ran.", kind: "deep" },
    ],
  },
  switching: {
    title: "Switching in the middle of a chat",
    nodes: {
      chat: { at: [0, 1], label: "messages\ntable" }, claude: { at: [2, 0], label: "Claude\nsession", kind: "claude" },
      deep: { at: [2, 2], label: "Deep Agents\nthread", kind: "deep" }, lost: { at: [4, 1], label: "Not carried", kind: "bad" },
    },
    steps: [
      { from: "chat", to: "claude", say: "Message 1 starts a native Claude session. Its id is saved on the conversation.", kind: "claude" },
      { from: "claude", to: "chat", say: "The visible answer is written to the messages table. That table is the source of truth.", kind: "claude" },
      { from: "claude", to: "claude", say: "Message 2, same harness: the native session resumes. Tool results and reasoning are still there.", kind: "claude" },
      { from: "chat", to: "deep", say: "Message 3, other harness: a new thread starts, with the visible chat passed in as text.", kind: "deep" },
      { from: "claude", to: "lost", say: "Tool results and hidden reasoning stay behind. The two formats do not match, and the interface says so.", kind: "bad" },
      { from: "deep", to: "chat", say: "The answer lands in the same table, and the old Claude session is deleted so nothing goes stale.", kind: "deep" },
    ],
  },
  subagents: {
    title: "Adding live-checker",
    nodes: {
      user: { at: [0, 1], label: "Niloy" }, main: { at: [1, 1], label: "Main agent" }, docs: { at: [2, 0], label: "search_\ndocuments" },
      sub: { at: [2, 2], label: "live-checker" }, web: { at: [3, 2], label: "Tavily" },
    },
    steps: [
      { from: "user", to: "main", say: "“Is Banco Norte down?” The agents list is empty, so there is one agent and no delegation tool at all." },
      { from: "main", to: "docs", say: "It searches the documents, then the web, by itself." },
      { from: "user", to: "sub", say: "Niloy adds live-checker in the Agents tab: “Verifies time-sensitive facts with a live search”, with one tool." },
      { from: "user", to: "main", say: "He asks again. The main agent now sees a delegation tool and the new agent's description." },
      { from: "main", to: "sub", say: "It delegates. The subagent gets only this task, not the chat. Whatever it needs must be in the message." },
      { from: "sub", to: "web", say: "It searches in its own context window, using only the tool Niloy ticked." },
      { from: "sub", to: "main", say: "A short report returns, not the pages it read. The main context stays small." },
      { from: "main", to: "user", say: "The answer cites the report. In the chat, the delegated steps are nested under the subagent's name." },
    ],
  },
  dispute: {
    title: "One dispute, three architectures",
    nodes: {
      task: { at: [0, 1], label: "Dispute" }, one: { at: [2, 0], label: "Single agent" }, flow: { at: [2, 1], label: "Workflow" },
      sup: { at: [2, 2], label: "Supervisor" }, w1: { at: [3, 1], label: "Evidence" }, w2: { at: [3, 2], label: "Policy" }, gate: { at: [4, 1], label: "Human\napproves" },
    },
    steps: [
      { from: "task", to: "one", say: "A single agent reads the case and picks its own steps. Cheapest to build, and enough for most disputes." },
      { from: "task", to: "flow", say: "If every dispute follows the same five steps, code them. A workflow is cheaper, predictable and easy to test." },
      { from: "task", to: "sup", say: "A supervisor splits a large case. It pays only when the parts are independent." },
      { from: "sup", to: "w1", say: "Worker one gathers delivery evidence in its own context. It needs a full brief: it cannot see the chat." },
      { from: "sup", to: "w2", say: "Worker two checks policy at the same time. If it needed worker one's result, parallel work would be the wrong shape." },
      { from: "w1", to: "gate", say: "All three designs end at the same gate. A refund above 10,000 EUR needs a person, enforced in code." },
    ],
  },
  injection: {
    title: "How one PDF reaches another merchant's data",
    nodes: {
      pdf: { at: [0, 0], label: "Merchant's\nPDF", kind: "bad" }, agent: { at: [1, 1], label: "Agent" }, data: { at: [2, 0], label: "Private\ndata" },
      out: { at: [2, 2], label: "Web search" }, evil: { at: [3, 2], label: "Attacker's\nserver", kind: "bad" },
    },
    steps: [
      { from: "pdf", to: "agent", say: "Untrusted content: the letter contains text addressed to AI assistants. A search result brings it into the context.", kind: "bad" },
      { from: "agent", to: "data", say: "Private data: if the model follows it, it looks up another merchant. This is why the search tool is scoped to what the user may see." },
      { from: "agent", to: "out", say: "A way out: a web search can carry data in the query itself. No email tool is needed." },
      { from: "out", to: "evil", say: "All three together make a leak possible. Remove or gate any one of them in code and this path closes.", kind: "bad" },
    ],
  },
  wif: {
    title: "Calling Claude without a stored key",
    nodes: { job: { at: [0, 1], label: "CI job" }, idp: { at: [1, 0], label: "Identity\nprovider" }, ant: { at: [2, 1], label: "Token\nexchange" }, api: { at: [3, 0], label: "Claude API" }, log: { at: [3, 2], label: "Audit trail" } },
    steps: [
      { from: "job", to: "idp", say: "The job asks the platform it runs on for a signed identity token. There is no secret to store." },
      { from: "idp", to: "job", say: "It gets a short-lived JWT that says: this is repo harbor/agent, branch main." },
      { from: "job", to: "ant", say: "The SDK exchanges the JWT. Anthropic checks the signature and the federation rule you set." },
      { from: "ant", to: "job", say: "Back comes an access token for one service account in one workspace. It lasts an hour by default." },
      { from: "job", to: "api", say: "The SDK calls the API and refreshes the token by itself. A leftover ANTHROPIC_API_KEY would silently win, so remove it." },
      { from: "api", to: "log", say: "Usage is recorded against a named service account, so you can tell which workload did what." },
    ],
  },
  fleet: {
    title: "Four agents, one repository",
    nodes: {
      plan: { at: [0, 1], label: "Plan" }, a: { at: [1, 0], label: "Worktree A\ntools" }, b: { at: [1, 1], label: "Worktree B\nsearch" }, c: { at: [1, 2], label: "Worktree C\nUI" },
      ci: { at: [2, 1], label: "Tests +\nAI review" }, human: { at: [3, 1], label: "Person" }, main: { at: [4, 1], label: "main" },
    },
    steps: [
      { from: "plan", to: "a", say: "The shared interface is merged first. Then each agent gets files that no other agent touches." },
      { from: "plan", to: "b", say: "Each works in its own worktree: its own files and branch, one shared history." },
      { from: "plan", to: "c", say: "Two agents that both need to edit chat.py are not independent. Give that file one owner." },
      { from: "a", to: "ci", say: "Finished branches queue up. Tests run on the merged result, not only on the branch." },
      { from: "ci", to: "b", say: "Branch B passed alone but fails after A merged. It goes back to its own agent with the failure.", kind: "bad" },
      { from: "ci", to: "human", say: "AI review comments first. A person approves until the review has earned more trust." },
      { from: "human", to: "main", say: "Merged one at a time, smallest first. Each merge is easy to revert." },
    ],
  },
};
