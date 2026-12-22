/** Progress lives only in this browser. */
export type Progress = { answers: Record<string, boolean>; labs: Record<string, boolean>; exam?: { date: string; right: number; total: number } };
const KEY = "dha-progress";
export function load(): Progress {
  try { return { answers: {}, labs: {}, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { return { answers: {}, labs: {} }; }
}
export function save(change: (p: Progress) => void) {
  const progress = load();
  change(progress);
  try { localStorage.setItem(KEY, JSON.stringify(progress)); } catch { /* storage blocked: the page still works */ }
}
/** The same order every time for one question, but a different correct position across questions. */
export function shuffled(id: string): number[] {
  let seed = [...id].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
  const order = [0, 1, 2, 3];
  for (let i = 3; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((seed / 2 ** 32) * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}
export const chapter = (slug: string) => `${import.meta.env.BASE_URL.replace(/\/$/, "")}/exam/${slug}`;
