import { expect, test } from "vitest";
import { applyEvent, parseEvents, type AgentEvent, type Message } from "./api";

test("events survive any chunk boundary, even inside a character", async () => {
  const events: AgentEvent[] = [
    { type: "text", text: "Café €4.50\n\nok" },
    { type: "tool_start", id: "1", name: "search_documents", input: {}, agent: null },
    { type: "tool_end", id: "1", output: "{}", error: false },
    { type: "done", cost_usd: 0.01, harness: "claude" },
  ];
  const bytes = new TextEncoder().encode(": keep-alive\n\n" + events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(""));
  for (const size of [1, 7, 1000]) {
    const stream = new ReadableStream<Uint8Array>({
      start(c) { for (let i = 0; i < bytes.length; i += size) c.enqueue(bytes.slice(i, i + size)); c.close(); },
    });
    const seen: AgentEvent[] = [];
    for await (const event of parseEvents(stream)) seen.push(event);
    expect(seen).toEqual(events);
    const empty: Message = { id: 1, role: "assistant", content: "", harness: "claude", steps: [], status: "running", cost_usd: 0 };
    const message = seen.reduce(applyEvent, empty);
    expect(message).toMatchObject({ content: "Café €4.50\n\nok", status: "done", cost_usd: 0.01 });
    expect(message.steps[0]!.output).toBe("{}");
  }
});
