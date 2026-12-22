import { ArrowUp, Bot, Check, ChevronRight, FileText, Globe, Save, Square, TriangleAlert } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { api, applyEvent, send, type HarnessName, type Message, type Step } from "./api";
import { Button } from "./ui/button";
import { cn } from "./utils";

const HARNESS = {
  claude: { label: "Claude Agent SDK", on: "bg-claude text-claude-ink" },
  deep: { label: "Deep Agents", on: "bg-deep text-deep-ink" },
} as const;

const STATUS: Record<string, string> = {
  stopped: "Stopped.",
  refused: "Claude declined this request.",
  output_limit: "This answer was cut off at its length limit.",
};

const EXAMPLES = [
  "A merchant in Spain wants to refund a payment from 150 days ago. Can they?",
  "Why would a merchant receive the same webhook twice?",
  "Remember that I cover EU merchants.",
];

export function Chat({ ready, chat, initial, start, onDone }: {
  ready: Record<HarnessName, boolean>; chat: string | null; initial: HarnessName | null; start: () => Promise<string>; onDone: () => void;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [harness, setHarness] = useState<HarnessName>("claude");
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState<AbortController | null>(null);
  const shown = useRef<string | null>(null); // the chat whose messages are on screen
  const box = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);

  useEffect(() => {
    if (shown.current === chat) return; // a new chat that is already streaming
    shown.current = chat;
    running?.abort();
    setMessages([]); setError("");
    if (initial) setHarness(initial);
    if (!chat) return;
    setLoading(true);
    api<Message[]>(`/conversations/${chat}/messages`)
      .then((rows) => { if (shown.current === chat) setMessages(rows); },
            (e) => { if (shown.current === chat) setError(e.message); })
      .finally(() => { if (shown.current === chat) setLoading(false); });
  }, [chat, initial, running]);

  useLayoutEffect(() => { if (pinned.current) box.current?.scrollTo({ top: box.current.scrollHeight }); }, [messages]);

  const submit = async (text: string) => {
    text = text.trim();
    if (!text || running) return;
    const abort = new AbortController();
    setRunning(abort); setError(""); setDraft("");
    pinned.current = true;
    let id = chat;
    try {
      if (!id) { id = await start(); shown.current = id; }
      setMessages((all) => [...all,
        { id: crypto.randomUUID(), role: "user", content: text, harness: null, steps: [], status: "done", cost_usd: 0 },
        { id: crypto.randomUUID(), role: "assistant", content: "", harness, steps: [], status: "running", cost_usd: 0 }]);
      for await (const event of send(id, text, harness, abort.signal)) {
        if (shown.current !== id) break;
        if (event.type === "error") setError(event.message);
        setMessages((all) => [...all.slice(0, -1), applyEvent(all.at(-1)!, event)]);
      }
    } catch (e) {
      if (shown.current === id) {
        const stopped = abort.signal.aborted;
        if (!stopped) { setError((e as Error).message); setDraft(text); }
        setMessages((all) => all.map((m) => (m.status === "running" ? { ...m, status: stopped ? "stopped" : "internal" } : m)));
      }
    } finally { setRunning(null); onDone(); }
  };

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <div ref={box} className="min-h-0 flex-1 overflow-y-auto" onScroll={(e) => {
        const el = e.currentTarget;
        pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
      }}>
        <div className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-8">
          {loading && <p className="text-muted-foreground">Loading chat</p>}
          {!chat && !messages.length && (
            <section className="pt-[8vh]">
              <h2 className="max-w-md text-3xl leading-tight">What does the merchant need to know?</h2>
              <p className="mt-3 max-w-lg text-muted-foreground">
                Upload your policies and runbooks under Documents. Answers cite the page they came from.
              </p>
              <ul className="mt-8 divide-y border-y">
                {EXAMPLES.map((text) => (
                  <li key={text}><button className="w-full py-3 text-left hover:bg-muted" onClick={() => submit(text)}>{text}</button></li>
                ))}
              </ul>
            </section>
          )}
          {messages.map((m) => m.role === "user"
            ? <div key={m.id} className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-muted px-4 py-2.5 whitespace-pre-wrap">{m.content}</div>
            : <Reply key={m.id} message={m} />)}
        </div>
      </div>

      <form className="mx-auto w-full max-w-3xl px-4 pb-4" onSubmit={(e) => { e.preventDefault(); void submit(draft); }}>
        {!ready[harness] && (
          <p role="status" className="mb-2 rounded-md bg-muted px-3 py-2 text-sm">
            {HARNESS[harness].label} needs <code>ANTHROPIC_API_KEY</code>
            {harness === "claude" && <> or <code>CLAUDE_CODE_OAUTH_TOKEN</code></>} in <code>.env</code>. Add it and restart the server.
          </p>
        )}
        {error && <p role="alert" className="mb-2 flex items-start gap-2 text-sm text-destructive"><TriangleAlert className="mt-0.5 size-4 shrink-0" />{error}</p>}
        <div className="overflow-hidden rounded-xl border-2 border-foreground/80 focus-within:border-deep">
          <textarea aria-label="Message" rows={2} value={draft} maxLength={20000} placeholder="Ask about a policy, an error or a merchant's question"
            className="field-sizing-content max-h-52 w-full resize-none bg-transparent px-4 pt-3 outline-none placeholder:text-muted-foreground"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void submit(draft); }
            }} />
          <div className="flex items-center justify-between gap-2 p-2">
            <fieldset className="flex overflow-hidden rounded-md border" disabled={!!running}>
              <legend className="sr-only">Agent harness for the next reply</legend>
              {(Object.keys(HARNESS) as HarnessName[]).map((name) => (
                <label key={name} className={cn("cursor-pointer px-3 py-1.5 text-sm font-semibold has-focus-visible:outline-3 has-focus-visible:-outline-offset-3 has-focus-visible:outline-foreground",
                  harness === name ? HARNESS[name].on : "text-muted-foreground")}>
                  <input type="radio" name="harness" className="sr-only" checked={harness === name} onChange={() => setHarness(name)} />
                  {HARNESS[name].label}
                </label>
              ))}
            </fieldset>
            {running
              ? <Button type="button" onClick={() => running.abort()}><Square /> Stop</Button>
              : <Button type="submit" size="icon" aria-label="Send" disabled={!draft.trim() || !ready[harness]}><ArrowUp /></Button>}
          </div>
        </div>
      </form>
    </main>
  );
}

function Reply({ message }: { message: Message }) {
  const name = message.harness ?? "claude";
  const working = message.status === "running";
  const top = message.steps.filter((s) => !s.agent);
  return (
    <article className="flex gap-4" aria-busy={working}>
      <div aria-hidden className={cn("w-1.5 shrink-0", name === "claude" ? "bg-claude" : "bg-deep", working && "working")} />
      <div className="min-w-0 flex-1">
        <p className="mb-2 text-sm font-semibold">{HARNESS[name].label}
          {message.cost_usd > 0 && <span className="ml-2 font-normal text-muted-foreground">${message.cost_usd.toFixed(3)}</span>}
        </p>
        {top.length > 0 && <ul className="mb-3 space-y-1">{top.map((s) => (
          <StepCard key={s.id} step={s} working={working} inner={message.steps.filter((i) => i.agent === s.name)} />))}</ul>}
        {working && !message.content && !top.length && <p className="working text-muted-foreground">Thinking</p>}
        <div className="prose max-w-none">
          {/* react-markdown does not render raw HTML. Images are dropped: a remote image URL could leak chat data. */}
          <ReactMarkdown remarkPlugins={[remarkGfm]} disallowedElements={["img"]} components={{
            a: ({ children, href }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>,
          }}>{message.content}</ReactMarkdown>
        </div>
        {!["done", "running"].includes(message.status) && (
          <p className="mt-2 text-sm text-muted-foreground">{STATUS[message.status] ?? "This reply failed. Send your message again."}</p>)}
      </div>
    </article>
  );
}

const LABEL: Record<string, [string, typeof Bot]> = {
  search_documents: ["Searched documents", FileText],
  web_search: ["Searched the web", Globe],
  tavily_search: ["Searched the web with Tavily", Globe],
  save_memory: ["Saved a memory", Save],
};

function StepCard({ step, inner, working }: { step: Step; inner: Step[]; working: boolean }) {
  const [label, Icon] = LABEL[step.name] ?? [`Asked ${step.name}`, Bot];
  const pending = step.output === undefined && working;
  return (
    <li>
      <details className="group rounded-md border">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm">
          <Icon className="size-4 shrink-0" />
          <span className="shrink-0 font-medium">{label}</span>
          <span className="truncate text-muted-foreground">{String(step.input.query ?? step.input.content ?? step.input.description ?? "")}</span>
          <span className="ml-auto shrink-0">
            {pending ? <span className="working">Working</span>
              : step.error ? <span className="flex items-center gap-1 text-destructive"><TriangleAlert className="size-4" /> Failed</span>
              : <Check aria-label="Done" className="size-4" />}
          </span>
          <ChevronRight className="size-4 shrink-0 group-open:rotate-90" />
        </summary>
        <div className="border-t px-3 py-2 text-sm">
          {inner.length > 0 && <ul className="mb-2 space-y-1">{inner.map((s) => <StepCard key={s.id} step={s} inner={[]} working={working} />)}</ul>}
          <Output text={step.output} />
        </div>
      </details>
    </li>
  );
}

type Source = { source: string; page?: number; similarity?: number; url?: string; text?: string };

function Output({ text }: { text?: string }) {
  if (!text) return <p className="text-muted-foreground">No result.</p>;
  let results: Source[] | null = null;
  try { results = JSON.parse(text).results ?? null; } catch { /* plain text output */ }
  if (!results?.length) return <p className="max-h-60 overflow-y-auto whitespace-pre-wrap">{text}</p>;
  return (
    <ol className="max-h-72 space-y-3 overflow-y-auto">
      {results.map((r, i) => (
        <li key={i}>
          <p className="font-medium">
            {/^https?:/.test(r.url ?? "") ? <a className="text-link underline" href={r.url} target="_blank" rel="noreferrer">{r.source}</a> : r.source}
            {r.page && `, page ${r.page}`}
            {r.similarity !== undefined && <span className="ml-2 font-normal text-muted-foreground">{Math.round(r.similarity * 100)}% match</span>}
          </p>
          {r.text && <p className="line-clamp-3 text-muted-foreground">{r.text}</p>}
        </li>
      ))}
    </ol>
  );
}
