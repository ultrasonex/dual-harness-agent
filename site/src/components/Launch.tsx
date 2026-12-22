import { useState } from "react";

const ITEMS: [string, boolean, string][] = [
  ["Every query filters by user", true, "In place. Tests prove that one user cannot read another's data."],
  ["Real sign-in", false, "Missing on purpose. X-User-Id is trusted from the browser. Replace current_user before anyone else can reach the port."],
  ["Spending limit per reply", true, "In place: max_budget_usd in one harness, a running total in the other."],
  ["Spending limit per user per day", false, "Missing. One user can send many replies. Add a daily check to the usage query."],
  ["Traces without customer text", true, "In place. Spans hold names, timings and counts only."],
  ["Alerts on quality", false, "Missing. Nothing tells you that answers got worse. See the observability chapter."],
  ["Evaluation gate", true, "In place: evals/run.py exits with an error below the pass rate."],
  ["Limit on simultaneous runs", false, "Missing. Each Claude reply is a process of up to about 1 GB. Two hundred engineers need a queue."],
  ["Stop, timeout and lease", true, "In place. A crashed server cannot lock a chat forever."],
  ["Backups of Postgres", false, "Missing. All state is in one Docker volume."],
];

export default function Launch() {
  const [guess, setGuess] = useState<Record<number, boolean>>({});
  const [shown, setShown] = useState(false);
  const right = ITEMS.filter(([, ok], i) => (guess[i] ?? false) === ok).length;
  return (
    <figure className="stage">
      <h3>Launch review: tick what this app already has</h3>
      <ul className="plain">
        {ITEMS.map(([name, ok, why], i) => (
          <li key={name} style={{ borderTop: "1px solid var(--stage-line)", padding: ".5rem 0" }}>
            <label><input type="checkbox" disabled={shown} checked={!!guess[i]} onChange={(e) => setGuess({ ...guess, [i]: e.target.checked })} /> <b>{name}</b></label>
            {shown && <small className={ok ? "" : "bad-text"}>{why}</small>}
          </li>))}
      </ul>
      <div className="controls" aria-live="polite">
        <button className="btn" onClick={() => setShown(!shown)}>{shown ? "Try again" : "Check my review"}</button>
        {shown && <b>{right} of {ITEMS.length} right</b>}
      </div>
    </figure>
  );
}
