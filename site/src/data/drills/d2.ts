import { questions } from "../questions.ts";

export default questions("d2", [
  ["resilience", "Harbor's dashboard shows no errors, but some merchants get empty replies. The code retries on HTTP 429 and 5xx. What is it most likely missing?", [
    ["Refusals, which return HTTP 200", "Error handling by status code never sees them. Check stop_reason and count them separately."],
    ["Rate limits, which are sometimes applied silently", "A rate limit is a 429, which the code already handles."],
    ["Network timeouts, which the SDK hides", "A timeout raises an exception, so it would show up as an error."],
    ["Expired API keys", "Those return 401 for every request, not for some."]], "refusals"],
  ["resilience", "An API returns 529 overloaded. Two hundred workers all wait one second and try again, and it fails again. What should change?", [
    ["Use exponential backoff with jitter and an attempt limit", "Jitter spreads the retries out, so the clients stop arriving together."],
    ["Retry immediately, so that each worker gets in before the others do", "Every client does the same, which adds load to an overloaded service."],
    ["Wait exactly five seconds instead of one", "They still all return at the same moment."],
    ["Retry for ever, because overload is temporary", "Work piles up behind the retries, and users wait with no answer."]], "errors"],
  ["resilience", "During a long outage, every request to Harbor's ticket service waits 30 seconds before failing, and the agent becomes unusable. Which pattern fits?", [
    ["A circuit breaker that fails fast and tells the model why", "It stops waiting on something known to be down, and the agent can still answer from documents."],
    ["A longer timeout, so that slow calls can finish", "The service is down. Waiting longer only makes each reply slower."],
    ["More retries for each call, so that a brief recovery is not missed", "This multiplies the wait and the load on a service that is trying to recover."],
    ["Remove the ticket tool from the agent for good", "That gives up the feature because of one outage."]], "errors"],
  ["resilience", "Harbor adds a second cloud platform as a fallback. In the first real failover, half the features break. What was skipped?", [
    ["Checking feature support there, and rehearsing the switch", "Platforms differ in features, model IDs and limits. A fallback that was never exercised is only a hope."],
    ["Using the same API key on both platforms", "Each platform has its own authentication. The same key would not work."],
    ["Raising max_tokens on the fallback", "The output limit has nothing to do with missing features."],
    ["Sending half of all traffic to each of the two platforms permanently", "That would have revealed the gap, but it doubles operations. A regular rehearsal is enough."]], "refusals"],

  ["throughput", "Harbor is getting 429s at 2 million input tokens per minute. Most of each prompt is the same policy text. What raises the ceiling most cheaply?", [
    ["Cache the policy text, because cache reads are not counted", "At an 80% hit rate, the same limit carries about five times as much input, and costs less."],
    ["Lower max_tokens, so that each request reserves less of the limit for its answer", "The output limit counts tokens actually generated. Nothing is reserved."],
    ["Spread the traffic over more API keys in the same organisation", "Limits belong to the organisation, not to the key."],
    ["Retry each 429 at once, up to ten times", "This sends more traffic into a limit that is already full."]], "limits"],
  ["throughput", "One large merchant's bulk import uses up Harbor's rate limit, and everyone else waits. What is the best fix?", [
    ["A fair queue with a quota for each tenant", "One tenant can fill only its own share. Interactive work no longer competes with imports."],
    ["One first-in, first-out queue that treats every request equally", "The import fills the queue, and everyone else waits behind it."],
    ["Ask Anthropic for a higher limit", "The next import can fill that as well. Fairness is a scheduling problem."],
    ["Block large merchants from importing in the daytime", "A blunt rule that hurts good customers, and any other tenant can still do the same."]], "limits"],
  ["throughput", "Every night, Harbor grades 40,000 past answers. Results are needed by morning. What should it use?", [
    ["The Batches API, matching results by custom_id", "Half the price, separate limits, and most batches finish within an hour. Results can arrive in any order."],
    ["The normal API with 500 parallel workers, to be sure of finishing", "Twice the price, and it competes with daytime limits for no benefit."],
    ["The Batches API, matching results by position", "Order is not guaranteed, so grades would land on the wrong answers."],
    ["Streaming requests, to finish sooner", "Streaming helps a person who is waiting. Nobody is."]], "batch"],
  ["throughput", "Each agent reply needs 1 GB of memory and 4 API calls. The servers have 64 GB, and the API limit allows 1,000 calls a minute. Replies last one minute. What limits you?", [
    ["Memory, at about 60 simultaneous replies", "The API would allow 250 replies a minute. The servers run out first, so more quota would change nothing."],
    ["The API limit, at 250 replies a minute", "That is the higher of the two ceilings, so you never reach it."],
    ["Both equally", "60 and 250 are far apart. Find the lower one before buying anything."],
    ["Neither, because replies can wait in memory", "A waiting reply still occupies its memory."]], "hosting"],

  ["change", "Harbor's team wants to rename a parameter on an MCP tool that three other teams use. What is the safest path?", [
    ["Run both versions, move clients over, then remove the old one", "Nobody breaks, and usage data tells you when it is safe to finish."],
    ["Rename it and announce the change in chat", "Every client that missed the message fails at once."],
    ["Rename it now, because the model reads the new schema on each request and adapts", "Prompts, tests and saved sessions may use the old name, and other code calls the tool too."],
    ["Never change published tools", "Safe today, but the design can then never improve."]], "mcp"],
  ["change", "A new system prompt passes every offline test. How should Harbor release it?", [
    ["To a small share of traffic, with a one-step way back", "Offline tests miss things. A small release limits the harm, and a fast rollback ends it."],
    ["To everyone, because the tests passed", "If the tests have a gap, all merchants find it together."],
    ["To staff only, for a month", "Staff do not ask what merchants ask, so a month teaches little."],
    ["To everyone, with the old prompt saved in a document in case it is needed", "A copy is not a rollback until something can switch to it quickly."]], "agentevals"],
  ["change", "Before moving to a new model version, what should happen first?", [
    ["Read the migration guide, then evaluate both versions", "Request rules and default behaviour change between versions. Measure on your own cases."],
    ["Change the model ID in production and watch the error rate closely", "Many changes are in quality or cost, and raise no error at all."],
    ["Rewrite all the prompts for the new model", "You cannot know what needs changing until you have compared."],
    ["Wait until the old model is retired", "Then you migrate against a deadline, with no way back."]], "migration"],
  ["change", "Harbor exposes ticket lookup as a remote MCP server for several agents. How should agents prove who they are acting for?", [
    ["With a short-lived token for each user, checked on every call", "The server can apply that user's permissions and record who did what."],
    ["With a user_id parameter that the model fills in from the conversation it is having", "The model, or whoever is steering it, could then name any user."],
    ["With one shared key for all agents", "The server cannot tell users apart, so it cannot limit or audit them."],
    ["With no authentication, because the URL is not published", "A secret address is not access control. URLs leak through logs."]], "mcp"],

  ["retrieval", "Merchants ask about error “HB-20418”. Semantic search returns general pages about errors and never the right one. What helps?", [
    ["Add keyword search and merge the two result lists", "Embeddings capture meaning, and an identifier has almost none. Exact matching finds it."],
    ["Return 50 results instead of 6", "The page may still be missing, and the noise grows."],
    ["Use a larger embedding model", "It may improve meaning, but codes remain hard for any embedding."],
    ["Ask the model to rewrite the question in fuller language first", "The code is already precise. Rewriting may even remove it."]], "retrieval"],
  ["retrieval", "The right passage is usually ranked between 10th and 20th, and the agent only sees the top five. What is the most direct fix?", [
    ["Fetch the top 30, rerank them and keep five", "The passage is found and only badly placed. Reordering a wider set is exactly what a reranker does."],
    ["Cut the documents into smaller chunks, so that each one is more specific", "This changes everything, although the current chunks are already being found."],
    ["Send all 30 to the model", "It works sometimes, but costs more on every request and buries the answer."],
    ["Lower the similarity threshold", "The ranking cuts the passage off, not the threshold."]], "retrieval"],
  ["retrieval", "A cited answer says “90 days”. The cited page really says 90 days, but the policy changed to 180 in October. Which stage failed?", [
    ["The data: an outdated version is still in the index", "Search and model both did their jobs. Remove or mark old versions when documents are updated."],
    ["The model: it should have known about the new rule from October", "It was asked to answer from the documents, and it did."],
    ["The ranking: the page should have been lower", "Ranking measures relevance. This page is very relevant, and out of date."],
    ["The citation: it points to the wrong place", "It points exactly where the text came from. That is how you found the cause."]], "retrieval"],
  ["retrieval", "A bank wants answers that quote its policy with links that are guaranteed to point at real text. It also wants the reply in strict JSON. What is the catch?", [
    ["Citations cannot be combined with structured outputs", "Citations guarantees valid pointers but needs its own response format."],
    ["Citations works only with PDFs", "It also supports plain text and custom content."],
    ["Quoted text doubles the output cost", "The cited text is not counted as output tokens."],
    ["There is none: ask for the quotes and their links inside the JSON prompt", "Then nothing guarantees that the quotes exist in the source."]], "citations"],
]);
