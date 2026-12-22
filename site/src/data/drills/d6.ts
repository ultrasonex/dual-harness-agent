import { questions } from "../questions.ts";

export default questions("d6", [
  ["cost", "The bill tripled overnight with the same traffic. The only change was a line showing the current time at the top of the system prompt. Why?", [
    ["The prefix now differs on every request, so the cached part is never matched again", "Caching needs an identical start. Put changing text at the end, after the cached part."],
    ["The extra line makes the model think for longer about dates and times", "It adds a few tokens. That cannot triple a bill."],
    ["System prompt tokens are charged at a higher rate than message tokens", "They cost the same input price."],
    ["The cache lifetime was reduced from one hour to five minutes by the change", "Nothing about lifetime was changed."]], "caching"],
  ["cost", "Which order of work usually lowers cost most safely?", [
    ["First caching and trimming input, then effort or model choice", "The first group does not touch quality. The second trades it, so measure as you go."],
    ["First a cheaper model everywhere, then fix the quality problems one by one", "You take the biggest quality risk before the free savings."],
    ["First a lower max_tokens, so that every answer has to be shorter", "This cuts answers off. It does not make them concise."],
    ["First fewer tools, then a shorter system prompt, then fewer documents", "Trimming helps, but this skips caching, which is usually the largest lever."]], "cost"],
  ["cost", "Model A costs 0.02 USD per call and solves 60% of cases. Model B costs 0.03 USD and solves 95%. Failed cases cost 2 USD of human time. Which is cheaper?", [
    ["B, at about 0.13 USD per case once human time is included", "0.03 + 5% of 2 USD is 0.13. A costs 0.02 + 40% of 2 USD, which is 0.82."],
    ["A, because each call costs a third less", "That ignores the 40% of cases that a person has to finish."],
    ["They are equal once volume discounts are included", "Nothing in the numbers suggests that. The difference is more than six times."],
    ["It cannot be known without the number of tokens in each call", "The price per call is given, so the tokens are already included."]], "cost"],
  ["cost", "An agent's tasks run for 40 turns, and cost grows much faster than the number of turns. Why?", [
    ["Every turn resends the whole history, so input adds up again and again", "Total input grows roughly with the square of the turns. Caching and compaction soften it."],
    ["The model charges a higher price for each turn after the first ten", "There is no such pricing."],
    ["Later turns always produce longer answers than earlier turns do", "Not in general, and the growth comes from input."],
    ["Tool calls are billed separately at a price that rises with use", "Your own tools have no API price. Their results are input tokens."]], "cost"],

  ["latency", "Users say the agent feels slow. The first word appears after 9 seconds and the full answer after 11. What should be worked on?", [
    ["The 9 seconds before the first word, where most of the time goes", "That is where the time is: thinking, tools and prompt processing. Show progress there too."],
    ["The length of the answer, because shorter answers finish sooner", "Writing takes 2 of the 11 seconds."],
    ["The network between the browser and the server", "It takes milliseconds of the 9 seconds."],
    ["The font and layout, so that text appears to load faster", "Nothing is on the screen to lay out."]], "latency"],
  ["latency", "To answer one question, the agent looks up a merchant, a policy and an exchange rate, one after another. Each takes 2 seconds. What is the best change?", [
    ["Run the three independent lookups at the same time", "Independent calls take as long as the slowest: about 2 seconds, not 6."],
    ["Move all three lookups to a faster and cheaper model", "The time goes into the lookups, not the model."],
    ["Combine the three into a subagent that reports back at the end", "The subagent would still do them in turn, with extra calls on top."],
    ["Leave out the exchange rate lookup, unless the user complains", "It is faster, and sometimes wrong."]], "latency"],
  ["latency", "A chat has a 50,000-token shared prefix. The first user each morning waits much longer than the rest. What helps?", [
    ["Warm the cache with one small request before people start work", "The first request writes the cache. Let a scheduled call be the one that waits."],
    ["Send the prefix as a file attachment instead of as text", "It still has to be processed."],
    ["Shorten the answer that the first user gets each morning", "The wait comes before the answer starts."],
    ["Add three more cache breakpoints at the start of the prefix", "The cache is cold. More breakpoints do not fill it."]], "caching"],
  ["latency", "A simple classification step runs inside a chat and takes 6 seconds, mostly thinking. Accuracy is 99%. What should be tried first?", [
    ["A lower effort level for that step, checked against the test set", "Simple steps rarely need deep thought. Measure to be sure that accuracy holds."],
    ["Streaming the classification result to the browser as it is written", "Users do not read this step, and the total time stays the same."],
    ["Splitting the classification into two smaller steps that run in turn", "Two calls take longer than one."],
    ["A higher effort level, so that the model decides with more confidence", "This adds time to a step that is already accurate."]], "effort"],
]);
