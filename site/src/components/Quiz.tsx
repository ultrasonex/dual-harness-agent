import { useState } from "react";
import { DOCS, type Question } from "../data/questions.ts";
import { save, shuffled } from "./progress.ts";

export function Options({ question, picked, reveal, onPick }: {
  question: Question; picked: number | null; reveal: boolean; onPick: (i: number) => void;
}) {
  return (
    <fieldset disabled={reveal}>
      <legend>{question.q}</legend>
      {shuffled(question.id).map((i) => (
        <label key={i} className={`opt ${reveal ? (i === 0 ? "right" : i === picked ? "wrong" : "") : ""}`}>
          <input type="radio" name={question.id} checked={picked === i} onChange={() => onPick(i)} />
          <span>{question.options[i]}
            {reveal && <span className="why"><b>{i === 0 ? "Correct." : i === picked ? "Your answer." : ""}</b> {question.why[i]}</span>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export function Source({ question }: { question: Question }) {
  const [name, url] = DOCS[question.doc];
  return <a href={url}>Read more: {name}</a>;
}

export function Quiz({ questions }: { questions: Question[] }) {
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const question = questions[index];
  if (!question) return null;
  const move = (to: number) => { setIndex(to); setPicked(null); setChecked(false); };
  return (
    <section className="quiz" aria-label="Practice questions">
      <Options question={question} picked={picked} reveal={checked} onPick={setPicked} />
      <div className="controls" aria-live="polite">
        {!checked
          ? <button className="btn" disabled={picked === null} onClick={() => { setChecked(true); save((p) => { p.answers[question.id] = picked === 0; }); }}>Check answer</button>
          : <><span className={`verdict ${picked === 0 ? "right" : "wrong"}`}>{picked === 0 ? "Right" : "Not quite"}</span>
              <button className="btn" onClick={() => move(index)}>Try again</button>
              <Source question={question} /></>}
        {questions.length > 1 && <span style={{ marginLeft: "auto" }}>
          <button className="btn" disabled={index === 0} onClick={() => move(index - 1)}>Back</button>{" "}
          {index + 1} of {questions.length}{" "}
          <button className="btn" disabled={index === questions.length - 1} onClick={() => move(index + 1)}>Next</button></span>}
      </div>
    </section>
  );
}
