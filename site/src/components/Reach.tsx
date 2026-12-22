import { useState } from "react";

const TOGGLES = [
  ["builtins", "Leave the default built-in tools on", "tools is not set"],
  ["bypass", "Skip permission checks", 'permission_mode="bypassPermissions"'],
  ["project", "Load settings from the working folder", 'setting_sources=["project"]'],
  ["shared", "Share one folder and config between users", "cwd and CLAUDE_CONFIG_DIR are shared"],
] as const;

export default function Reach() {
  const [on, setOn] = useState<Record<string, boolean>>({});
  const reach: [string, boolean, string][] = [
    ["Niloy's documents and memories", true, "Through the app's own tools"],
    ["The public web", true, "Through WebSearch"],
    ["Files on the server", !!on.builtins, on.builtins ? "Read works without a prompt inside the working folder" : "No file tool exists"],
    ["A shell on the server", !!(on.builtins && on.bypass), on.builtins ? (on.bypass ? "Bash exists and nothing stops it" : "Bash exists. dontAsk refuses everything except read-only commands") : "No Bash tool exists"],
    ["Hooks and MCP servers from the folder", !!on.project, on.project ? "A planted settings file can run commands at start-up" : "Folder settings are ignored"],
    ["Marco's transcripts", !!(on.shared && on.builtins), on.shared ? (on.builtins ? "Same disk, and file tools are switched on" : "On the same disk, but nothing can read it yet") : "Each run has its own private folder"],
  ];
  return (
    <figure className="stage">
      <h3>What can this agent reach?</h3>
      <p><small>All off is the configuration this app ships with.</small></p>
      <div className="cols">
        <div>
          {TOGGLES.map(([id, label, code]) => (
            <label key={id} style={{ marginBottom: ".8rem" }}>
              <input type="checkbox" checked={!!on[id]} onChange={(e) => setOn({ ...on, [id]: e.target.checked })} /> {label}<br /><code>{code}</code>
            </label>))}
        </div>
        <ul className="plain" aria-live="polite">
          {reach.map(([what, open, why], i) => (
            <li key={what} style={{ borderLeft: `.4rem solid ${open ? (i < 2 ? "var(--claude)" : "var(--stage-red)") : "var(--stage-line)"}`, paddingLeft: ".7rem", marginBottom: ".7rem" }}>
              <b>{what}: {open ? "reachable" : "closed"}</b><br /><small>{why}</small>
            </li>))}
        </ul>
      </div>
    </figure>
  );
}
