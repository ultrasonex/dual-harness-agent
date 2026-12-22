import { questions } from "./questions.ts";
const P = "https://platform.claude.com/docs/en/", C = "https://code.claude.com/docs/en/";
const topic = (id: string, name: string, review: [string, string], rows: Parameters<typeof questions>[1]) => ({ topic: name, review, questions: questions(`f-${id}`, rows) });

export const FOUNDATIONS = [
  topic("api", "The Messages API", ["Stop reasons", P + "build-with-claude/handling-stop-reasons"], [
    ["resilience", "You call the Messages API twice. In the second call, Claude does not remember the first. Why?", [
      ["The API keeps no state, so each call must include the history", "Your app stores the conversation and sends it again each time."],
      ["The second call used a different API key from the one in the first call", "Even with the same key, nothing is remembered."],
      ["Memory has to be switched on for each organisation in the Console", "There is no such switch for the Messages API."],
      ["The first answer was too short to be stored for the next call", "Length has nothing to do with it."]], "stops"],
    ["resilience", "What does stop_reason “tool_use” ask your code to do?", [
      ["Run the tool, and send the result back in the next request", "The model only asks. Your code does the work and continues the conversation."],
      ["Nothing, because Claude has already run the tool on its own servers", "That is true only for server tools. Your own tools run in your code."],
      ["Show the tool call to the user as the final answer to the question", "It is a step on the way and not an answer."],
      ["Send the same request again, because the first one was not finished", "This would only repeat the question."]], "stops"]]),
  topic("prompt", "Prompts", ["Reduce hallucinations", P + "test-and-evaluate/strengthen-guardrails/reduce-hallucinations"], [
    ["guardrails", "An extraction prompt invents a value when a field is missing. What is the simplest first fix?", [
      ["Say explicitly that a missing value should be returned as null", "Give the model an honest way out. Without one, it fills the gap."],
      ["Ask the model to try harder to find each value in the document", "It cannot find what is not there, and will invent more."],
      ["Send the document twice, so that nothing in it is overlooked", "The field is still missing."],
      ["Lower the maximum length, so there is no room for invention", "This cuts text off. It does not make it true."]], "hallucination"],
    ["guardrails", "Where do lasting rules for an assistant belong?", [
      ["In the system prompt, separate from what users write", "It is the operator's place for role, rules and tone."],
      ["In the first user message, so that they come before everything else", "They would have a user's authority, and might be summarised away."],
      ["In the description of every tool, so they are repeated often", "Descriptions explain tools. Copies drift apart."],
      ["In the assistant's first answer, as a promise to the user", "That is not an instruction."]], "injection"]]),
  topic("tools", "Tools and MCP", ["MCP connector", P + "agents-and-tools/mcp-connector"], [
    ["change", "Claude calls the wrong one of two similar tools. What do you improve first?", [
      ["The descriptions: when to use each one, and when not to", "The description is what the model chooses by."],
      ["The names, by adding a number that shows which is more important", "A number does not say what the tool is for."],
      ["The speed of the right tool, so that the model learns to prefer it", "The model does not learn from speed."],
      ["The effort setting, so the model thinks longer about each choice", "Thinking longer about unclear text is still guessing."]], "toolsearch"],
    ["change", "What does the Model Context Protocol give you?", [
      ["One standard way to connect tools and data to many AI apps", "Write a server once, and any client that speaks MCP can use it."],
      ["A way to make the model's context window larger than its limit", "Despite the name, it does not change the size."],
      ["A format for storing conversations between two different models", "It connects models to tools and data."],
      ["A guarantee that every tool offered through it is safe to use", "You still have to decide whom to trust."]], "mcp"]]),
  topic("agents", "Agents and workflows", ["Building effective agents", "https://www.anthropic.com/engineering/building-effective-agents"], [
    ["selection", "What is the main difference between a workflow and an agent?", [
      ["In a workflow, code decides the steps. In an agent, the model does", "That is why workflows are predictable, and agents are flexible."],
      ["A workflow uses one model, and an agent always uses several of them", "Either can use one or many."],
      ["A workflow has no access to tools, and an agent has at least one", "Workflows can call tools as well."],
      ["A workflow is for tests, and an agent is for use in production", "Both are used in production."]], "agents"],
    ["selection", "Why does an agent loop need a limit on turns and on cost?", [
      ["The model decides when to stop, and sometimes it does not", "A limit turns an endless loop into an error you can handle."],
      ["The API refuses conversations that have more than ten turns", "There is no such rule."],
      ["Claude gives better answers when it knows that time is short", "The limit protects you. It is not a prompt."],
      ["Each turn needs a new API key, and the number of keys is limited", "One key serves any number of turns."]], "agents"]]),
  topic("sdk", "Agent SDK and Claude Code", ["Agent SDK overview", C + "agent-sdk/overview"], [
    ["guardrails", "In the Agent SDK, you list one tool in allowed_tools. Which tools exist for the agent?", [
      ["All the default ones: the list only says which run without asking", "To remove built-in tools, set tools or disallowed_tools."],
      ["Only the one in the list, because everything else has been removed", "This is a common and risky mistake."],
      ["None, until each tool has been approved by the user at the start", "The listed one runs without approval."],
      ["Only tools that read, since tools that write have to be listed twice", "There is no such rule."]], "permissions"],
    ["orgconfig", "What is a CLAUDE.md file for?", [
      ["Project knowledge and conventions that Claude reads at the start", "It guides. To enforce a rule, use settings or hooks."],
      ["A list of permissions that Claude Code enforces for the project", "Permissions are in settings files."],
      ["A record of every change that Claude has made to the project", "Git does that."],
      ["A licence file that is needed before Claude can edit the project", "It is optional."]], "settings"]]),
  topic("managed", "Managed Agents and platforms", ["Managed Agents overview", P + "managed-agents/overview"], [
    ["selection", "What does Managed Agents take off your hands?", [
      ["Running the agent loop and the sandbox where its tools work", "You define the agent, its tools and its limits."],
      ["Deciding what the agent should do and which tools it may use", "That remains your job."],
      ["Testing whether the agent's answers are correct for your users", "Nobody else can know what is right for them."],
      ["Paying for the tokens that the agent uses while it is working", "Tokens are billed as usual."]], "managed"],
    ["selection", "Your company uses Claude through a cloud provider. What should you check before you design around a feature?", [
      ["Whether that platform offers the feature, since they differ", "Features, model IDs, limits and sign-in can differ from the first-party API."],
      ["Whether Claude gives different answers there to simple questions", "The models are the same. The features around them can differ."],
      ["Whether the cloud provider allows prompts in other languages", "Languages do not depend on the platform."],
      ["Nothing, because all platforms offer exactly the same features", "They do not, and new features often arrive at different times."]], "retention"]]),
  topic("quality", "Evaluation and cost", ["Define success and build evaluations", P + "test-and-evaluate/develop-tests"], [
    ["evals", "You want to improve a prompt. What do you need first?", [
      ["A set of test cases, and a clear idea of what a good answer is", "Without them, you cannot tell better from different."],
      ["A longer prompt that covers every situation you can think of", "You would not know whether it helped."],
      ["A more capable model, so that the prompt matters less", "You still could not measure the change."],
      ["Feedback from one user who knows the product very well", "Useful, but one opinion is not a test."]], "evals"],
    ["cost", "Which change makes prompt caching stop working?", [
      ["Changing text near the beginning of the prompt on each request", "The cached part must be identical from the start."],
      ["Adding a new message to the end of a long conversation", "This is the ideal case. Everything before it still matches."],
      ["Sending two requests with the same beginning one after another", "This is how you benefit from caching."],
      ["Asking a different question after a long, unchanged document", "The document stays cached."]], "caching"]]),
  topic("safety", "Security and safety", ["Mitigate prompt injections", P + "test-and-evaluate/strengthen-guardrails/mitigate-jailbreaks"], [
    ["threats", "What is indirect prompt injection?", [
      ["Instructions hidden in content that the agent reads", "A web page, an email or a file speaks to the model, although the user did not."],
      ["A user who asks the model directly to ignore its rules", "That is the direct form."],
      ["A program that sends too many requests in a short time", "That is overload and not injection."],
      ["A database query that contains harmful SQL commands", "That is SQL injection. The idea is related, the defence is not the same."]], "injection"],
    ["identity", "Where should an app keep its API key?", [
      ["On the server, in an environment variable or a secret store", "It never reaches the browser or the repository."],
      ["In the browser's code, in a variable with an unclear name", "Anyone can read what the browser receives."],
      ["In the repository, provided that the repository is private", "Copies and history spread, and access changes."],
      ["In the system prompt, so the model can use it when needed", "The model could repeat it to anyone."]], "wif"]]),
];
