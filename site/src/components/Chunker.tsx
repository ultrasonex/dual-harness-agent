import { useMemo, useState } from "react";
import vectors from "../data/vectors.json";

const TEXT = vectors.chunks.slice(1, 5).map((c) => c.text).join("\n\n");

/** The same algorithm as backend/app/documents.py, in the browser. */
export function chunk(text: string, size: number, overlap: number): [start: number, end: number][] {
  const out: [number, number][] = [];
  for (let start = 0; start < text.length;) {
    let end = Math.min(start + size, text.length);
    if (end < text.length) {
      const window = text.slice(start, end);
      for (const pattern of [/\n\s*\n/g, /[.!?]\s/g, /\s/g]) {
        const breaks = [...window.matchAll(pattern)].map((m) => m.index + m[0].length).filter((e) => e > size / 2);
        if (breaks.length) { end = start + breaks.at(-1)!; break; }
      }
    }
    out.push([start, end]);
    if (end === text.length) break;
    start = end - overlap;
  }
  return out;
}

export default function Chunker() {
  const [size, setSize] = useState(600);
  const [overlap, setOverlap] = useState(80);
  const lap = Math.min(overlap, Math.floor(size / 2) - 1);
  const chunks = useMemo(() => chunk(TEXT, size, lap), [size, lap]);
  const fact = [TEXT.indexOf("Merchant region"), TEXT.indexOf("Not available") + 13] as const;
  const whole = chunks.some(([a, b]) => a <= fact[0] && b >= fact[1]);
  const marks = [...new Set([0, TEXT.length, ...chunks.flat()])].sort((a, b) => a - b);
  return (
    <figure className="stage">
      <h3>Cut Harbor's refund policy yourself</h3>
      <div className="cols">
        <label>Chunk size: {size} characters<input type="range" min={120} max={1600} step={20} value={size} onChange={(e) => setSize(Number(e.target.value))} /></label>
        <label>Overlap: {lap} characters<input type="range" min={0} max={300} step={10} value={overlap} onChange={(e) => setOverlap(Number(e.target.value))} /></label>
      </div>
      <p aria-live="polite"><b>{chunks.length} chunks.</b> The refund window table is {whole
        ? <>kept whole in one chunk, so a search can return the rule with its heading.</>
        : <span className="bad-text">split. A search can return “180 days” without saying which region it is for.</span>}</p>
      <div style={{ maxHeight: "21rem", overflowY: "auto", whiteSpace: "pre-wrap", fontSize: ".9rem", lineHeight: 1.5 }} tabIndex={0} role="region" aria-label="Policy text divided into chunks">
        {marks.slice(0, -1).map((from, i) => {
          const inside = chunks.map(([a, b], n) => [a, b, n] as const).filter(([a, b]) => a <= from && b > from);
          const n = inside[0]?.[2] ?? 0;
          return <span key={from} style={inside.length > 1 ? { background: "#e9eefa", color: "#0a1b3d" } : { background: n % 2 ? "#1a2d56" : "transparent", boxShadow: `inset 0 -2px ${n % 2 ? "var(--stage-deep)" : "var(--claude)"}` }}>{TEXT.slice(from, marks[i + 1])}</span>;
        })}
      </div>
      <p style={{ margin: ".8rem 0 0" }}><small>Underline colour alternates by chunk. Text on a white background is the overlap, stored in both neighbours.</small></p>
    </figure>
  );
}
