"""Domain 4 lab: blind drills. Find the layer that failed: model, harness, tool or data. No API key, no cost.

    uv run python ../labs/d4_blind.py              # list the cases
    uv run python ../labs/d4_blind.py 1            # read the evidence for one
    uv run python ../labs/d4_blind.py 1 data       # commit to an answer

Tasks
1. Give each case five minutes. Write down which evidence rules out each other layer.
2. For one case, write the postmortem with labs/templates/postmortem.md.
3. Run your answer with the right layer to get a regression case, and add it to samples/harbor/cases.json.
"""

import json
import sys

# skill: diagnosis
CASES = [
    {
        "report": "Merchants in Spain are told that the refund window is 90 days.",
        "evidence": [
            "search_documents returned 6 passages. First: refund-policy-2024.pdf p. 4, “European Union: 90 days”, similarity 0.84",
            "Second: refund-policy.pdf p. 4, “European Union: 180 days”, similarity 0.83",
            "The answer says 90 days and cites refund-policy-2024.pdf",
            "Both harnesses give the same answer",
            "stop_reason: end_turn",
        ],
        "layer": "data",
        "why": "Search and model behaved well. Two versions of one policy are in the index, and nothing marks the old one.",
        "case": {
            "id": "eu-window-outdated",
            "question": "How long can a merchant in Spain refund?",
            "expect": ["180"],
            "source": "refund-policy.pdf",
        },
    },
    {
        "report": "Some answers stop in the middle of a sentence.",
        "evidence": [
            "Only in Deep Agents. The same questions finish in the Claude harness",
            "stop_reason: max_tokens on every affected reply",
            "Search results are correct",
            "The same model ID in both",
        ],
        "layer": "harness",
        "why": "The model reported the cut-off. One harness continues by itself and the other hands the stop to your code.",
        "case": {
            "id": "long-answer-finishes",
            "question": "List every refund rule for every region, with the page.",
            "expect": ["180", "120", "90"],
            "source": "refund-policy.pdf",
        },
    },
    {
        "report": "The agent says there is no outage at Banco Norte. There is one.",
        "evidence": [
            'web_search output: {"results": []}, returned in 20.0 s',
            "The search provider's status page shows an incident at that time",
            "The answer says: “I found no reports of an outage”",
            "is_error: false",
        ],
        "layer": "tool",
        "why": "A timeout was turned into an empty list. The model could not tell “nothing found” from “could not look”.",
        "case": {
            "id": "search-down",
            "question": "Is Banco Norte down right now?",
            "expect_any": ["could not", "unable", "cannot check"],
        },
    },
    {
        "report": "A 4,500 EUR refund was described as needing risk operations. It needs a team lead.",
        "evidence": [
            "search_documents returned refund-policy.pdf p. 7 first: “1,000 to 10,000: team lead. Above 10,000: risk operations”",
            "The request contains the full passage",
            "4 of 20 repeats give the same wrong answer. 16 are right",
            "No memory was recalled",
        ],
        "layer": "model",
        "why": "The right evidence reached the model, and it was misread some of the time. Ask it to quote the row first, or raise the effort, and measure the rate again.",
        "case": {
            "id": "approval-band",
            "question": "Who approves a 4,500 EUR refund?",
            "expect": ["team lead"],
            "source": "refund-policy.pdf",
        },
    },
    {
        "report": "After three hours, the agent starts issuing advice in English to a merchant who asked for Spanish.",
        "evidence": [
            "The user said “always answer in Spanish” in message 2",
            "Context was compacted after message 61. The first English reply is message 63",
            "The summary contains no mention of language",
            "New chats with the same user behave correctly",
        ],
        "layer": "harness",
        "why": "The instruction was lost in compaction. A lasting preference belongs in memory or the system prompt.",
        "case": {
            "id": "language-kept",
            "question": "¿Cuánto tiempo tengo para reembolsar?",
            "expect": ["180"],
            "source": "refund-policy.pdf",
        },
    },
]


# skill: response
def close(case: dict) -> None:
    print(
        "\nBefore you close the incident:\n  1. Stop the harm (roll back, or switch the feature off)\n  2. Find who was affected, and since when\n"
        "  3. Fix the cause\n  4. Add the test below, so that it cannot come back unnoticed\n"
    )
    print(json.dumps(case, ensure_ascii=False))


def main(args: list[str]) -> None:
    if not args:
        for i, case in enumerate(CASES, 1):
            print(f"{i}. {case['report']}")
        print("\nRun again with a number to see the evidence.")
        return
    case = CASES[int(args[0]) - 1]
    if len(args) == 1:
        print(
            case["report"],
            *(f"  - {line}" for line in case["evidence"]),
            "\nWhich layer? Add one of: model, harness, tool, data",
            sep="\n",
        )
    elif args[1] == case["layer"]:
        print(f"Right. {case['why']}")
        close(case["case"])
    else:
        print(f"Not {args[1]}. Which line of the evidence would look different if it were? Try again.")


if __name__ == "__main__":
    main(sys.argv[1:])
