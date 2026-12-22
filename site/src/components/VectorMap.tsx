import { useState } from "react";
import vectors from "../data/vectors.json";

const NOTE = [
  "Clear winner. Page 4 holds the refund windows.",
  "The right page is 3, the reversal procedure, but it ranks fourth. Six results are returned, so the model still sees it. A reranker would lift it.",
  "Page 7, approval limits, wins. The words “4,500” and “10,000” do not match, but the meaning does.",
  "Page 8 wins because chargebacks also have a fee. Page 6, the fees section, is second. Vague questions get vague results.",
  "“Dispute” and “chargeback” are close in meaning, so page 8 wins although the words differ.",
  "Nothing in the policy can answer this, yet the best score is still 0.56. A low score is a hint, not a verdict.",
];

export default function VectorMap() {
  const [q, setQ] = useState(0);
  const query = vectors.queries[q]!;
  const ranked = query.scores.map((score, i) => ({ score, i })).sort((a, b) => b.score - a.score);
  const place = ([x, y]: number[]) => [30 + x! * 440, 25 + y! * 270] as const;
  const [qx, qy] = place(query.xy);
  return (
    <figure className="stage">
      <h3>Every passage is a point. So is the question.</h3>
      <div className="controls" style={{ marginBottom: ".9rem" }}>
        {vectors.queries.map((item, i) => <button key={i} className="btn" aria-pressed={i === q} onClick={() => setQ(i)}>{item.text}</button>)}
      </div>
      <div className="cols">
        <svg viewBox="0 0 500 320" role="img" aria-label="Map of passages and the chosen question">
          {ranked.slice(0, 3).map(({ i }) => { const [x, y] = place(vectors.chunks[i]!.xy); return <line key={i} x1={qx} y1={qy} x2={x} y2={y} stroke="var(--claude)" strokeWidth="2" />; })}
          {vectors.chunks.map((c, i) => {
            const [x, y] = place(c.xy); const rank = ranked.findIndex((r) => r.i === i);
            return <g key={i}><circle cx={x} cy={y} r={rank < 3 ? 15 : 11} fill={rank < 3 ? "var(--claude)" : "#41588c"} /><text x={x} y={y + 5} textAnchor="middle" fontSize="13" fontWeight="700" fill={rank < 3 ? "#0a1b3d" : "#fff"}>{c.page}</text></g>;
          })}
          <rect x={qx - 9} y={qy - 9} width="18" height="18" fill="#fff" transform={`rotate(45 ${qx} ${qy})`} />
        </svg>
        <div aria-live="polite">
          {ranked.slice(0, 5).map(({ score, i }) => (
            <div key={i} style={{ marginBottom: ".55rem" }}>
              <small>Page {vectors.chunks[i]!.page}: {vectors.chunks[i]!.text.split("\n")[0]!.replace(/^\d+\. /, "").slice(0, 38)} <b>{score.toFixed(3)}</b></small>
              <div className="bar"><i style={{ width: `${Math.max(2, (score - 0.45) / 0.4 * 100)}%` }} /></div>
            </div>))}
          <p>{NOTE[q]}</p>
        </div>
      </div>
      <p style={{ margin: 0 }}><small>Real embeddings from this repo (bge-small-en-v1.5). Scores use all 384 dimensions; the map squeezes them into two, so distances on it are approximate. Numbers are page numbers, the diamond is the question, bars start at 0.45.</small></p>
    </figure>
  );
}
