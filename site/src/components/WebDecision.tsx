import { useState } from "react";

export default function WebDecision() {
  const [match, setMatch] = useState(80);
  const [live, setLive] = useState(false);
  const [web, setWeb] = useState(true);
  const good = match >= 65;
  const goes = live || !good;
  const steps: [string, string, string?][] = [
    ["search_documents", good ? "Relevant passages found" : "Only weak matches"],
    ["The model asks itself", live ? "Does this depend on today? Yes. Documents cannot know." : good ? "Do these passages answer it? Yes." : "Do these passages answer it? No."],
    ...(goes ? [web ? ["web_search", "Current pages, treated as untrusted text"] as [string, string] : ["Web search failed", "The tool returns an error the model can read", "bad"] as [string, string, string]] : []),
    ["Answer", !goes ? "Cites refund-policy.pdf, page 4" : web ? "Cites the web page as a link" : "Says what it could not check, instead of guessing"],
  ];
  return (
    <figure className="stage">
      <h3>When does it leave the building?</h3>
      <div className="cols">
        <div>
          <label>How well do the documents match? {match}%<input type="range" min={40} max={95} value={match} onChange={(e) => setMatch(Number(e.target.value))} /></label>
          <label><input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} /> The question is about right now</label>
          <label><input type="checkbox" checked={!web} onChange={(e) => setWeb(!e.target.checked)} /> The web search is failing</label>
          <p style={{ marginTop: "1rem" }}><small>In the app there is no 65% rule. The model reads the passages and decides. The slider stands in for that judgement.</small></p>
        </div>
        <ol style={{ margin: 0 }} aria-live="polite">
          {steps.map(([name, text, bad]) => <li key={name} style={{ marginBottom: ".7rem" }}><b className={bad ? "bad-text" : ""}>{name}</b><br /><small>{text}</small></li>)}
        </ol>
      </div>
    </figure>
  );
}
