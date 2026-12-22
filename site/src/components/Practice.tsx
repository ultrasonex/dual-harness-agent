import { useEffect, useState } from "react";
import { PRACTICE } from "../data/practice.ts";
import { DOMAINS, SKILLS } from "../data/site.ts";
import { chapter, load, save } from "./progress.ts";
import { Options, Source } from "./Quiz.tsx";

const LIMIT = 120 * 60;
const KEY = "dha-practice";
type State = { picks: Record<string, number>; flags: Record<string, boolean>; endsAt: number; finished: boolean };
const domainOf = (skill: string) => SKILLS.find((s) => s.id === skill)!.domain;

export default function Practice() {
  const [state, setState] = useState<State | null>(null);
  const [index, setIndex] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [last, setLast] = useState<ReturnType<typeof load>["exam"]>();

  useEffect(() => {
    setLast(load().exam);
    try { setState(JSON.parse(localStorage.getItem(KEY) ?? "null")); } catch { /* start fresh */ }
  }, []);
  useEffect(() => {
    if (!state || state.finished) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [state?.finished, !state]);

  const update = (next: State | null) => {
    setState(next);
    try { next ? localStorage.setItem(KEY, JSON.stringify(next)) : localStorage.removeItem(KEY); } catch { /* storage blocked */ }
  };
  const finish = (s: State) => {
    const right = PRACTICE.filter((q) => s.picks[q.id] === 0).length;
    update({ ...s, finished: true });
    save((p) => { p.exam = { date: new Date().toISOString().slice(0, 10), right, total: PRACTICE.length }; });
    setIndex(0);
    scrollTo(0, 0);
  };
  const left = state ? Math.max(0, Math.round((state.endsAt - now) / 1000)) : LIMIT;
  useEffect(() => { if (state && !state.finished && left === 0) finish(state); }, [left]);

  if (!state) return (
    <div>
      {last && <p>Last attempt: {Math.round((last.right / last.total) * 100)}% on {last.date}.</p>}
      <p>The clock keeps running if you close the page. Answers are explained at the end.</p>
      <button className="btn" onClick={() => { setNow(Date.now()); setIndex(0); update({ picks: {}, flags: {}, endsAt: Date.now() + LIMIT * 1000, finished: false }); }}>Start the exam</button>
    </div>
  );

  const question = PRACTICE[index]!;
  const answered = Object.keys(state.picks).length;
  const right = PRACTICE.filter((q) => state.picks[q.id] === 0).length;
  return (
    <div>
      {state.finished ? (
        <section aria-label="Result">
          <h2>{Math.round((right / PRACTICE.length) * 100)}% right</h2>
          <table><thead><tr><th>Domain</th><th>Right</th><th>Next step</th></tr></thead><tbody>
            {DOMAINS.map((d) => {
              const mine = PRACTICE.filter((q) => domainOf(q.skill) === d.id);
              const good = mine.filter((q) => state.picks[q.id] === 0).length;
              return <tr key={d.id}><td>{d.title}</td><td>{good} of {mine.length}</td><td>{good / mine.length >= 0.8 ? "Good" : <a href={chapter(d.slug)}>Study this chapter again</a>}</td></tr>;
            })}</tbody></table>
        </section>
      ) : (
        <div className="controls" style={{ position: "sticky", top: 0, background: "var(--bg)", padding: ".6rem 0", zIndex: 2, borderBottom: "1px solid var(--line)" }}>
          <b role="timer">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")} left</b>
          <span>{answered} of {PRACTICE.length} answered</span>
          <button className="btn" style={{ marginLeft: "auto" }} onClick={() => { if (confirm(answered < PRACTICE.length ? `${PRACTICE.length - answered} questions have no answer. Finish anyway?` : "Finish the exam?")) finish(state); }}>Finish</button>
        </div>
      )}
      <section className="quiz" aria-label={`Question ${index + 1}`}>
        <p><b>Question {index + 1} of {PRACTICE.length}</b></p>
        <Options question={question} picked={state.picks[question.id] ?? null} reveal={state.finished}
          onPick={(i) => update({ ...state, picks: { ...state.picks, [question.id]: i } })} />
        <div className="controls">
          <button className="btn" disabled={index === 0} onClick={() => setIndex(index - 1)}>Back</button>
          <button className="btn" disabled={index === PRACTICE.length - 1} onClick={() => setIndex(index + 1)}>Next</button>
          {state.finished ? <Source question={question} />
            : <button className="btn" aria-pressed={!!state.flags[question.id]} onClick={() => update({ ...state, flags: { ...state.flags, [question.id]: !state.flags[question.id] } })}>Flag for review</button>}
        </div>
      </section>
      <nav aria-label="All questions" className="exam-map">
        {PRACTICE.map((q, i) => {
          const pick = state.picks[q.id];
          const status = state.finished ? (pick === 0 ? "right" : "wrong") : state.flags[q.id] ? "flagged" : pick !== undefined ? "answered" : "open";
          return <button key={q.id} className={status} aria-current={i === index} aria-label={`Question ${i + 1}, ${status}`} onClick={() => setIndex(i)}>{i + 1}</button>;
        })}
      </nav>
      {state.finished && <button className="btn" onClick={() => { setLast(load().exam); update(null); }}>Take it again</button>}
    </div>
  );
}
