import { useState } from "react";
import { Controls, usePlayer } from "./player.tsx";

type E = { t: number; event: string; text?: string; tool?: "start" | "end" };
const EVENTS: E[] = [
  { t: 0, event: "request sent" },
  { t: 1.2, event: "tool_start  search_documents", tool: "start" },
  { t: 1.6, event: "tool_end    6 passages", tool: "end" },
  ...["Yes. ", "The EU window ", "is 180 days ", "from the settlement date, ", "so day 150 ", "is still inside it ", "(refund-policy.pdf, ", "page 4)."].map((text, i) => ({ t: 3 + i * 0.35, event: `text        "${text.trim()}"`, text })),
  { t: 6, event: "done        cost and usage" },
];

export default function Stream() {
  const player = usePlayer(EVENTS.length, (i) => ((EVENTS[i + 1]?.t ?? 0) - EVENTS[i]!.t) * 700 + 100);
  const [streaming, setStreaming] = useState(true);
  const seen = EVENTS.slice(0, player.at + 1);
  const finished = player.at === EVENTS.length - 1;
  const visible = streaming || finished;
  return (
    <figure className="stage">
      <h3>The same six seconds, with and without streaming</h3>
      <p><small>Illustrative timings.</small></p>
      <div className="controls" style={{ marginBottom: "1rem" }}>
        <button className="btn" aria-pressed={streaming} onClick={() => setStreaming(true)}>Streaming</button>
        <button className="btn" aria-pressed={!streaming} onClick={() => setStreaming(false)}>Wait for the whole reply</button>
      </div>
      <div className="cols">
        <div><b>On the wire at {EVENTS[player.at]!.t.toFixed(1)} s</b>
          <pre style={{ background: "#06122b", border: 0, minHeight: "17rem", whiteSpace: "pre-wrap" }}>{seen.map((e) => `${e.t.toFixed(1).padStart(4)}  ${e.event}`).join("\n")}</pre></div>
        <div><b>What Niloy sees</b>
          <div className="panel claude" style={{ minHeight: "11rem", marginTop: ".9rem" }}>
            {visible ? <>
              {seen.some((e) => e.tool) && <p><small>Searched documents {seen.some((e) => e.tool === "end") ? "(done)" : "(working)"}</small></p>}
              <p>{seen.map((e) => e.text ?? "").join("")}</p>
              {player.at === 0 && <p><small>Thinking</small></p>}
            </> : <p><small>Nothing yet</small></p>}
          </div>
          <p><small>{streaming ? "First sign of life at 1.2 s, first word at 3.0 s." : "First sign of life at 6.0 s. Total time is the same."}</small></p></div>
      </div>
      <Controls player={player} name="Stream" />
    </figure>
  );
}
