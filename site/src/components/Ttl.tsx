import { useState } from "react";

const MEMORIES = [
  { user: "Niloy", text: "Covers EU merchants", saved: 0, renewed: 60 },
  { user: "Niloy", text: "On call this week", saved: 5 },
  { user: "Marco", text: "Handles US disputes", saved: 10 },
];

export default function Ttl() {
  const [day, setDay] = useState(12);
  const [ttl, setTtl] = useState({ Niloy: 30, Marco: 0 });
  return (
    <figure className="stage">
      <h3>Move through time</h3>
      <label>Day {day}<input type="range" min={0} max={120} value={day} onChange={(e) => setDay(Number(e.target.value))} /></label>
      <div className="cols" style={{ marginTop: "1rem" }}>
        {(["Niloy", "Marco"] as const).map((user) => (
          <div key={user} className="panel">
            <b>{user}</b>
            <label>Keep memories for {ttl[user] ? `${ttl[user]} days` : "ever"}
              <input type="range" min={0} max={90} step={10} value={ttl[user]} onChange={(e) => setTtl({ ...ttl, [user]: Number(e.target.value) })} /></label>
            <ul className="plain" aria-live="polite">
              {MEMORIES.filter((m) => m.user === user && m.saved <= day).map((m) => {
                const updated = m.renewed && day >= m.renewed ? m.renewed : m.saved;
                const live = !ttl[user] || day < updated + ttl[user];
                return <li key={m.text} style={{ marginTop: ".7rem", opacity: live ? 1 : 0.65 }}>
                  <span style={{ textDecoration: live ? "none" : "line-through" }}>{m.text}</span><br />
                  <small>{live ? `Used. Last updated on day ${updated}.` : "Expired. Hidden from every read, then deleted within the hour."}</small></li>;
              })}
            </ul>
          </div>))}
      </div>
      <p style={{ margin: ".9rem 0 0" }}><small>Niloy repeats “I cover EU merchants” on day 60, which renews it. Changing a setting applies to old memories at once, because expiry is worked out when reading, not when saving.</small></p>
    </figure>
  );
}
