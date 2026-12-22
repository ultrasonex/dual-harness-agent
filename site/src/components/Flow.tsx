import { FLOWS } from "../data/flows.ts";
import { Controls, useNarrow, usePlayer } from "./player.tsx";

const FILL = { claude: "var(--claude)", deep: "var(--stage-deep)", bad: "var(--stage-red)", plain: "#e9eefa" };
export type Kind = keyof typeof FILL;
export type FlowData = {
  title: string; note?: string;
  nodes: Record<string, { at: [col: number, row: number]; label: string; kind?: Kind }>;
  steps: { from: string; to: string; say: string; kind?: Kind }[];
};

/** A message moving between parts of a system, one step at a time. On a phone the diagram turns to run downwards. */
export default function Flow({ name }: { name: string }) {
  const flow = FLOWS[name]!;
  const narrow = useNarrow();
  const player = usePlayer(flow.steps.length, (i) => 1400 + flow.steps[i]!.say.length * 45);
  const step = flow.steps[player.at]!;
  const cells = Object.values(flow.nodes).map((n) => n.at);
  const cols = Math.max(...cells.map((c) => c[0])) + 1, rows = Math.max(...cells.map((c) => c[1])) + 1;
  const [across, down] = narrow ? [rows, cols] : [cols, rows];
  const width = narrow ? 340 : 860, cellH = narrow ? 84 : 100;
  const boxW = Math.min(150, width / across - (narrow ? 12 : 34)), boxH = 52;
  const centre = (id: string) => {
    const [c, r] = flow.nodes[id]!.at;
    const [x, y] = narrow ? [r, c] : [c, r];
    return [(x + 0.5) * (width / across), (y + 0.5) * cellH] as const;
  };
  const edges = [...new Set(flow.steps.filter((s) => s.from !== s.to).map((s) => [s.from, s.to].sort().join("|")))];
  const active = [step.from, step.to].sort().join("|");
  const [x1, y1] = centre(step.from), [x2, y2] = centre(step.to);
  const colour = FILL[step.kind ?? "plain"];
  return (
    <figure className="stage">
      <h3>{flow.title}</h3>
      <svg viewBox={`0 0 ${width} ${down * cellH}`} aria-hidden="true">
        {edges.map((edge) => {
          const [a, b] = edge.split("|") as [string, string];
          const [ax, ay] = centre(a), [bx, by] = centre(b);
          return <line key={edge} x1={ax} y1={ay} x2={bx} y2={by} stroke={edge === active ? colour : "var(--stage-line)"} strokeWidth={edge === active ? 4 : 2} />;
        })}
        <circle key={player.at} className="packet" r="9" fill={colour}
          style={{ transform: `translate(${x2}px, ${y2 + (step.from === step.to ? 0 : 0)}px)`, "--x1": `${x1}px`, "--y1": `${y1}px` } as React.CSSProperties} />
        {Object.entries(flow.nodes).map(([id, node]) => {
          const [x, y] = centre(id);
          const on = id === step.to || id === step.from;
          const fill = node.kind ? FILL[node.kind] : on ? "#e9eefa" : "#1a2d56";
          const lines = node.label.split("\n");
          return (
            <g key={id}>
              <rect x={x - boxW / 2} y={y - boxH / 2} width={boxW} height={boxH} fill={fill} stroke={on ? "#fff" : "var(--stage-line)"} strokeWidth={id === step.to ? 4 : 1.5} />
              {lines.map((line, i) => (
                <text key={i} x={x} y={y + 5 + (i - (lines.length - 1) / 2) * 17} textAnchor="middle" fontSize={narrow ? 13 : 15} fontWeight="650"
                  fill={node.kind || on ? "#0a1b3d" : "#e9eefa"}>{line}</text>))}
            </g>
          );
        })}
      </svg>
      <p className="caption" aria-live="polite">{step.say}</p>
      <Controls player={player} name={flow.title} />
      {flow.note && <p style={{ margin: ".8rem 0 0" }}><small>{flow.note}</small></p>}
    </figure>
  );
}
