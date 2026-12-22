/** Fails the build when a skill lacks its section, lab, scenario or drills, or when the answers can be guessed from their length. */
import { existsSync, readFileSync } from "node:fs";
import { DRILLS } from "./src/data/drills/index.ts";
import { FOUNDATIONS } from "./src/data/foundations.ts";
import { PRACTICE } from "./src/data/practice.ts";
import { DOMAINS, SKILLS } from "./src/data/site.ts";

const problems: string[] = [];
const expect = (ok: boolean, message: string) => { if (!ok) problems.push(message); };

expect(SKILLS.length === 25, "there must be 25 skills");
for (const domain of DOMAINS) {
  const page = readFileSync(`src/pages/exam/${domain.slug}.mdx`, "utf8");
  const lab = `../labs/${domain.lab}`;
  expect(existsSync(lab), `${domain.id}: no lab`);
  for (const skill of SKILLS.filter((s) => s.domain === domain.id)) {
    const section = page.split(`<Skill id="${skill.id}">`)[1]?.split("</Skill>")[0] ?? "";
    expect(section.length > 600, `${skill.id}: section missing or too short`);
    expect(section.includes("**At Harbor,**"), `${skill.id}: no Harbor scenario`);
    expect(existsSync(lab) && readFileSync(lab, "utf8").includes(`# skill: ${skill.id}\n`), `${skill.id}: not in the lab`);
    expect(DRILLS.filter((q) => q.skill === skill.id).length === 4, `${skill.id}: needs four drills`);
    expect(PRACTICE.some((q) => q.skill === skill.id), `${skill.id}: not in the practice exam`);
  }
  const count = PRACTICE.filter((q) => SKILLS.find((s) => s.id === q.skill)!.domain === domain.id).length;
  expect(count === domain.exam, `${domain.id}: ${count} practice questions instead of ${domain.exam}`);
}

const basics = FOUNDATIONS.flatMap((t) => t.questions);
const all = [...DRILLS, ...PRACTICE, ...basics];
expect(new Set(all.map((q) => q.q)).size === all.length, "a question is repeated");
for (const q of all) {
  expect(q.options.length === 4 && new Set(q.options).size === 4, `${q.id}: needs four different options`);
  expect(q.why.every((w) => w.length > 5), `${q.id}: an option has no explanation`);
}
for (const [name, set] of Object.entries({ drills: DRILLS, practice: PRACTICE })) {
  for (const [word, pick] of [["longest", Math.max], ["shortest", Math.min]] as const) {
    const share = set.filter((q) => q.options[0]!.length === pick(...q.options.map((o) => o.length))).length / set.length;
    expect(share <= 0.45, `${name}: always choosing the ${word} option scores ${Math.round(share * 100)}%`);
  }
}

if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
console.log(`Exam content: 25 skills, ${DRILLS.length} drills, ${PRACTICE.length} practice questions, ${basics.length} basics. All checks passed.`);
