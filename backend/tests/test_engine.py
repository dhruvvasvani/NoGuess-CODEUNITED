import pytest

from app.engine import create_rule_review


@pytest.mark.parametrize(
    "term",
    [
        "modern",
        "simple",
        "clean",
        "ASAP",
        "soon",
        "classy",
        "beautiful",
        "attractive",
        "nice",
        "professional",
        "user-friendly",
        "easy to use",
        "intuitive",
        "flexible",
        "maybe",
        "approximately",
        "around",
        "jaldi",
        "जल्दी",
        "सिंपल",
    ],
)
def test_vague_dictionary_terms_are_flagged(term: str) -> None:
    result = create_rule_review(f"I want a {term} website.")
    assert any(item["status"] == "unclear" and term.casefold() in item["quote"].casefold()
               for item in result["items"])


@pytest.mark.parametrize(
    "message",
    [
        "Need a website for my bakery",
        "Can you make an online store?",
        "Build a portfolio with a contact form",
        "Create a mobile app for Android",
        "I need a 5 page site by 23 Jan 2027",
        "Budget is ₹20,000 and launch on 15/02/2027",
        "Make a store that accepts UPI and COD",
        "Users can browse products and pay online",
        "The client will provide product photos",
        "Need a clean and simple shopping website ASAP",
        "Website chahiye, jaldi bana do, budget 20k",
        "Mujhe bakery ke liye website chahiye, customer online order kare",
        "Need either a website or app; not decided yet",
        "Can users log in and see order history?",
        "Pages: 2; product count: 40; target 30 March 2027",
        "Budget around 50k, launch next month",
        "Use Razorpay; client will provide copy and images",
        "Need a shop, but only a WhatsApp catalog without checkout",
    ],
)
def test_golden_messages_return_complete_review_shape(message: str) -> None:
    result = create_rule_review(message)
    assert result["original"] == message
    assert result["mode"] == "fast"
    assert set(result["scopeProtection"]) >= {
        "domain", "riskScore", "riskLevel", "blindSpots", "alerts", "milestones"
    }
    assert result["items"]
    assert result["questions"]
    assert set(item["status"] for item in result["items"]) <= {
        "confirmed", "unclear", "missing"
    }


def test_confirmed_quotes_are_verbatim_and_offsets_use_utf16() -> None:
    message = "😀 We need a website for the bakery by 23 Jan 2027."
    result = create_rule_review(message)
    confirmed = [item for item in result["items"] if item["status"] == "confirmed"]
    assert confirmed
    for item in confirmed:
        assert item["quoteVerified"] is True
        start = item["start"]
        end = item["end"]
        source = message.encode("utf-16-le")
        quote = source[start * 2 : end * 2].decode("utf-16-le")
        assert quote == item["quote"]


def test_vague_and_questioned_requirements_are_not_confirmed() -> None:
    result = create_rule_review("Can you make it simple and modern?")
    assert all(item["status"] != "confirmed" for item in result["items"])
    assert any(item["category"] == "Design" and item["status"] == "unclear"
               for item in result["items"])


def test_missing_requirements_are_explicitly_missing() -> None:
    result = create_rule_review("We need a website.")
    missing = {(item["category"], item["status"]) for item in result["items"]}
    assert ("Timeline", "missing") in missing
    assert ("Planning", "missing") in missing
    assert ("Responsibility", "missing") in missing


def test_conflicting_dates_are_quoted_and_flagged() -> None:
    result = create_rule_review("Need a website by 20 June 2027, but launch is 30 June 2027.")
    dates = [item for item in result["items"] if item["category"] == "Timeline"]
    assert len(dates) == 2
    assert all(item["status"] == "unclear" and item["quoteVerified"] for item in dates)
    assert any(alert["id"] == "conflicting-deadlines"
               for alert in result["scopeProtection"]["alerts"])


def test_conflicting_requirements_quote_both_and_ask_which_applies() -> None:
    message = "Need a website with login, but no login should be required."
    result = create_rule_review(message)
    conflicts = [
        item for item in result["items"]
        if item["title"].startswith("Conflicting requirement:")
    ]
    assert {item["quote"] for item in conflicts} == {"login", "no login"}
    assert all(item["status"] == "unclear" and item["quoteVerified"] for item in conflicts)
    assert any("Should customer accounts" in question["text"] for question in result["questions"])


def test_budget_without_currency_is_unclear() -> None:
    result = create_rule_review("Build a website with a budget of 20k.")
    budget = [item for item in result["items"] if item["category"] == "Planning"]
    assert any(item["status"] == "unclear" and "currency" in item["explanation"]
               for item in budget)


def test_currency_prefix_and_general_numbers_are_extracted() -> None:
    result = create_rule_review("Need a website with 3 sections; budget USD 20k.")
    assert any(item["quote"] == "3 sections" and item["status"] == "confirmed"
               for item in result["items"])
    assert any(item["quote"] == "USD 20k" and item["status"] == "confirmed"
               for item in result["items"])


def test_same_deadline_in_two_formats_is_not_a_conflict() -> None:
    result = create_rule_review("Deadline 02 June 2027; launch on 2 June 2027.")
    assert not any(alert["id"] == "conflicting-deadlines"
                   for alert in result["scopeProtection"]["alerts"])
    assert all(item["status"] == "confirmed"
               for item in result["items"] if item["category"] == "Timeline")


def test_iso_and_us_order_dates_are_detected() -> None:
    result = create_rule_review("Launch 2027-02-23 and finish 02/23/2027.")
    dates = [item for item in result["items"] if item["category"] == "Timeline"]
    assert len(dates) == 2
    assert all(item["status"] == "confirmed" for item in dates)
    assert not any(alert["id"] == "conflicting-deadlines"
                   for alert in result["scopeProtection"]["alerts"])


def test_invalid_and_ambiguous_dates_need_confirmation() -> None:
    invalid = create_rule_review("Deadline 31 Feb 2027.")
    ambiguous = create_rule_review("Deadline 02/03/2027.")
    invalid_item = next(item for item in invalid["items"] if item["category"] == "Timeline")
    ambiguous_item = next(item for item in ambiguous["items"] if item["category"] == "Timeline")
    assert invalid_item["status"] == "unclear"
    assert ambiguous_item["status"] == "unclear"
    assert any("day/month" in question["text"] for question in ambiguous["questions"])


def test_uncertain_deliverable_is_not_confirmed() -> None:
    result = create_rule_review("Maybe a website for the bakery.")
    deliverables = [item for item in result["items"] if item["category"] == "Deliverable"]
    assert all(item["status"] != "confirmed" for item in deliverables)


def test_hindi_and_hinglish_are_detected() -> None:
    result = create_rule_review("मुझे एक सिंपल वेबसाइट जल्दी चाहिए, बजट 20k", "hi")
    assert any(item["status"] == "unclear" and "सिंपल" in item["quote"]
               for item in result["items"])
    assert any(question["priority"] == "High" for question in result["questions"])


def test_ecommerce_scope_questions_are_ranked() -> None:
    result = create_rule_review("Need an online store with 2 pages.")
    questions = result["questions"]
    assert questions
    assert [item["priority"] for item in questions] == sorted(
        [item["priority"] for item in questions],
        key={"High": 0, "Medium": 1, "Low": 2}.get,
    )
    assert any(alert["id"] == "store-pages-conflict"
               for alert in result["scopeProtection"]["alerts"])


def test_brief_never_invents_confirmed_facts() -> None:
    result = create_rule_review("Maybe a modern website by ASAP.")
    for item in result["items"]:
        if item["status"] == "confirmed":
            assert item["quoteVerified"]
            assert item["quote"] in result["original"]
            assert f"“{item['quote']}”" in result["brief"]
    assert "To be confirmed" in result["brief"]


def test_quote_gate_downgrades_unverifiable_candidate() -> None:
    from app.engine import _item

    item = _item("Need a website", "Deliverable", "Website", "confirmed",
                 "mobile app", 5, "Claimed source")
    assert item["status"] == "unclear"
    assert item["quote"] is None
    assert item["start"] is None
