export const DOMAINS = [
  { id: "d1", slug: "architecture", weight: 17, exam: 10, title: "Agent architecture and orchestration", lab: "d1_durable.py" },
  { id: "d2", slug: "reliability", weight: 20, exam: 12, title: "Integration, reliability and grounding", lab: "d2_reliability.py" },
  { id: "d3", slug: "observability", weight: 12, exam: 7, title: "Observability and monitoring", lab: "d3_traces.py" },
  { id: "d4", slug: "incidents", weight: 10, exam: 6, title: "Debugging and incident response", lab: "d4_blind.py" },
  { id: "d5", slug: "evaluation", weight: 12, exam: 7, title: "Evaluation and quality", lab: "d5_judge.py" },
  { id: "d6", slug: "cost-latency", weight: 8, exam: 5, title: "Cost and latency", lab: "d6_cost.py" },
  { id: "d7", slug: "security", weight: 11, exam: 7, title: "Guardrails and security", lab: "d7_injection.py" },
  { id: "d8", slug: "fleets", weight: 10, exam: 6, title: "Coding agent fleets", lab: "d8_fleet.py" },
] as const;
export type DomainId = (typeof DOMAINS)[number]["id"];

/** The 25 skills in the official exam guide, v1.0. Each needs a section, a lab and four drills; check.ts enforces it. */
export const SKILLS: { id: string; domain: DomainId; name: string }[] = [
  { id: "orchestration", domain: "d1", name: "Multi-agent orchestration" },
  { id: "durable", domain: "d1", name: "Durable execution and state" },
  { id: "selection", domain: "d1", name: "Architecture selection at scale" },
  { id: "context", domain: "d1", name: "Context and memory architecture" },
  { id: "resilience", domain: "d2", name: "Reliability engineering" },
  { id: "throughput", domain: "d2", name: "Scale and throughput" },
  { id: "change", domain: "d2", name: "Production MCP and change management" },
  { id: "retrieval", domain: "d2", name: "Retrieval and grounding at scale" },
  { id: "telemetry", domain: "d3", name: "Telemetry and instrumentation" },
  { id: "alerting", domain: "d3", name: "Monitoring and alerting" },
  { id: "cohorts", domain: "d3", name: "Trace analysis at scale" },
  { id: "diagnosis", domain: "d4", name: "Complex failure diagnosis" },
  { id: "response", domain: "d4", name: "Incident response and learning loops" },
  { id: "evals", domain: "d5", name: "Evaluation system design" },
  { id: "judge", domain: "d5", name: "LLM-as-judge engineering" },
  { id: "online", domain: "d5", name: "Online quality measurement" },
  { id: "cost", domain: "d6", name: "Cost architecture at scale" },
  { id: "latency", domain: "d6", name: "Latency engineering" },
  { id: "guardrails", domain: "d7", name: "Runtime guardrail systems" },
  { id: "threats", domain: "d7", name: "Threat defence and adversarial testing" },
  { id: "identity", domain: "d7", name: "Identity, secrets and audit" },
  { id: "parallel", domain: "d8", name: "Parallel agent orchestration" },
  { id: "review", domain: "d8", name: "Verification and AI code review" },
  { id: "unattended", domain: "d8", name: "Unattended and event-driven agents" },
  { id: "orgconfig", domain: "d8", name: "Organisation-wide configuration" },
];

export const CHAPTERS: { slug: string; title: string; problem: string; skills: string[] }[] = [
  { slug: "overview", title: "What you will build", problem: "Niloy gets a refund question from a merchant", skills: ["selection"] },
  { slug: "loop", title: "The agent loop", problem: "One model call guesses instead of checking", skills: ["selection", "resilience"] },
  { slug: "tools", title: "Tools", problem: "The model needs Harbor's data, but not control over whose data", skills: ["identity", "guardrails"] },
  { slug: "claude-harness", title: "The Claude Agent SDK harness", problem: "Run the agent without giving it a shell", skills: ["guardrails", "durable"] },
  { slug: "streaming", title: "Streaming", problem: "Niloy stares at a blank screen for 20 seconds", skills: ["latency"] },
  { slug: "ingestion", title: "Ingesting documents", problem: "The refund policy is an 11-page PDF", skills: ["retrieval"] },
  { slug: "search", title: "Semantic search", problem: "“Money back” has to find “reversal procedure”", skills: ["retrieval", "evals"] },
  { slug: "web", title: "Web fallback", problem: "A bank is down and the documents cannot know", skills: ["retrieval", "threats"] },
  { slug: "memory", title: "Memory and expiry", problem: "“On call this week” is still remembered in March", skills: ["context"] },
  { slug: "deep-harness", title: "The Deep Agents harness", problem: "Harbor wants a second option it can compare", skills: ["selection"] },
  { slug: "switching", title: "Switching harness", problem: "Move a live chat without losing it", skills: ["durable", "change"] },
  { slug: "subagents", title: "Subagents from the UI", problem: "Outage claims need an independent check", skills: ["orchestration"] },
  { slug: "production", title: "Going to production", problem: "Harbor opens the agent to 200 engineers", skills: ["telemetry", "alerting", "throughput"] },
];

export const REPO = "https://github.com/ultrasonex/dual-harness-agent";
export const GUIDE = "https://cc.sj-cdn.net/instructor/6nizmqk8tpzpfjvt6qmmav7rh/public/1794947325/Claude_Certified_Developer-Professional_Exam_Guide.pdf";
export const CHECKED = "22 December 2026";
