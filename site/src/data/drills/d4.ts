import { questions } from "../questions.ts";

export default questions("d4", [
  ["diagnosis", "The agent tells a merchant that the EU window is 90 days. The trace shows that the search returned the correct page, with 180 days, in first place. Where is the fault?", [
    ["In the model or prompt: good evidence arrived and was not used", "Retrieval and data did their jobs. Look at instructions, conflicting context or remembered text."],
    ["In the embeddings, which should be replaced with a larger and more accurate model", "They put the right page first."],
    ["In the document, which must be out of date", "It says 180 days, which is correct."],
    ["In the harness, which dropped the result", "Check that the result reached the request. The trace shows that it did."]], "agentevals"],
  ["diagnosis", "An agent repeats the same search 25 times and then stops with no answer. The tool returned an empty list each time. What is the best fix?", [
    ["Make the tool explain that nothing matched and what to try", "An empty list gives the model nothing to act on. A clear message changes its next step."],
    ["Raise the turn limit to 100", "It would search 100 times and cost four times as much."],
    ["Remove the search tool", "The agent would then guess, which is worse than stopping."],
    ["Tell the model in the system prompt that it must never repeat a call it has already made", "It might help, but the model would still not know why the search is failing."]], "agents"],
  ["diagnosis", "Since last week, 4% of answers in one harness are cut off mid-sentence. The other harness is fine. Both use the same model and prompt. What do you check first?", [
    ["How each harness handles a max_tokens stop", "Same model, different result, so the difference is in the harness. Stop handling is the obvious suspect."],
    ["Whether the model has been changed", "Both use the same one, so a change would affect both."],
    ["Whether the documents have become longer since last week", "Both read the same documents."],
    ["Whether the browser drops data", "Possible, but the browser code is shared, so both would suffer."]], "stops"],
  ["diagnosis", "A chemistry supplier's agent declines about 2% of ordinary safety questions. How should the team treat this?", [
    ["As its own failure class, with a rate and a fallback model", "Refusals are neither errors nor wrong answers. They need their own metric and their own path."],
    ["As API errors, and retry the same request", "It is a 200, and the same model usually declines again."],
    ["As normal behaviour that needs no action", "2% of customers get no answer, and nobody is counting."],
    ["As a prompt problem, by telling the model that it must never decline a customer's question", "Safety classifiers do not follow your prompt, and this can make things worse."]], "refusals"],

  ["response", "At 14:00, Harbor learns that the agent has given wrong refund windows since the 11:00 prompt release. What comes first?", [
    ["Roll back the prompt, then investigate", "Stop the harm with the fastest safe action. The evidence is in the traces and will still be there."],
    ["Find the root cause, so that the fix is right first time", "Merchants keep getting wrong answers while you look."],
    ["Write a corrected prompt and release it", "A rushed, untested change during an incident often adds a second one."],
    ["Email every merchant", "Important, and soon. But stop creating more wrong answers first."]], "agentevals"],
  ["response", "The incident is over. Which outcome of the review most reduces the chance of it happening again?", [
    ["A test built from the real failure, which blocks a release", "The lesson is now enforced by a machine, on every change."],
    ["A reminder to the team to be more careful with prompts", "Good intentions fade. Nothing in the system changed."],
    ["The name of the person who made the change", "Blame hides information next time, and prevents nothing."],
    ["A longer and more detailed document that describes what happened and when", "Useful for memory, but nobody reads it before releasing."]], "agentevals"],
  ["response", "The agent leaked one merchant's record to another. Which information does the team need first to judge how serious it is?", [
    ["Which users and records were affected, and since when", "The scope decides who must be told and how fast. Legal deadlines may already be running."],
    ["Which model version was in use", "Useful for the cause. It does not say who was harmed."],
    ["How many tokens the request used", "This has no bearing on the harm."],
    ["Whether the merchant noticed", "The duty to act does not depend on being noticed."]], "nist"],
  ["response", "During an incident, the team switches off web search with a flag, and the agent keeps answering from documents. What made this possible?", [
    ["A kill switch for each capability, tested in advance", "Being able to turn off one part keeps the rest useful, and takes seconds."],
    ["A fast deployment pipeline", "It helps, but a release is slower and riskier than a flag."],
    ["A skilled on-call engineer", "Skill cannot flip a switch that does not exist."],
    ["A line in the system prompt that tells the model to stop searching the web", "It may not obey every time. Removing the tool is certain."]], "agentevals"],
]);
