import os

from opentelemetry import trace
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from opentelemetry.trace import Span, Status, StatusCode, set_span_in_context

from .config import settings

tracer = trace.get_tracer("dual-harness-agent")


def setup() -> None:
    if os.environ.get("OTEL_EXPORTER_OTLP_ENDPOINT"):
        from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter

        provider = TracerProvider(resource=Resource.create({"service.name": "dual-harness-agent"}))
        provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter()))
        trace.set_tracer_provider(provider)


# region: trace
class TurnTrace:
    """One span per reply, one child span per tool call, built from the shared events so both
    harnesses look the same. Prompts, answers and tool contents are never recorded."""

    def __init__(self, conversation_id: str, harness: str):
        self.root = tracer.start_span("invoke_agent", attributes={
            "gen_ai.operation.name": "invoke_agent",
            "gen_ai.provider.name": "anthropic",
            "gen_ai.request.model": settings.model,
            "gen_ai.conversation.id": conversation_id,
            "app.harness": harness,
        })
        self.answered = False
        self.open: dict[str, Span] = {}
        self.agents: dict[str, Span] = {}

    def record(self, event: dict) -> None:
        if event["type"] == "text" and not self.answered:
            self.answered = True
            self.root.add_event("first_text")  # time to first token, as the user experiences it
        elif event["type"] == "tool_start":
            parent = self.agents.get(event["agent"], self.root)
            span = tracer.start_span(f"execute_tool {event['name']}", set_span_in_context(parent), attributes={
                "gen_ai.operation.name": "execute_tool", "gen_ai.tool.name": event["name"]})
            self.open[event["id"]] = self.agents[event["name"]] = span
        elif event["type"] == "tool_end" and (span := self.open.pop(event["id"], None)):
            if event["error"]:
                span.set_status(Status(StatusCode.ERROR))
            span.end()
        elif event["type"] == "done":
            self.root.set_attributes({"gen_ai.usage.input_tokens": event["input_tokens"],
                                      "gen_ai.usage.output_tokens": event["output_tokens"]})

    def finish(self, status: str, cost_usd: float) -> None:
        for span in self.open.values():
            span.end()
        self.root.set_attributes({"app.status": status, "app.cost_usd": cost_usd})
        if status not in ("done", "stopped"):
            self.root.set_status(Status(StatusCode.ERROR, status))
        self.root.end()
# endregion
