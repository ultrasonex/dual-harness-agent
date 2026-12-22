import httpx
import pytest
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter

from app import tools, tracing
from app.chat import build_prompt
from evals.run import grade


def test_grader_catches_each_kind_of_bad_answer():
    case = {"expect": ["180"], "source": "refund-policy.pdf"}
    assert grade(case, "180 days (refund-policy.pdf, page 4)", ["search_documents"]) == []
    assert len(grade(case, "Yes, 90 days.", [])) == 3
    unknown = {"expect_any": ["not in"]}
    assert grade(unknown, "Payouts run on Mondays.", ["search_documents"])
    assert not grade(unknown, "That is not in the documents.", ["search_documents"])


def test_long_history_is_cut_and_says_so():
    history = [{"role": "user", "content": f"{i} " + "x" * 9_000} for i in range(10)]
    prompt = build_prompt("now", [], history)
    assert len(prompt) < 45_000 and "left out" in prompt and '"9 xxx' in prompt and '"0 xxx' not in prompt
    assert prompt.endswith("now")


def test_trace_nests_subagent_work_and_records_no_content(monkeypatch):
    exporter, provider = InMemorySpanExporter(), TracerProvider()
    provider.add_span_processor(SimpleSpanProcessor(exporter))
    monkeypatch.setattr(tracing, "tracer", provider.get_tracer("test"))
    trace = tracing.TurnTrace("chat", "claude")
    for event in [
        {"type": "tool_start", "id": "1", "name": "checker", "input": {"prompt": "SECRET"}, "agent": None},
        {"type": "tool_start", "id": "2", "name": "web_search", "input": {"query": "SECRET"}, "agent": "checker"},
        {"type": "tool_end", "id": "2", "output": "SECRET", "error": True},
        {"type": "tool_end", "id": "1", "output": "SECRET", "error": False},
        {"type": "text", "text": "SECRET"},
    ]:
        trace.record(event)
    trace.finish("done", 0.01)
    spans = {span.name: span for span in exporter.get_finished_spans()}
    root, checker, search = (spans[n] for n in ("invoke_agent", "execute_tool checker", "execute_tool web_search"))
    assert checker.parent.span_id == root.context.span_id and search.parent.span_id == checker.context.span_id
    assert not search.status.is_ok and "SECRET" not in "".join(span.to_json() for span in spans.values())


@pytest.mark.parametrize("status", [200, 429])
async def test_tavily(monkeypatch, status):
    def reply(request: httpx.Request) -> httpx.Response:
        assert request.url == "https://api.tavily.com/search"
        return httpx.Response(status, json={"results": [
            {"title": "Status", "url": "https://x.example", "content": "All up", "score": 1}]})

    client = httpx.AsyncClient
    monkeypatch.setattr(tools.httpx, "AsyncClient", lambda **kw: client(transport=httpx.MockTransport(reply), **kw))
    search = tools.build_tools("niloy")["tavily_search"]
    if status == 200:
        assert "https://x.example" in await search("bank outage")
    else:
        with pytest.raises(RuntimeError, match="429"):
            await search("bank outage")
