/** Checks every internal link, anchor and repository link in the built site. With --external, also the outside ones. */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { DOCS } from "./src/data/questions.ts";

const base = "/dual-harness-agent", repo = "https://github.com/ultrasonex/dual-harness-agent/";
const pages = readdirSync("dist", { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".html"));
const problems = new Set<string>(), outside = new Set<string>(Object.values(DOCS).map((d) => d[1]));
for (const page of pages) {
  const html = readFileSync(`dist/${page}`, "utf8");
  for (const [, raw] of html.matchAll(/(?:href|src|component-url|renderer-url)="([^"]+)"/g)) {
    const link = raw!.replaceAll("&#38;", "&").replaceAll("&amp;", "&");
    const [path, anchor] = link.split("#") as [string, string?];
    if (link.startsWith(repo + "blob/main/")) {
      if (!existsSync("../" + path.slice(repo.length + 10))) problems.add(`${page}: no file for ${link}`);
    } else if (/^https?:/.test(link)) outside.add(path);
    else if (link.startsWith("#") || link.startsWith(base)) {
      const target = link.startsWith("#") ? page : path.slice(base.length + 1);
      const file = [target, `${target}/index.html`, `${target}index.html`, `${target}.html`].find((f) => f && f.includes(".") && existsSync(`dist/${f}`));
      if (!file) problems.add(`${page}: broken link ${link}`);
      else if (anchor && !readFileSync(`dist/${file}`, "utf8").includes(`id="${anchor}"`)) problems.add(`${page}: no anchor ${link}`);
    } else problems.add(`${page}: link outside the base path ${link}`);
  }
}
if (process.argv.includes("--external")) {
  await Promise.all([...outside].filter((u) => !u.startsWith(repo) && !u.startsWith("https://ultrasonex") && u !== repo.slice(0, -1)).map(async (url) => {
    const status = await fetch(url, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(30_000) }).then((r) => r.status, (e) => String(e));
    if (status !== 200) problems.add(`${status} ${url}`);
  }));
}
if (problems.size) { console.error([...problems].join("\n")); process.exit(1); }
console.log(`${pages.length} pages, ${outside.size} outside links. No broken links.`);
