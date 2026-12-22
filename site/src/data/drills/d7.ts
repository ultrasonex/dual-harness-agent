import { questions } from "../questions.ts";

export default questions("d7", [
  ["guardrails", "A filter blocks 99% of harmful requests. It also blocks 6% of ordinary refund questions. How should Harbor judge it?", [
    ["By the cost of both kinds of mistake, with a threshold for each risk", "Blocking honest merchants is also harm. Set strictness by what each error costs."],
    ["As a success, because 99% of the harmful requests are stopped", "At Harbor's volume, 6% is hundreds of real customers turned away."],
    ["As a failure, because a filter must never block a legitimate question", "No useful filter has zero false positives. The question is how many are worth it."],
    ["By asking the model whether it thinks each block was justified", "That is one more unmeasured judgement on top of the first."]], "injection"],
  ["guardrails", "Where should Harbor check that a refund does not exceed the original payment?", [
    ["In the refund tool's own code, before it calls the payment service", "It is exact arithmetic, so code can enforce it every time."],
    ["In the system prompt, with the rule stated clearly and an example", "Good to mention, but arithmetic rules should not depend on persuasion."],
    ["In a judge model that reads the finished answer to the merchant", "By then the refund has been made."],
    ["In the monthly reconciliation report that finance already runs", "That finds the loss weeks later."]], "injection"],
  ["guardrails", "The input screening service goes down. What should the agent do for questions about refund policy, and for issuing refunds?", [
    ["Keep answering policy questions, and pause refunds until it is back", "Decide by risk. Reading a public policy can fail open, but moving money should fail closed."],
    ["Keep doing both, because screening is only one of several layers", "The highest-risk action loses a control at the moment nobody is watching."],
    ["Stop doing both, because a safety control must always fail closed", "It turns a small fault into a full outage for harmless questions."],
    ["Ask the model to do the screening itself until the service returns", "The model being protected would then be its own guard."]], "injection"],
  ["guardrails", "A streaming agent checks the finished answer for private data. Why does this not protect the user?", [
    ["The text has already been shown by the time the check runs", "Check in small pieces before release, or hold back high-risk answers until they are checked."],
    ["Streaming answers cannot be read by a separate checking service", "They can. The timing is the problem."],
    ["The model will rewrite private data to get around the check", "It is not an opponent here. The order of events is wrong."],
    ["Checks on output are less accurate than checks on the input", "Sometimes, but it would not matter if the text is already out."]], "injection"],

  ["threats", "An agent reads merchants' emails, can look up any account and can send email. Which change reduces the risk of data theft the most?", [
    ["Limit lookups in code to the account of the merchant who wrote the email", "It removes access to other people's data, so a hijacked agent has nothing to steal."],
    ["Tell the agent to ignore any instructions that it finds inside emails", "It helps, but an attacker needs to succeed only once."],
    ["Scan incoming emails for phrases such as “ignore previous instructions”", "Attackers use other words, other languages or images."],
    ["Use a more capable model that is better at recognising attacks", "It lowers the odds and leaves the open path in place."]], "injection"],
  ["threats", "A developer puts text from an uploaded PDF into the system prompt, “so that the model takes it seriously”. What is wrong?", [
    ["It gives a stranger's text the authority of the operator", "Keep outside text in tool results, labelled with its source. Policy belongs in the system prompt."],
    ["The system prompt has a much smaller size limit than messages do", "Size is not the issue here."],
    ["PDF text has to be sent as an image to be read correctly", "Extracted text is fine to send."],
    ["Nothing, provided that the PDF text is placed at the very end", "The position does not change who is speaking."]], "injection"],
  ["threats", "Harbor's red team tried 200 known attack phrases, and none worked. What should the report say?", [
    ["Known attacks failed. Adaptive attacks have not been tested yet", "Real attackers change their approach based on what they see. A fixed list is a regression test."],
    ["The agent is secure against prompt injection and ready for launch", "No finite list can show that."],
    ["The test was not useful, because the phrases were already public", "It is a useful baseline to repeat after every change."],
    ["The agent should be tested again with the same list each month", "Good as a regression test, but it says nothing about new attacks."]], "owasp"],
  ["threats", "A team wants to install a community MCP server that offers ticket search. What should be checked before it is allowed?", [
    ["Who runs it, what it can reach, and whether its tools can change later", "Its descriptions enter your model's context and its code handles your data. Pin what you reviewed."],
    ["Whether its tool names clash with the names of tools already in use", "A practical detail, not the main risk."],
    ["Whether it has more than a thousand stars and recent activity", "Popularity is weak evidence. Popular packages get compromised too."],
    ["Whether the model can explain in its own words what each tool does", "It would repeat the description, which is the part an attacker controls."]], "owasp"],

  ["identity", "Harbor's CI job calls the Claude API with a key stored as a secret for two years. What is the best replacement?", [
    ["Workload identity federation, which gives each run its own short-lived token", "There is no long-lived secret to leak, and each workload has its own identity."],
    ["The same key, moved from the CI settings into an encrypted file in the repo", "The key still lives for years, and now it also needs a key."],
    ["A new key for every developer, so that use can be traced to a person", "More long-lived secrets, and CI is not a person."],
    ["The same key, changed by hand once a year at a fixed date", "Better than never. It leaves a year for a leak to be used."]], "wif"],
  ["identity", "After moving to federation, usage still shows up under the old API key. What is the likely cause?", [
    ["ANTHROPIC_API_KEY is still set, and it takes priority", "The SDK uses the first credential it finds. Remove the variable, then revoke the key."],
    ["Federated usage is always reported under the oldest key in the workspace", "It is reported under the service account."],
    ["The identity provider's token expired before the exchange happened", "Then the call would fail. It would not use another key by itself."],
    ["The federation rule needs up to a day before it becomes active", "There is no such delay. Something else is supplying the credential."]], "wif"],
  ["identity", "An auditor asks who approved a 12,000 EUR refund that the agent prepared. Which record answers this?", [
    ["An append-only log with the user, action, approver and time", "It is written by code when the action happens, and it cannot be changed quietly."],
    ["The chat transcript, where the agent says that it was approved", "The model's words are not evidence that something happened."],
    ["The trace, which shows that the refund tool was called at that time", "Traces can be sampled or expire, and they may not name a person."],
    ["The system prompt, which says that approval is always required", "It shows the intention and not the event."]], "monitoring"],
  ["identity", "Development and production use the same workspace and key. Which risk does splitting them into two workspaces reduce?", [
    ["A test script can use up production's limits or budget", "Each workspace has its own keys and its own limits, so a mistake stays inside one."],
    ["The model could learn from development prompts and repeat them", "Models do not learn from requests in this way."],
    ["Production prompts would be slower because of development traffic", "Speed is not shared like this. Limits are."],
    ["Developers would see different model versions from those in production", "Workspaces do not change which model an ID refers to."]], "workspaces"],
]);
