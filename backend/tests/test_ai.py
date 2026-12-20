import asyncio

from app.ai import create_ai_review


def _ai_item(
    text: str,
    quote: str | None,
    *,
    status: str = "CONFIRMED",
    category: str = "Deliverable",
    resolves_prior_item_id: str | None = None,
) -> dict[str, object]:
    start = text.find(quote) if quote else -1
    start_idx = len(text[:start].encode("utf-16-le")) // 2 if start >= 0 else None
    end_idx = start_idx + len(quote.encode("utf-16-le")) // 2 if quote and start_idx is not None else None
    return {
        "category": category,
        "status": status,
        "statement": f"Verified: {quote or 'not stated'}",
        "source_quote": quote,
        "start_idx": start_idx,
        "end_idx": end_idx,
        "clarifying_question": None,
        "priority": "HIGH",
        "resolves_prior_item_id": resolves_prior_item_id,
    }


def test_ai_quote_mismatch_is_downgraded_with_no_source(monkeypatch) -> None:
    text = "We need a website for the bakery."

    async def fake_call(*args, **kwargs):
        return {"items": [_ai_item(text, "mobile app")]}

    monkeypatch.setattr("app.ai._call_gemini", fake_call)
    result = asyncio.run(create_ai_review(text, "en"))
    item = next(item for item in result["items"] if item["title"].endswith("(no source)"))
    assert item["status"] == "unclear"
    assert item["quote"] is None
    assert item["quoteVerified"] is False


def test_wrong_ai_offsets_are_recomputed_for_emoji_text(monkeypatch) -> None:
    text = "😀 We need a website."
    candidate = _ai_item(text, "website")
    candidate["start_idx"] = 0
    candidate["end_idx"] = 7

    async def fake_call(*args, **kwargs):
        return {"items": [candidate]}

    monkeypatch.setattr("app.ai._call_gemini", fake_call)
    result = asyncio.run(create_ai_review(text, "en"))
    item = next(item for item in result["items"] if item["quote"] == "website")
    expected_start = len(text[:text.index("website")].encode("utf-16-le")) // 2
    assert item["status"] == "confirmed"
    assert item["start"] == expected_start
    assert text.encode("utf-16-le")[item["start"] * 2 : item["end"] * 2].decode("utf-16-le") == "website"


def test_ai_cannot_confirm_a_phrase_flagged_as_vague(monkeypatch) -> None:
    text = "We need a modern website."
    candidate = _ai_item(text, "modern website")
    candidate["category"] = "Design"

    async def fake_call(*args, **kwargs):
        return {"items": [candidate]}

    monkeypatch.setattr("app.ai._call_gemini", fake_call)
    result = asyncio.run(create_ai_review(text, "en"))
    ai_item = next(item for item in result["items"] if item["quote"] == "modern website")
    assert ai_item["status"] == "unclear"
    assert ai_item["quoteVerified"] is True


def test_ai_confirmed_items_and_brief_are_verifiable(monkeypatch) -> None:
    text = "😀 We need a website for the bakery."
    candidate = _ai_item(text, "website")

    async def fake_call(*args, **kwargs):
        return {"items": [candidate]}

    monkeypatch.setattr("app.ai._call_gemini", fake_call)
    result = asyncio.run(create_ai_review(text, "en"))
    confirmed = [item for item in result["items"] if item["status"] == "confirmed"]
    assert confirmed
    for item in confirmed:
        assert item["quoteVerified"] is True
        assert item["quote"] in text
        encoded = text.encode("utf-16-le")
        quote = encoded[item["start"] * 2 : item["end"] * 2].decode("utf-16-le")
        assert quote == item["quote"]
    confirmed_brief = result["brief"].split("\n\n", maxsplit=1)[0]
    for line in confirmed_brief.splitlines():
        if line.startswith("• "):
            assert any(f"“{item['quote']}”" in line for item in confirmed)


def test_prior_answer_requires_a_real_unresolved_id_and_reply_quote(monkeypatch) -> None:
    text = "We need a website.\n\nClient reply:\nJune 2 2027"
    quote = "June 2 2027"
    item = _ai_item(
        text,
        quote,
        category="Timeline",
        resolves_prior_item_id="timeline-1",
    )

    async def fake_call(*args, **kwargs):
        return {"items": [item]}

    monkeypatch.setattr("app.ai._call_gemini", fake_call)
    unresolved = [{"id": "timeline-1", "status": "missing"}]
    result = asyncio.run(create_ai_review(text, "en", unresolved, "June 2 2027"))
    verified = next(item for item in result["items"] if item["quote"] == quote)
    assert verified["status"] == "confirmed"
    assert verified["quoteVerified"] is True

    result = asyncio.run(create_ai_review(text, "en", [], "June 2 2027"))
    rejected = next(item for item in result["items"] if item["title"].startswith("Verified:"))
    assert rejected["status"] == "unclear"


def test_ai_failure_returns_deterministic_rule_review(monkeypatch) -> None:
    async def fake_call(*args, **kwargs):
        raise RuntimeError("The AI review timed out.")

    monkeypatch.setattr("app.ai._call_gemini", fake_call)
    result = asyncio.run(create_ai_review("Need a modern website.", "en"))
    assert result["fallback"] is True
    assert result["mode"] == "fast"
    assert "modern" in result["original"]
