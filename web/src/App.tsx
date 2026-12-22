import { Menu, PanelRight, Plus, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, setUser, type Config, type Conversation, type HarnessName, type User } from "./api";
import { Chat } from "./Chat";
import { Panel } from "./Panel";
import { Button } from "./ui/button";
import { cn } from "./utils";

export default function App() {
  const [users, setUsers] = useState<User[]>([]);
  const [user, setCurrent] = useState<User | null>(null);
  const [config, setConfig] = useState<Config | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const [people, settings] = await Promise.all([api<User[]>("/users"), api<Config>("/config")]);
      const first = people.find((p) => p.id === localStorage.getItem("user")) ?? people[0]!;
      setUser(first.id);
      setUsers(people); setConfig(settings); setCurrent(first);
    } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (error) return (
    <main className="grid h-dvh place-content-center gap-4 p-6 text-center">
      <p role="alert">{error}</p>
      <Button onClick={load}>Try again</Button>
    </main>
  );
  if (!user || !config) return <main className="grid h-dvh place-content-center text-muted-foreground">Loading</main>;

  // The key remounts everything on a user switch, so nothing from one user can stay on screen for another.
  return <Desk key={user.id} {...{ user, users, config }} onUser={(next) => {
    localStorage.setItem("user", next.id);
    setUser(next.id);
    setCurrent(next);
  }} />;
}

function Desk({ user, users, config, onUser }: { user: User; users: User[]; config: Config; onUser: (u: User) => void }) {
  const [chats, setChats] = useState<Conversation[] | null>(null);
  const [active, setActive] = useState<Conversation | null>(null);
  const [drawer, setDrawer] = useState<"chats" | "panel" | null>(null);
  const [version, setVersion] = useState(0); // bumped after each reply so memories and cost refresh
  const [error, setError] = useState("");

  const refresh = useCallback(() => {
    setVersion((v) => v + 1);
    api<Conversation[]>("/conversations").then(setChats, (e) => setError(e.message));
  }, []);
  useEffect(refresh, [refresh]);
  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(null);
    addEventListener("keydown", close);
    return () => removeEventListener("keydown", close);
  }, []);

  const start = async () => {
    const chat = await api<Conversation>("/conversations", "POST");
    setActive(chat);
    return chat.id;
  };
  const remove = async (chat: Conversation) => {
    if (!confirm(`Delete "${chat.title}"? This also deletes the agent's transcript and cannot be undone.`)) return;
    try {
      await api(`/conversations/${chat.id}`, "DELETE");
      if (active?.id === chat.id) setActive(null);
      refresh();
    } catch (e) { setError((e as Error).message); }
  };

  const side = "max-lg:fixed max-lg:inset-y-0 max-lg:z-30 max-lg:w-[min(22rem,90vw)] max-lg:shadow-2xl bg-background";
  return (
    <div className="grid h-dvh grid-cols-1 lg:grid-cols-[16rem_minmax(0,1fr)_21rem]">
      {drawer && <button aria-label="Close menu" className="fixed inset-0 z-20 bg-black/50 lg:hidden" onClick={() => setDrawer(null)} />}

      <nav aria-label="Chats" className={cn(side, "left-0 flex min-h-0 flex-col border-r", drawer !== "chats" && "max-lg:hidden")}>
        <div className="flex items-center gap-3 p-4">
          <img src="/flag.svg" alt="" className="size-7" />
          <h1 className="text-lg">Support desk</h1>
        </div>
        <label className="px-4 text-sm text-muted-foreground">Signed in as
          <select value={user.id} onChange={(e) => onUser(users.find((u) => u.id === e.target.value)!)}
            className="mt-1 h-9 w-full rounded-md border bg-background px-2 font-semibold text-foreground">
            {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </label>
        <div className="p-4">
          <Button className="w-full" onClick={() => { setActive(null); setDrawer(null); }}><Plus /> New chat</Button>
        </div>
        {error && <p role="alert" className="px-4 pb-2 text-sm text-destructive">{error}</p>}
        <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
          {chats?.length === 0 && <li className="px-2 text-sm text-muted-foreground">Your chats will appear here.</li>}
          {chats?.map((chat) => (
            <li key={chat.id} className={cn("group flex items-center rounded-md", active?.id === chat.id && "bg-muted")}>
              <button className="flex min-w-0 flex-1 items-center gap-2.5 px-2 py-2 text-left text-sm"
                aria-current={active?.id === chat.id || undefined} onClick={() => { setActive(chat); setDrawer(null); }}>
                <HarnessMark name={chat.harness} />
                <span className="truncate">{chat.title}</span>
              </button>
              <Button variant="ghost" size="icon" aria-label={`Delete ${chat.title}`}
                className="size-8 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 max-lg:opacity-100" onClick={() => remove(chat)}><Trash2 /></Button>
            </li>
          ))}
        </ul>
      </nav>

      <div className="flex min-h-0 min-w-0 flex-col">
        <header className="flex items-center justify-between border-b p-2 lg:hidden">
          <Button variant="ghost" size="icon" aria-label="Show chats" onClick={() => setDrawer("chats")}><Menu /></Button>
          <span className="truncate font-semibold">{chats?.find((c) => c.id === active?.id)?.title ?? "New chat"}</span>
          <Button variant="ghost" size="icon" aria-label="Show documents, memory and agents" onClick={() => setDrawer("panel")}><PanelRight /></Button>
        </header>
        {!config.anthropic_ready && (
          <p role="status" className="border-b bg-muted px-4 py-2 text-sm">
            Add <code>ANTHROPIC_API_KEY</code> to <code>.env</code> and restart the server to get answers.
          </p>
        )}
        <Chat chat={active?.id ?? null} initial={active?.harness ?? null} start={start} onDone={refresh} />
      </div>

      <aside aria-label="Workspace" className={cn(side, "right-0 flex min-h-0 flex-col border-l", drawer !== "panel" && "max-lg:hidden")}>
        <Button variant="ghost" size="icon" aria-label="Close" className="absolute top-2 right-2 lg:hidden" onClick={() => setDrawer(null)}><X /></Button>
        <Panel config={config} version={version} onChange={refresh} />
      </aside>
    </div>
  );
}

export function HarnessMark({ name }: { name: HarnessName | null }) {
  return <span aria-hidden className={cn("size-3 shrink-0",
    name === "claude" ? "bg-claude" : name === "deep" ? "bg-deep" : "border-2")} />;
}
