import { Pencil, Plus, Trash2, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { api, type Config, type Doc, type Memory, type Settings, type Subagent } from "./api";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";
import { Input } from "./ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { cn, count } from "./utils";

export function Panel({ config, version, onChange }: { config: Config; version: number; onChange: () => void }) {
  return (
    <Tabs defaultValue="documents" className="min-h-0 flex-1 gap-0">
      <TabsList className="m-3 w-[calc(100%-1.5rem)] max-lg:mr-12 max-lg:w-auto">
        {["Documents", "Memory", "Agents", "Settings"].map((tab) => (
          <TabsTrigger key={tab} value={tab.toLowerCase()} className="px-1.5 text-[13px]">{tab}</TabsTrigger>))}
      </TabsList>
      {([["documents", <Documents />], ["memory", <Memories version={version} />],
         ["agents", <Agents config={config} />], ["settings", <SettingsForm version={version} onSaved={onChange} />]] as const)
        .map(([value, view]) => (
          <TabsContent key={value} value={value} className="min-h-0 overflow-y-auto px-4 pb-6">{view}</TabsContent>))}
    </Tabs>
  );
}

/** Load a list, and reload it after each change. */
function useList<T>(path: string, version = 0) {
  const [items, setItems] = useState<T[] | null>(null);
  const [error, setError] = useState("");
  const reload = useCallback(() => api<T[]>(path).then(setItems, (e) => setError(e.message)), [path]);
  useEffect(() => { void reload(); }, [reload, version]);
  const act = async (work: () => Promise<unknown>) => {
    setError("");
    try { await work(); return true; } catch (e) { setError((e as Error).message); return false; } finally { await reload(); }
  };
  return { items, error, act };
}

const Problem = ({ text }: { text: string }) => text ? <p role="alert" className="my-2 text-sm text-destructive">{text}</p> : null;
const Hint = ({ children }: { children: ReactNode }) => <p className="py-2 text-sm text-muted-foreground">{children}</p>;

function Documents() {
  const { items, error, act } = useList<Doc>("/documents");
  const [busy, setBusy] = useState("");
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const upload = async (files: FileList | null) => {
    for (const file of files ?? []) {
      setBusy(file.name);
      const body = new FormData();
      body.append("file", file);
      if (!(await act(() => api("/documents", "POST", body)))) break;
    }
    setBusy("");
    if (input.current) input.current.value = "";
  };
  return (
    <>
      <button disabled={!!busy} onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void upload(e.dataTransfer.files); }}
        className={cn("grid w-full place-items-center gap-1 rounded-md border-2 border-dashed p-6 text-sm", over && "border-deep bg-muted")}>
        <Upload className="size-5" />
        <span className="font-semibold">{busy ? `Reading ${busy}` : "Upload documents"}</span>
        <span className="text-muted-foreground">PDF, Markdown or text, up to 20 MB</span>
      </button>
      <input ref={input} type="file" multiple hidden accept=".pdf,.md,.txt" onChange={(e) => upload(e.target.files)} />
      <Problem text={error} />
      {items?.length === 0 && <Hint>Nothing uploaded yet. Only you can search your documents. They are indexed on this machine; matching passages are sent to Claude to answer you.</Hint>}
      <ul className="mt-3 divide-y">
        {items?.map((doc) => (
          <li key={doc.id} className="flex items-center gap-2 py-2 text-sm">
            <div className="min-w-0 flex-1"><p className="truncate font-medium">{doc.name}</p>
              <p className="text-muted-foreground">{count(doc.pages, "page")}, {count(doc.chunks, "passage")}</p></div>
            <Button variant="ghost" size="icon" aria-label={`Delete ${doc.name}`} onClick={() =>
              confirm(`Delete ${doc.name}?`) && act(() => api(`/documents/${doc.id}`, "DELETE"))}><Trash2 /></Button>
          </li>))}
      </ul>
    </>
  );
}

function expiry(date: string | null): string {
  if (!date) return "Kept until you delete it";
  const days = Math.ceil((Date.parse(date) - Date.now()) / 86_400_000);
  return days <= 1 ? "Expires within a day" : `Expires in ${days} days`;
}

function Memories({ version }: { version: number }) {
  const { items, error, act } = useList<Memory>("/memories", version);
  return (
    <>
      <Problem text={error} />
      {items?.length === 0 && <Hint>Tell the agent something lasting, such as "Remember that I cover EU merchants". It will use it in later chats.</Hint>}
      <ul className="divide-y">
        {items?.map((m) => (
          <li key={m.id} className="flex items-start gap-2 py-3 text-sm">
            <div className="min-w-0 flex-1"><p>{m.content}</p><p className="mt-1 text-muted-foreground">{expiry(m.expires_at)}</p></div>
            <Button variant="ghost" size="icon" aria-label={`Forget: ${m.content}`} onClick={() => act(() => api(`/memories/${m.id}`, "DELETE"))}><Trash2 /></Button>
          </li>))}
      </ul>
    </>
  );
}

const TOOL: Record<string, string> = {
  search_documents: "Search my documents", web_search: "Search the web", tavily_search: "Search the web with Tavily",
};
const field = "mt-1 w-full rounded-md border bg-transparent px-3 py-2 text-sm font-normal";
type Draft = Omit<Subagent, "id"> & { id?: string };
const EMPTY: Draft = { name: "", description: "", instructions: "", tools: [], model: "inherit", enabled: true };

function Agents({ config }: { config: Config }) {
  const { items, error, act } = useList<Subagent>("/subagents");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [problem, setProblem] = useState("");
  const edit = (next: Draft) => { setProblem(""); setDraft(next); };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const { id, ...body } = draft!;
    if (!body.tools.length) return setProblem("Choose at least one tool.");
    try {
      await api(id ? `/subagents/${id}` : "/subagents", id ? "PUT" : "POST", body);
      setDraft(null);
      await act(async () => {});
    } catch (e) { setProblem((e as Error).message); }
  };
  const set = (change: Partial<Draft>) => setDraft((d) => ({ ...d!, ...change }));
  return (
    <>
      {items?.length === 0 && <Hint>The main agent works alone. Add an agent to give it a specialist it can ask for help, such as one that double-checks outages online.</Hint>}
      <Problem text={error} />
      <ul className="mb-4 divide-y">
        {items?.map((agent) => (
          <li key={agent.id} className="py-3 text-sm">
            <div className="flex items-center gap-1">
              <p className={cn("min-w-0 flex-1 truncate font-semibold", !agent.enabled && "text-muted-foreground")}>{agent.name}</p>
              <label className="mr-1 flex items-center gap-1.5"><input type="checkbox" className="size-4 accent-deep" checked={agent.enabled}
                onChange={() => { const { id, ...body } = agent; void act(() => api(`/subagents/${id}`, "PUT", { ...body, enabled: !agent.enabled })); }} />On</label>
              <Button variant="ghost" size="icon" aria-label={`Edit ${agent.name}`} onClick={() => edit(agent)}><Pencil /></Button>
              <Button variant="ghost" size="icon" aria-label={`Delete ${agent.name}`} onClick={() =>
                confirm(`Delete ${agent.name}?`) && act(() => api(`/subagents/${agent.id}`, "DELETE"))}><Trash2 /></Button>
            </div>
            <p className="text-muted-foreground">{agent.description}</p>
          </li>))}
      </ul>
      <Button variant="outline" className="w-full" onClick={() => edit(EMPTY)}><Plus /> Add agent</Button>

      <Dialog open={!!draft} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit agent" : "Add agent"}</DialogTitle>
            <DialogDescription>The main agent reads the description to decide when to ask for help. Changes apply from your next message, in both harnesses.</DialogDescription>
          </DialogHeader>
          {draft && (
            <form className="space-y-4 text-sm font-medium" onSubmit={save}>
              <label className="block">Name
                <Input required pattern="[a-z][a-z0-9\-]{1,39}" title="Lowercase letters, numbers and hyphens" className="mt-1 font-normal"
                  placeholder="live-checker" value={draft.name} onChange={(e) => set({ name: e.target.value })} /></label>
              <label className="block">When to use it
                <textarea required minLength={10} maxLength={500} rows={2} className={field} value={draft.description}
                  placeholder="Verifies time-sensitive facts, such as outages, with a live search." onChange={(e) => set({ description: e.target.value })} /></label>
              <label className="block">Instructions
                <textarea required minLength={10} maxLength={8000} rows={4} className={field} value={draft.instructions}
                  placeholder="Search for the claim. Report whether it is true, when it was last confirmed, and link every source." onChange={(e) => set({ instructions: e.target.value })} /></label>
              <fieldset><legend>Tools it can use</legend>
                {config.tools.map((t) => (
                  <label key={t.name} className={cn("mt-2 flex items-start gap-2 font-normal", !t.available && "text-muted-foreground")}>
                    <input type="checkbox" className="mt-0.5 size-4 accent-deep" disabled={!t.available && !draft.tools.includes(t.name)} checked={draft.tools.includes(t.name)}
                      onChange={(e) => set({ tools: e.target.checked ? [...draft.tools, t.name] : draft.tools.filter((n) => n !== t.name) })} />
                    <span>{TOOL[t.name]}{!t.available && <span className="block">Add TAVILY_API_KEY to .env to use this.</span>}</span>
                  </label>))}
              </fieldset>
              <label className="block">Model
                <select className={cn(field, "bg-background")} value={draft.model} onChange={(e) => set({ model: e.target.value })}>
                  <option value="inherit">Same as the main agent</option><option value="opus">Opus</option>
                  <option value="sonnet">Sonnet (cheaper)</option><option value="haiku">Haiku (cheapest)</option>
                </select></label>
              <Problem text={problem} />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setDraft(null)}>Cancel</Button>
                <Button type="submit">{draft.id ? "Save changes" : "Add agent"}</Button>
              </div>
            </form>)}
        </DialogContent>
      </Dialog>
    </>
  );
}

function SettingsForm({ version, onSaved }: { version: number; onSaved: () => void }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [usage, setUsage] = useState<{ cost_usd: number; replies: number } | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { api<Settings>("/settings").then(setSettings, (e) => setError(e.message)); }, []);
  useEffect(() => { api<typeof usage>("/usage").then(setUsage, () => {}); }, [version]);
  if (!settings) return <Problem text={error} />;

  const set = (change: Partial<Settings>) => { setStatus(""); setSettings({ ...settings, ...change }); };
  const save = async (e: FormEvent) => {
    e.preventDefault(); setError(""); setStatus("");
    try {
      const lost = await api<{ memories: number; chats: number }>("/settings/impact", "POST", settings);
      if ((lost.memories || lost.chats) && !confirm(
        `These settings permanently delete ${count(lost.memories, "memory", "memories")} and ${count(lost.chats, "chat")} already past the new limit. Continue?`)) return;
      await api("/settings", "PUT", settings);
      setStatus("Saved"); onSaved();
    } catch (e) { setError((e as Error).message); }
  };
  const days = (key: "memory_ttl_days" | "chat_ttl_days", label: string) => (
    <label className="block font-medium">{label}
      <span className="mt-1 flex items-center gap-2 font-normal">
        <Input type="number" min={1} max={3650} className="w-28" placeholder="Forever" value={settings[key] ?? ""}
          onChange={(e) => set({ [key]: e.target.value ? Number(e.target.value) : null })} /> days
      </span></label>
  );
  return (
    <form className="space-y-5 text-sm" onSubmit={save}>
      <label className="flex items-center gap-2 font-medium"><input type="checkbox" className="size-4 accent-deep" checked={settings.memory_enabled}
        onChange={(e) => set({ memory_enabled: e.target.checked })} /> Remember things about me</label>
      <label className="block font-medium">Memories used per message
        <Input type="number" required min={1} max={20} className="mt-1 w-28 font-normal" value={settings.recall_limit || ""}
          onChange={(e) => set({ recall_limit: Number(e.target.value) })} /></label>
      {days("memory_ttl_days", "Keep memories for")}
      {days("chat_ttl_days", "Keep chats for")}
      <p className="text-muted-foreground">Leave blank to keep forever. Time counts from the last update. A memory used in a chat stays in that chat until the chat expires.</p>
      <Problem text={error} />
      <div className="flex items-center gap-3"><Button type="submit">Save settings</Button><span role="status">{status}</span></div>
      {usage && <p className="border-t pt-4 text-muted-foreground">Last 30 days: {usage.replies} replies, about ${usage.cost_usd.toFixed(2)}.</p>}
    </form>
  );
}
