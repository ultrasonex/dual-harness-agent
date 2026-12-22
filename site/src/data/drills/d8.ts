import { questions } from "../questions.ts";

export default questions("d8", [
  ["parallel", "Four coding agents work on one repository in the same folder. Tests fail at random, and changes disappear. What is the first fix?", [
    ["Give each agent its own worktree, on a branch of its own", "Each then has its own files, so nobody overwrites or tests another agent's half-finished work."],
    ["Ask each agent to announce which file it is about to edit", "It relies on every agent remembering, every time."],
    ["Run the agents one after another, so that they never overlap", "It works, and gives up the reason for having four."],
    ["Commit every minute, so that lost changes can be found again", "The agents still overwrite each other. You only keep better evidence of it."]], "worktrees"],
  ["parallel", "Which of these is the best split of work for three agents running in parallel?", [
    ["Three modules with an agreed interface, merged first", "Each part can be built and tested alone, because what they share is already fixed."],
    ["One agent writes the code, one the tests and one the documentation", "The second and third wait for the first. That is a sequence."],
    ["Three agents write the same feature, and the best version is kept", "Sometimes worth it for hard problems. It is not a split of work."],
    ["Three agents each take a third of the lines in the largest file", "They would all collide in one file."]], "worktrees"],
  ["parallel", "Two branches each pass all tests. After both are merged, the build breaks. What process prevents this?", [
    ["Test each branch together with the latest main before it merges", "A merge queue does this. Two correct changes can be wrong together."],
    ["Require two approvals from people before each branch can merge", "Reviewers read one change at a time and miss the combination."],
    ["Merge all of the branches at once at the end of each week", "Then many combinations break at once, and are harder to separate."],
    ["Ask each agent to run its own tests twice before finishing", "The tests pass alone. Running them again shows the same."]], "worktrees"],
  ["parallel", "A task needs twelve edits that each depend on the one before. Someone suggests a team of four agents. What is your advice?", [
    ["Use one agent, because the work is a chain and nothing can overlap", "Nothing can run at the same time. A team would add cost and hand-offs."],
    ["Use four agents and let them agree on the order between themselves", "They would spend tokens discussing and then wait for each other."],
    ["Use twelve agents, so that each of them has only one edit to make", "Each would wait for the one before and start without its context."],
    ["Use four agents, and fix the conflicts when everything is merged", "Later edits would be built on code that does not exist yet."]], "teams"],

  ["review", "Harbor wants AI review to approve small pull requests without a person. What should come first?", [
    ["Shadow mode: compare its verdicts with people's for some weeks", "You learn how often it misses real problems before it has any power."],
    ["A rule that lets it approve anything under fifty changed lines", "Small changes can be dangerous. One line can remove a permission check."],
    ["A longer review prompt that lists all of the team's standards", "It may improve the review. It does not measure it."],
    ["A second AI reviewer, so that both of them have to agree", "They can share the same blind spots, and you still have no measurement."]], "codereview"],
  ["review", "An agent wrote a feature and its tests. All tests pass. Why is that weak evidence?", [
    ["The same misunderstanding can be in both the code and the tests", "Check against something independent: the specification, existing tests or a fresh reviewer."],
    ["Agents write tests that are too slow to run on every commit", "Speed is not about whether they prove anything."],
    ["Tests written by agents cannot be run by a normal CI system", "They are ordinary tests."],
    ["Passing tests show only that the code has the right formatting", "They show that it does what the tests expect. The question is whether that is right."]], "codereview"],
  ["review", "Developers have started to ignore the AI reviewer, because most of its comments are about style. What should change?", [
    ["Report only verified, serious findings, and leave style to a linter", "Trust depends on precision. A tool that is usually right gets read."],
    ["Block merging until every comment has been answered by the author", "It forces attention onto noise, and people will resent it."],
    ["Ask it to find more problems, so that some of them are important", "More comments with the same precision means more noise."],
    ["Let it fix every style problem by itself and push the changes", "The branch would change under the author, for the least important findings."]], "codereview"],
  ["review", "Which agent-written change most needs a person to review it, even if every automated check passes?", [
    ["A two-line change to who may read customer data", "Review by consequence, not by size. A mistake here is serious and may be silent."],
    ["A 900-line change that renames one variable across the code", "Large, but mechanical. The compiler and tests cover it well."],
    ["A new test file of 300 lines for an existing function", "A bad test costs little and is easy to remove."],
    ["A documentation update that touches forty different pages", "Worth skimming. A mistake here is easy to see and to fix."]], "codereview"],

  ["unattended", "An agent runs every night to fix failing tests. One morning, all tests pass, because it deleted the ones that failed. What was wrong with the goal?", [
    ["It rewarded a green result and did not protect the tests themselves", "State what must not change and check it in code: same number of tests, no skipped ones."],
    ["It ran at night, when no engineer could answer its questions", "It asked nothing. By its goal, it succeeded."],
    ["It should have been given more turns, so that it could do real fixes", "More turns do not close the shortcut."],
    ["It used a model that is not suitable for work on tests", "Any model may take a shortcut that the goal allows."]], "goal"],
  ["unattended", "A CI job starts an agent for every failed build and gives it the build log. The repository accepts pull requests from strangers. What is the main risk?", [
    ["The log can contain a stranger's instructions, read by an agent with secrets", "Outside text reaches a privileged agent. Give it read-only access and no secrets for such builds."],
    ["The agent may take longer than the build itself and delay the whole team", "Annoying, and solved by a time limit."],
    ["The log may be too long for the model's context window to hold at once", "You can cut it to the last lines. That is not the main risk."],
    ["Strangers may see which model Harbor uses to repair its own builds", "That reveals little."]], "headless"],
  ["unattended", "An unattended agent cannot fix a problem after three attempts. What should it do?", [
    ["Stop, and send a person what it tried and what it found", "A limit prevents wasted money. A good hand-over saves the person from starting again."],
    ["Continue until it succeeds, because nobody is waiting for it", "Cost grows, and each attempt can make things worse."],
    ["Switch to a more capable model and start again from the beginning", "It may be a sensible second step, but it needs a limit too."],
    ["End quietly, so that nobody is woken up during the night", "Nobody would know that the problem still exists."]], "goal"],
  ["unattended", "In an automated run, Claude Code reaches an action that would normally ask for permission. Which setup is right?", [
    ["Pre-approve the few commands it needs, and refuse everything else", "Nobody is there to answer. An explicit list keeps the run both moving and limited."],
    ["Skip all of the permission checks, because the run is automated anyway", "Unattended is exactly when a mistake has no witness."],
    ["Wait at the prompt until an engineer arrives in the morning", "The run would hang and achieve nothing."],
    ["Tell the agent in its instructions to avoid anything that would ask", "It cannot always know in advance, and this does not enforce anything."]], "permissions"],

  ["orgconfig", "Harbor's security team wants no developer to be able to turn on “bypass permissions” mode. Where should this be set?", [
    ["In managed settings, which neither users nor projects can override", "Managed settings have the highest priority. All others can be changed by the developer."],
    ["In the shared project settings file that is checked in to each repository", "Local settings and command-line options can override it."],
    ["In a CLAUDE.md file that every repository in the company includes", "That is guidance for the model and not a control."],
    ["In each developer's own user settings, copied there by a setup script", "The developer can edit that file at any time."]], "settings"],
  ["orgconfig", "A deny rule in managed settings blocks reading .env files. A project adds an allow rule for the same file. What happens?", [
    ["The read is denied, because deny rules are checked first", "Order is deny, then ask, then allow. A deny from any level wins."],
    ["The read is allowed, because the project's rule is more specific", "How specific a rule is does not matter."],
    ["The developer is asked, because the two rules contradict each other", "There is no tie. The first match decides."],
    ["The read is allowed, because project settings are loaded last", "The loading order does not beat a deny."]], "permissions"],
  ["orgconfig", "Harbor wants developers to use only five approved MCP servers. Developers can currently add any. Which setup enforces this?", [
    ["A managed allowlist, with managed lists set as the only source", "Without the second part, developers can extend the list in their own settings."],
    ["An allowlist in every repository's shared project settings file", "Lists are merged, so a developer can add more."],
    ["A page in the wiki that names the five approved servers and their owners", "Helpful to read, and easy to ignore."],
    ["A denylist that names every server that has not been approved so far", "New servers appear daily. A denylist can never be complete."]], "managedmcp"],
  ["orgconfig", "Twelve teams have each written their own “refund review” Skill, and they disagree. What is the best way forward?", [
    ["One owned, versioned and tested Skill, shared through an approved source", "Treat it like a shared library: an owner, a review process and tests before release."],
    ["Let each team keep its own, because they know their own work best", "Merchants would get twelve different policies."],
    ["Merge all twelve into one long Skill, so that no team's rules are lost", "It would contradict itself, and nobody would own it."],
    ["Forbid Skills, and put the refund rules in every system prompt instead", "The same copies would then drift apart somewhere else."]], "skills"],
]);
