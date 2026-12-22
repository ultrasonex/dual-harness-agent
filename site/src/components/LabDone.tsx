import { useEffect, useState } from "react";
import { load, save } from "./progress.ts";

export default function LabDone({ domain }: { domain: string }) {
  const [done, setDone] = useState(false);
  useEffect(() => setDone(!!load().labs[domain]), [domain]);
  return (
    <label style={{ display: "flex", gap: ".6rem", alignItems: "center", fontWeight: 650 }}>
      <input type="checkbox" checked={done} style={{ width: "1.2rem", height: "1.2rem" }}
        onChange={(e) => { setDone(e.target.checked); save((p) => { p.labs[domain] = e.target.checked; }); }} />
      I have done this lab
    </label>
  );
}
