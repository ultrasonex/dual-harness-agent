export type HarnessName = "claude" | "deep";
export type Step = {
  id: string; name: string; input: Record<string, unknown>; agent: string | null; output?: string; error?: boolean;
};
export type Message = {
  id: number | string; role: "user" | "assistant"; content: string; harness: HarnessName | null;
  steps: Step[]; status: string; cost_usd: number;
};
export type AgentEvent =
  | { type: "text"; text: string }
  | ({ type: "tool_start" } & Step)
  | { type: "tool_end"; id: string; output: string; error: boolean }
  | { type: "error"; kind: string; message: string }
  | { type: "done"; cost_usd: number; harness: HarnessName };
export type Conversation = { id: string; title: string; harness: HarnessName | null; last_activity: string };
export type User = { id: string; name: string };
export type Config = { model: string; ready: Record<HarnessName, boolean>; tools: { name: string; available: boolean }[] };
export type Settings = {
  memory_enabled: boolean; recall_limit: number; memory_ttl_days: number | null; chat_ttl_days: number | null;
};
export type Memory = { id: string; content: string; updated_at: string; expires_at: string | null };
export type Doc = { id: string; name: string; pages: number; chunks: number };
export type Subagent = {
  id: string; name: string; description: string; instructions: string; tools: string[]; model: string; enabled: boolean;
};

let userId = "";
export const setUser = (id: string) => { userId = id; };

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, { ...init, headers: { "X-User-Id": userId, ...init.headers } });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new Error("Cannot reach the server. Check that it is running.");
  }
  if (response.ok) return response;
  const detail = (await response.json().catch(() => null))?.detail;
  throw new Error(
    typeof detail === "string" ? detail
      : Array.isArray(detail) ? detail.map((d) => `${d.loc?.at(-1)}: ${d.msg}`).join(". ")
      : `The server returned an error (${response.status}).`,
  );
}

export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await request(path, body instanceof FormData ? { method, body } : {
    method, ...(body !== undefined && { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
  });
  return response.status === 204 ? (undefined as T) : response.json();
}

// region: stream
/** Split a server-sent event stream into events. A network chunk can end anywhere, even inside a character. */
export async function* parseEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<AgentEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) return;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split("\n\n");
    buffer = frames.pop()!;
    for (const frame of frames) if (frame.startsWith("data: ")) yield JSON.parse(frame.slice(6));
  }
}

export async function* send(chat: string, text: string, harness: HarnessName, signal: AbortSignal) {
  const response = await request(`/conversations/${chat}/messages`, {
    method: "POST", signal, body: JSON.stringify({ text, harness }), headers: { "Content-Type": "application/json" },
  });
  yield* parseEvents(response.body!);
}

export function applyEvent(message: Message, event: AgentEvent): Message {
  switch (event.type) {
    case "text": return { ...message, content: message.content + event.text };
    case "tool_start": return { ...message, steps: [...message.steps, event] };
    case "tool_end": return {
      ...message,
      steps: message.steps.map((s) => (s.id === event.id ? { ...s, output: event.output, error: event.error } : s)),
    };
    case "error": return { ...message, status: event.kind };
    case "done": return { ...message, status: "done", cost_usd: event.cost_usd };
  }
}
// endregion
