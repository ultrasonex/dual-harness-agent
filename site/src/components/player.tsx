import { useEffect, useState } from "react";

/** Play, pause, step and scrub. Nothing moves until the reader asks for it. */
export function usePlayer(length: number, delay: (i: number) => number) {
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    if (at >= length - 1) { setPlaying(false); return; }
    const timer = setTimeout(() => setAt(at + 1), delay(at));
    return () => clearTimeout(timer);
  }, [playing, at, length]);
  const go = (i: number) => { setPlaying(false); setAt(Math.max(0, Math.min(length - 1, i))); };
  const toggle = () => { if (!playing && at >= length - 1) setAt(0); setPlaying(!playing); };
  return { at, playing, go, toggle, length };
}

export function Controls({ player, name }: { player: ReturnType<typeof usePlayer>; name: string }) {
  const { at, playing, go, toggle, length } = player;
  return (
    <div className="controls">
      <button className="btn" onClick={toggle}>{playing ? "Pause" : at === length - 1 ? "Replay" : "Play"}</button>
      <button className="btn" onClick={() => go(at - 1)} disabled={at === 0}>Back</button>
      <button className="btn" onClick={() => go(at + 1)} disabled={at === length - 1}>Next</button>
      <input type="range" min={0} max={length - 1} value={at} onChange={(e) => go(Number(e.target.value))}
        aria-label={`${name}: step`} aria-valuetext={`Step ${at + 1} of ${length}`} />
      <small>{at + 1} of {length}</small>
    </div>
  );
}

export function useNarrow() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const query = matchMedia("(max-width: 40rem)");
    const update = () => setNarrow(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return narrow;
}
