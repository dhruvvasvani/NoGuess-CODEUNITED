import asyncio

import httpx

from app.main import app

TEST_TOKEN = "test-token-" + "x" * 40


async def _request(method: str, path: str, **kwargs) -> httpx.Response:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        return await client.request(method, path, **kwargs)


def request(method: str, path: str, **kwargs) -> httpx.Response:
    return asyncio.run(_request(method, path, **kwargs))


def test_health_check() -> None:
    response = request("GET", "/healthz")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_review_requires_internal_token(monkeypatch) -> None:
    monkeypatch.setenv("INTERNAL_API_TOKEN", TEST_TOKEN)
    response = request("POST", "/review", json={"request": "Need a website."})
    assert response.status_code == 401


def test_short_internal_token_is_rejected(monkeypatch) -> None:
    monkeypatch.setenv("INTERNAL_API_TOKEN", "weak")
    response = request(
        "POST",
        "/review",
        headers={"X-Review-Token": "weak"},
        json={"request": "Need a website."},
    )
    assert response.status_code == 503


def test_fast_review_runs_without_gemini(monkeypatch) -> None:
    monkeypatch.setenv("INTERNAL_API_TOKEN", TEST_TOKEN)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    response = request(
        "POST",
        "/review",
        headers={"X-Review-Token": TEST_TOKEN},
        json={"request": "Need a website for my shop.", "mode": "fast"},
    )
    assert response.status_code == 200
    assert response.json()["mode"] == "fast"
    assert response.json()["fallback"] is False


def test_ai_without_key_returns_rule_fallback(monkeypatch) -> None:
    monkeypatch.setenv("INTERNAL_API_TOKEN", TEST_TOKEN)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    response = request(
        "POST",
        "/review",
        headers={"X-Review-Token": TEST_TOKEN},
        json={"request": "Need a modern website.", "mode": "ai"},
    )
    assert response.status_code == 200
    assert response.json()["fallback"] is True
    assert response.json()["mode"] == "fast"


def test_combined_request_and_reply_cannot_exceed_limit(monkeypatch) -> None:
    monkeypatch.setenv("INTERNAL_API_TOKEN", TEST_TOKEN)
    response = request(
        "POST",
        "/review",
        headers={"X-Review-Token": TEST_TOKEN},
        json={"request": "a" * 3000, "reply": "b" * 3000, "mode": "fast"},
    )
    assert response.status_code == 400
