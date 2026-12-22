import { questions } from "../questions.ts";

export default questions("d5", [
  ["evals", "Harbor's 40 test cases were all written by the engineer who wrote the prompt. The agent passes every one, and merchants still complain. What is the best next step?", [
    ["Build cases from real merchant questions, including ones that went badly", "The set has to look like real use. One author tests what that author already thought of."],
    ["Write another 40 cases in the same style, so that coverage doubles", "The same blind spots, twice."],
    ["Ask the model to grade itself more strictly on the existing cases", "Stricter grading does not add the questions that are missing."],
    ["Raise the required pass rate from 90% to 100% before each release", "It already passes them all, so this changes nothing."]], "evals"],
  ["evals", "A regression suite has scored 100% for two months. What does that tell the team?", [
    ["It guards against regressions but no longer shows progress", "A saturated suite is a good safety net. To compare improvements, add harder cases."],
    ["The agent is finished, and the team can stop evaluating it", "It means the known cases pass. New failures come from cases that are not in the set."],
    ["The suite has become useless and should be deleted to save money", "It still catches the day something breaks, which is its job."],
    ["The grader is broken, because no agent can be right every time", "Possible, and worth a spot check, but known cases passing is not strange."]], "agentevals"],
  ["evals", "The team put 15 of its evaluation cases into the prompt as examples. The score rose from 82% to 94%. How should this be read?", [
    ["As contamination: those 15 cases must leave the test set before anyone trusts a score", "The model was shown the answers. Only unseen cases measure skill."],
    ["As proof that examples improve the agent's general ability", "They may, but this score cannot show it, because it includes the examples."],
    ["As a sign that the remaining cases should be added to the prompt too", "Then the score would reach 100% and mean nothing."],
    ["As random variation between two runs of the same evaluation", "Twelve points is large, and there is an obvious cause."]], "evals"],
  ["evals", "An agent's results vary between runs. A pull request changes the prompt, and the pass rate moves from 88% to 91% on 50 cases, run once each. Should CI treat it as an improvement?", [
    ["Not yet: run each case several times and look at the spread", "Three points is one or two cases. That is within normal variation for a set this small."],
    ["Yes, because the new number is higher than the old number", "A second run of the same prompt could move by as much."],
    ["Yes, provided that the engineer agrees that the answers look better", "An impression after seeing the score is not independent evidence."],
    ["No, because a prompt change can never be measured reliably", "It can, with more cases or more runs per case."]], "agentevals"],

  ["judge", "A model judge compares two answers and picks the first one 70% of the time, even when the answers are swapped. What should the team do?", [
    ["Judge each pair in both orders, and count only the verdicts that stay the same", "This is position bias. A verdict that flips with the order carries no information."],
    ["Always put the new version second, so that it has to work harder to win", "This builds the bias into every comparison."],
    ["Tell the judge in its prompt that it must be fair to both of the answers", "It may help a little. Without checking both orders, you cannot know."],
    ["Subtract 20 points from whichever answer is shown in the first position", "The bias is not the same size for every pair, so a fixed correction is wrong."]], "agentevals"],
  ["judge", "How should Harbor decide whether its judge can replace human review of refund answers?", [
    ["Measure how often it agrees with people on a labelled sample of real answers", "Compare it with how often two people agree. That is the realistic ceiling."],
    ["Check that it gives the same score when it is run twice", "That shows consistency. It may be consistently wrong."],
    ["Use the most capable model that is available, at the highest effort", "A stronger judge is still an unmeasured one."],
    ["Ask the judge to report its own confidence with every score", "Self-reported confidence also needs checking against people."]], "agentevals"],
  ["judge", "A judge scores answers from 1 to 10 for “quality”. Its scores cluster at 7 and 8, and two reviewers cannot explain them. What is the best change?", [
    ["Replace it with separate yes-or-no checks, such as “cites the right page”", "Specific questions get repeatable answers, and a failure says what is wrong."],
    ["Change the scale to 1 to 100, so that there is more room between answers", "More numbers do not make “quality” any clearer."],
    ["Average the scores of five judges that all use the same prompt", "Averaging a vague question gives a precise-looking vague answer."],
    ["Ask the judge to use the whole range of the scale more evenly", "It would spread the scores without making them mean more."]], "agentevals"],
  ["judge", "The judge model is upgraded, and every team's quality score jumps by six points overnight. What should have been in place?", [
    ["A fixed, human-labelled set that is re-scored whenever the judge changes", "It separates a change in the ruler from a change in the thing measured."],
    ["An alert that fires when quality improves by more than five points in one day", "It would notice the jump but could not say why."],
    ["A rule that the judge model must never be changed once it is in use", "Models are retired. You need a way to change it safely."],
    ["A larger sample of live answers, so that sudden jumps are less likely", "The jump was real and in the judge. More samples would show it more clearly."]], "agentevals"],

  ["online", "A new prompt won the offline evaluation. In an A/B test, thumbs-up votes rise, but repeat contacts about the same problem rise as well. What is the best reading?", [
    ["The answers feel better but solve less, so this version should not ship", "Repeat contact is closer to the real goal. A vote measures the feeling in the moment."],
    ["The two results cancel out, so either version is acceptable to ship", "They measure different things. One of them matters much more."],
    ["Ship it, because it won both offline and in the users' own votes", "Merchants have to come back, which costs both sides."],
    ["The A/B test is broken, because the two measures should always agree", "They often do not. That is why you track more than one."]], "agentevals"],
  ["online", "Harbor cannot afford to review every live answer. How should it sample?", [
    ["A random share of everything, plus extra from the risky groups", "The random part gives an honest average. The extra part finds rare, serious problems."],
    ["Only the answers that received a thumbs-down from the merchant", "Most people never vote, and wrong answers that sound right get no complaint."],
    ["The first 100 answers of each day, so that the work is predictable", "Early questions may differ from the rest of the day."],
    ["Only the longest answers, because they have the most room for mistakes", "Length is not risk. A short wrong date does more harm."]], "monitoring"],
  ["online", "A team assigns each message at random to prompt A or prompt B. What is wrong with this test?", [
    ["One chat mixes both versions, so assign each user or chat instead", "Later replies depend on earlier ones. The unit has to be something that stays independent."],
    ["Nothing, because random assignment is always the fairest method", "Randomness is right. The unit is wrong."],
    ["It needs a third version to act as a neutral control group", "Version A is already the control."],
    ["Messages are too short to be compared with each other in a test", "Length is not the problem."]], "agentevals"],
  ["online", "One metric, “chat ended without a human”, is used for both refund questions and fraud reports. Why is that a problem?", [
    ["For fraud, a quick hand-over to a person is the result you want", "Success depends on the task. One number would reward the agent for keeping fraud cases."],
    ["It is easier to measure for refund questions than for fraud reports", "It can be measured equally well for both."],
    ["Fraud reports are too rare to influence the overall number much", "That makes it worse, because the harm would be hidden."],
    ["Merchants may close the chat before the agent has finished replying", "A fair point about the metric, but it applies to both kinds."]], "evals"],
]);
