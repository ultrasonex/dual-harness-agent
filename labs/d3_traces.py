"""Domain 3 lab: “It feels worse this week.” 500 synthetic traces, one real trace. No API key, no cost.

    uv run python ../labs/d3_traces.py

Tasks
1. Read only the averages first. Would you have found the problem?
2. Name the cohort that explains most failures, then check the answer in `make_traces`.
3. Change the sampling to a plain 5%. How many of the rare failures are left?
4. Write the alert you would want for this week, in one sentence, with a number and a time window.
"""

import random
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1] / "backend"))


# skill: telemetry
def one_real_trace() -> None:
    """The app's own TurnTrace, fed with the events of one reply. Note what is not recorded: any text."""
    from opentelemetry import trace
    from opentelemetry.sdk.trace import TracerProvider
    from opentelemetry.sdk.trace.export import SimpleSpanProcessor
    from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter

    exporter = InMemorySpanExporter()
    provider = TracerProvider()
    provider.add_span_processor(SimpleSpanProcessor(exporter))
    trace.set_tracer_provider(provider)
    from app.tracing import TurnTrace

    turn = TurnTrace("chat-1", "claude")
    for event in [
        {"type": "tool_start", "id": "1", "agent": None, "name": "search_documents"},
        {"type": "tool_end", "id": "1", "error": False},
        {"type": "tool_start", "id": "2", "agent": None, "name": "live-checker"},
        {"type": "tool_start", "id": "3", "agent": "live-checker", "name": "tavily_search"},
        {"type": "tool_end", "id": "3", "error": True},
        {"type": "tool_end", "id": "2", "error": False},
        {"type": "text", "text": "a customer's private question"},
        {"type": "done", "input_tokens": 9_000, "output_tokens": 300},
    ]:
        turn.record(event)
    turn.finish("done", 0.04)
    spans = exporter.get_finished_spans()

    def show(parent, depth):
        for span in sorted(spans, key=lambda s: s.start_time):
            if (span.parent.span_id if span.parent else None) == parent:
                print(f"  {'   ' * depth}{span.name}{'  ERROR' if span.status.status_code.name == 'ERROR' else ''}")
                show(span.context.span_id, depth + 1)

    show(None, 0)
    assert "private" not in "".join(s.to_json() for s in spans), "a trace must not contain what people wrote"


def make_traces() -> list[dict]:
    rng, traces = random.Random(3), []
    for i in range(500):
        t = {
            "day": 1 + i * 7 // 500,
            "harness": rng.choice(["claude", "deep"]),
            "language": rng.choices(["en", "es", "de"], [70, 20, 10])[0],
            "seconds": rng.gauss(9, 2),
            "cost": rng.gauss(0.03, 0.006),
            "problem": "",
        }
        if t["language"] == "es" and t["day"] >= 4 and rng.random() < 0.6:
            t["problem"] = "wrong_page"  # the hidden cause: on day 4 the Spanish guide was replaced by an old version
        elif t["harness"] == "deep" and rng.random() < 0.03:
            t["problem"] = "cut_off"
        elif rng.random() < 0.004:
            t["problem"] = "refusal"
        elif rng.random() < 0.03:
            t["problem"] = "tool_error"
        traces.append(t)
    return traces


# skill: alerting
def slo(traces: list[dict], target: float = 0.95) -> None:
    budget = 1 - target
    print(
        f"  Average time {sum(t['seconds'] for t in traces) / len(traces):.1f} s, average cost ${sum(t['cost'] for t in traces) / len(traces):.3f}. Both look normal."
    )
    for day in range(1, 8):
        today = [t for t in traces if t["day"] == day]
        bad = sum(bool(t["problem"]) for t in today) / len(today)
        burn = bad / budget
        print(
            f"  day {day}: {1 - bad:4.0%} good, budget used {burn:3.1f}x as fast as allowed{'   PAGE SOMEONE' if burn >= 3 else ''}"
        )


# skill: cohorts
def cohorts(traces: list[dict]) -> None:
    print("  Failure types:", dict(Counter(t["problem"] for t in traces if t["problem"]).most_common()))
    worst = []
    for field in ("harness", "language", "day"):
        groups = defaultdict(list)
        for t in traces:
            groups[t[field]].append(bool(t["problem"]))
        worst += [(sum(g) / len(g), f"{field}={value}", len(g)) for value, g in groups.items()]
    for rate, name, size in sorted(worst, reverse=True)[:4]:
        print(f"  {name:14} fails {rate:4.0%} of {size}")
    kept = [t for i, t in enumerate(traces) if t["problem"] or i % 20 == 0]
    plain = [t for i, t in enumerate(traces) if i % 20 == 0]
    rare = lambda ts: sum(t["problem"] == "refusal" for t in ts)  # noqa: E731
    print(
        f"  Refusals in all traces: {rare(traces)}. Kept by a plain 5% sample: {rare(plain)}. Kept by tail sampling: {rare(kept)}, storing {len(kept)} of 500."
    )


if __name__ == "__main__":
    print("Telemetry: one reply as a tree")
    one_real_trace()
    data = make_traces()
    print("Alerting: a 95% target, day by day")
    slo(data)
    print("Cohorts: where do the failures live?")
    cohorts(data)
