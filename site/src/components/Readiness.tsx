import { useEffect, useState } from "react";
import { DRILLS } from "../data/drills/index.ts";
import { DOMAINS, SKILLS } from "../data/site.ts";
import { chapter, load, save } from "./progress.ts";

export default function Readiness() {
  const [progress, setProgress] = useState<ReturnType<typeof load>>({ answers: {}, labs: {} });
  useEffect(() => setProgress(load()), []);
  const ready = DOMAINS.filter((d) => state(d.id).ready).length;
  function state(domain: string) {
    const skills = SKILLS.filter((s) => s.domain === domain).map((s) => {
      const drills = DRILLS.filter((q) => q.skill === s.id);
      return { ...s, right: drills.filter((q) => progress.answers[q.id]).length, total: drills.length };
    });
    const right = skills.reduce((n, s) => n + s.right, 0), total = skills.reduce((n, s) => n + s.total, 0);
    return { skills, right, total, ready: right / total >= 0.8 && !!progress.labs[domain] };
  }
  return (
    <div>
      <h2>{ready} of {DOMAINS.length} domains ready</h2>
      {progress.exam && <p>Practice exam: {Math.round((progress.exam.right / progress.exam.total) * 100)}% on {progress.exam.date}.</p>}
      {DOMAINS.map((d) => {
        const s = state(d.id);
        return (
          <section key={d.id} style={{ marginBottom: "2rem" }}>
            <h3><a href={chapter(d.slug)}>{d.title}</a>, {d.weight}%{s.ready ? ": ready" : ""}</h3>
            <div className="meter" role="img" aria-label={`${s.right} of ${s.total} drills right`}><i style={{ width: `${(s.right / s.total) * 100}%` }} /></div>
            <p>{s.right} of {s.total} drills right. Lab {progress.labs[d.id] ? "done" : "not done"}.</p>
            <ul>{s.skills.map((k) => <li key={k.id}><a href={`${chapter(d.slug)}#${k.id}`}>{k.name}</a>: {k.right} of {k.total}</li>)}</ul>
          </section>
        );
      })}
      <button className="btn" onClick={() => {
        if (!confirm("Delete all progress in this browser?")) return;
        save((p) => { p.answers = {}; p.labs = {}; delete p.exam; });
        setProgress(load());
      }}>Reset my progress</button>
    </div>
  );
}
