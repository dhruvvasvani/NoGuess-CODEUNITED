from __future__ import annotations

import hmac
import os
from typing import Any, Literal

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from app.ai import create_ai_review
from app.engine import create_rule_review

app = FastAPI(title="NoGuess Review API", docs_url=None, redoc_url=None)


class ReviewRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    request: str = Field(min_length=10, max_length=5000)
    reply: str | None = Field(default=None, max_length=5000)
    priorItems: list[dict[str, Any]] = Field(default_factory=list, max_length=30)
    language: Literal["en", "hi"] = "en"
    mode: Literal["fast", "ai"] = "fast"


@app.get("/healthz")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/review")
async def review(
    payload: ReviewRequest,
    x_review_token: str | None = Header(default=None),
) -> dict[str, Any]:
    expected_token = os.getenv("INTERNAL_API_TOKEN", "").strip()
    if len(expected_token) < 32:
        raise HTTPException(status_code=503, detail="Review service is not configured.")
    if not x_review_token or not hmac.compare_digest(x_review_token, expected_token):
        raise HTTPException(status_code=401, detail="Unauthorized.")

    request_text = payload.request.strip()
    reply = (payload.reply or "").strip()
    if len(request_text) < 10:
        raise HTTPException(status_code=400, detail="Please enter at least 10 characters.")
    original = f"{request_text}\n\nClient reply:\n{reply}" if reply else request_text
    if len(original) > 5000:
        raise HTTPException(status_code=400, detail="Please shorten the request to 5,000 characters or fewer.")

    if payload.mode == "ai":
        return await create_ai_review(original, payload.language, payload.priorItems, reply or None)
    return create_rule_review(original, payload.language, "fast")
