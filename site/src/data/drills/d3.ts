import { questions } from "../questions.ts";

export default questions("d3", [
  ["telemetry", "Harbor wants to find out why some replies take 40 seconds. What should each trace contain?", [
    ["A span for the reply, with child spans for each call inside it", "The tree shows which part took the time, including work inside subagents."],
    ["The full text of the prompt and the answer, with one total duration in seconds", "That says what happened but not where the time went, and it stores customer text."],
    ["A log line at the start and at the end", "You learn that it took 40 seconds, which you already knew."],
    ["A counter of slow replies per hour", "A counter shows how often it happens. It cannot explain one case."]], "observability"],
  ["telemetry", "A new engineer switches on full prompt logging to debug a problem. What is the main concern?", [
    ["Customer data now sits in a system with other access rules", "Content capture is off by default for this reason. Turn it on narrowly, with redaction and an expiry."],
    ["Logging slows the model down", "The export runs separately. It does not change the model's speed."],
    ["Traces have a size limit", "True but minor. Exposing customer data is the serious issue."],
    ["Prompts cannot be exported through OpenTelemetry", "They can. It is a setting, which is why this needs care."]], "monitoring"],
  ["telemetry", "The agent calls Harbor's refund service. A refund fails, and nobody can match the agent's trace to the service's logs. What was missing?", [
    ["Passing the trace context along with the request", "A shared ID joins the two systems, and one search shows the whole path."],
    ["More detailed logging of the refund in both of the systems", "More lines, still with nothing to join them."],
    ["Synchronised clocks", "Useful, but many refunds happen in the same second."],
    ["A single database for all logs", "They would sit side by side and still not be linked."]], "otel"],
  ["telemetry", "After a deployment, all traces stop. The agent still works, and no error is shown. What is the best explanation, and the lesson?", [
    ["The exporter failed silently, so alert on missing data", "Telemetry is best effort by design. The absence of data has to be a signal of its own."],
    ["The agent has stopped using tools", "Replies would still produce a span each."],
    ["Traces are sampled, so none were chosen", "Sampling lowers the number. It does not take it to zero for hours."],
    ["The exporter failed, so the agent should be made to stop when telemetry does", "Then a monitoring fault becomes an outage for merchants."]], "observability"],

  ["alerting", "Which of these is the best service level indicator for Harbor's support agent?", [
    ["The share of questions answered correctly within 20 seconds", "It describes what users need, and it can be measured and given a target."],
    ["The average CPU use of the servers", "It may explain a problem, but users never feel CPU."],
    ["The number of API calls per minute", "That is volume. High can be good or bad."],
    ["The total number of tokens used each day, compared with the week before", "Useful for cost, but it says nothing about whether users were helped."]], "monitoring"],
  ["alerting", "The on-call engineer gets 60 alerts a night, and nearly all fix themselves. What should change?", [
    ["Page only when users are affected and a person must act", "A page should mean that a person must act now. Otherwise real alerts are ignored."],
    ["Add a second engineer to each shift, so that the alerts are shared between them", "Two people then learn to ignore them."],
    ["Raise every threshold by 50%", "This is arbitrary. It hides some real problems and keeps some noise."],
    ["Turn alerts off at night", "Real incidents would then wait until the morning."]], "monitoring"],
  ["alerting", "Latency, errors and cost are all normal, but merchants complain that answers have become worse. Which signal was missing?", [
    ["A quality score on a sample of live answers", "A wrong answer is fast, cheap and returns 200. Only a check of the content sees it."],
    ["A tighter latency alert, set for each type of question", "Latency was fine. A stricter number does not measure correctness."],
    ["Logs of all HTTP status codes", "They would all say 200."],
    ["An alert on the number of messages", "It may move later, once merchants give up. That is too late."]], "agentevals"],
  ["alerting", "Nothing was deployed, yet the share of questions sent to web search doubles in three weeks. What is the most useful reading?", [
    ["The questions have drifted away from the documents", "Behaviour can change because the inputs changed. This is a signal to update content or tests."],
    ["The model is broken and should be rolled back", "Nothing was deployed, so there is nothing to roll back."],
    ["Web search has become faster, so the model now prefers to use it", "The model does not choose tools by their speed."],
    ["It is random variation", "A steady doubling over three weeks deserves a look before it is called noise."]], "monitoring"],

  ["cohorts", "Harbor has 500 failed traces from this week. What should the team do first?", [
    ["Group them by failure type and start with the largest", "A few causes usually explain most failures. Grouping shows where one fix helps most."],
    ["Read all 500 in order", "This takes days, and patterns are hard to see one at a time."],
    ["Fix the most recent one", "It may be a one-off, while a common cause carries on."],
    ["Ask the model to improve the system prompt, based on all 500 failures at once", "Without knowing the causes, you cannot tell whether a prompt is even the problem."]], "agentevals"],
  ["cohorts", "To save storage, Harbor keeps a random 1% of traces. Rare but serious failures are now almost never in the sample. What is better?", [
    ["Keep all errors and expensive runs, plus a small random share", "Tail sampling keeps what you need to investigate. The random share still shows what normal looks like."],
    ["Keep 5% instead of 1%", "19 out of 20 rare failures are still lost."],
    ["Keep only the failures", "With no normal runs to compare, you cannot see what is different about them."],
    ["Keep the first 1,000 traces of each day, whatever they contain, and drop the rest", "This samples the early morning, not the day."]], "otel"],
  ["cohorts", "Overall accuracy is steady at 91%. One team says that the agent is getting worse. How can both be true?", [
    ["One group got worse while a larger one improved", "An average can hide a failing group. Always look at the parts."],
    ["The team is mistaken, because the overall figure has not moved from 91%", "The average is a summary. It cannot rule out a problem inside one group."],
    ["The test set is too small", "Possibly, but splitting by group is the check that answers the question."],
    ["The grader is broken", "Nothing here suggests that, and the split would help to show it."]], "evals"],
  ["cohorts", "You use a model to label thousands of traces with a failure category. What makes the labels trustworthy?", [
    ["Compare a sample with human labels, and read the “other” group", "Agreement tells you how far to trust it. “Other” is where new kinds of failure appear."],
    ["Use the most capable model", "Better, perhaps, but you would still not know how good it is."],
    ["Run it twice and keep the labels that match", "This shows that it is consistent. It can be consistently wrong."],
    ["Force every trace into one of the known categories", "New failures would be hidden under old names."]], "agentevals"],
]);
