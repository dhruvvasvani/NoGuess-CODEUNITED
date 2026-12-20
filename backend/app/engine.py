from __future__ import annotations

import re
from bisect import bisect_right
from datetime import date, datetime, timedelta, timezone
from typing import Any, Literal

Language = Literal["en", "hi"]
Mode = Literal["fast", "ai"]
Category = Literal[
    "Deliverable", "Feature", "Timeline", "Design", "Responsibility", "Planning"
]

MONTHS = {
    "jan": 1, "january": 1, "feb": 2, "february": 2, "mar": 3, "march": 3,
    "apr": 4, "april": 4, "may": 5, "jun": 6, "june": 6, "jul": 7,
    "july": 7, "aug": 8, "august": 8, "sep": 9, "sept": 9, "september": 9,
    "oct": 10, "october": 10, "nov": 11, "november": 11, "dec": 12,
    "december": 12,
}

VAGUE_RULES: list[tuple[re.Pattern[str], Category, str, str, str]] = [
    (re.compile(r"(?<!\w)modern(?!\w)|मॉडर्न", re.I), "Design", "Medium",
     "Could you share a reference for the style you mean by “{term}”?",
     "“{term}” डिज़ाइन से आपका क्या मतलब है? कोई उदाहरण साझा करेंगे?"),
    (re.compile(r"(?<!\w)simple(?!\w)|सिंपल|आसान", re.I), "Design", "Medium",
     "What should feel simple: the design, the steps, or the features?",
     "किस चीज़ को सरल रखना है—डिज़ाइन, चरण या सुविधाएँ?"),
    (re.compile(r"(?<!\w)clean(?!\w)|साफ़[- ]?सुथरा", re.I), "Design", "Low",
     "Could you describe what a “clean” result should look like?",
     "आपके लिए साफ़-सुथरा नतीजा कैसा दिखना चाहिए?"),
    (re.compile(r"(?<!\w)(?:classy|beautiful|attractive|nice|professional)(?!\w)", re.I), "Design", "Low",
     "Could you share an example of the look you have in mind?",
     "आपके मन में इस लुक का क्या उदाहरण है?"),
    (re.compile(r"(?<!\w)(?:user[- ]friendly|easy(?: to use)?|intuitive)(?!\w)|यूज़र[- ]फ्रेंडली", re.I), "Feature", "Medium",
     "What should be especially easy for people to do?",
     "लोगों के लिए कौन-सा काम आसान होना चाहिए?"),
    (re.compile(r"(?<!\w)(?:asap|as soon as possible|soon|quickly|fast|urgent|jaldi)(?!\w)|जल्दी|तुरंत|जल्द से जल्द|जल्पी", re.I), "Timeline", "High",
     "What exact date do you need this completed or ready to launch?",
     "इसे किस निश्चित तारीख तक पूरा करना या शुरू करना है?"),
    (re.compile(r"(?<!\w)(?:flexible|maybe|approximately|approx|around)(?!\w)|लगभग|शायद", re.I), "Planning", "Medium",
     "Could you confirm the exact choice or amount?",
     "क्या आप निश्चित विकल्प या रकम बता सकते हैं?"),
    (re.compile(r"(?<!\w)(?:this|next|by)\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekend|month)(?!\w)|(?:agla|is|this)\s+(?:mahina|weekend)|इस रविवार", re.I), "Timeline", "High",
     "Could you confirm the exact calendar date?",
     "कृपया कैलेंडर की निश्चित तारीख बताएँ।"),
    (re.compile(r"(?<!\w)(?:within\s+\d+\s+(?:business\s+)?(?:days?|weeks?|months?)|in\s+\d+\s+(?:days?|weeks?|months?))(?!\w)|(?:agla|agle)\s+(?:hafta|mahina)", re.I), "Timeline", "High",
     "What calendar date does that timeframe mean?",
     "इस समय-सीमा से कौन-सी कैलेंडर तारीख मतलब है?"),
]

DELIVERABLE_RE = re.compile(
    r"(?<!\w)(?:e[- ]?commerce (?:website|site|store)|online (?:store|shop)|"
    r"website|web site|web app|mobile app|android app|ios app|app|"
    r"portfolio|landing page|brochure site)(?!\w)|वेबसाइट|वेब ऐप|मोबाइल ऐप|"
    r"ऑनलाइन दुकान|शॉपिंग ऐप|पोर्टफोलियो|लैंडिंग पेज",
    re.I,
)
FEATURE_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"(?<!\w)(?:customers?|users?|visitors?)\s+(?:can|should|must|will|need to)\s+[^.!?\n]+", re.I), "Feature"),
    (re.compile(r"(?<!\w)(?:browse (?:items?|products?)|pay online|track (?:delivery|orders?)|contact (?:us|the team)|shopping cart|checkout|booking|appointment|search (?:for )?(?:items?|products?)|user login|sign up)(?!\w)|"
                r"उत्पाद (?:देख|खोज)|ऑनलाइन भुगतान|डिलीवरी ट्रैक|संपर्क करें|बुकिंग", re.I), "Feature"),
    (re.compile(r"(?<!\w)(?:razorpay|stripe|paypal|upi|cash on delivery|cod|wordpress|next\.js|godaddy|hostinger)(?!\w)|"
                r"रेज़रपे|यूपीआई", re.I), "Feature"),
]
RESPONSIBILITY_RE = re.compile(
    r"(?<!\w)(?:client|customer|we|I|you|team)\s+(?:will|can|should|must|need to|provide|supplies?)\s+"
    r"[^.!?\n]+|(?:provided by|supplied by|owned by)\s+[^.!?\n]+|"
    r"क्लाइंट (?:देगा|देगी|देंगे|प्रदान करेगा|करेगी)|मैं (?:दूँगा|दूँगी)|हम (?:देंगे|देगी)",
    re.I,
)
DATE_RE = re.compile(
    r"(?<!\d)(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?|"
    r"\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|"
    r"jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|"
    r"nov(?:ember)?|dec(?:ember)?)(?:,?\s+\d{2,4})?|"
    r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|"
    r"jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|"
    r"dec(?:ember)?)\s+\d{1,2}(?:,?\s+\d{2,4})?)(?!\d)",
    re.I,
)
COUNT_RE = re.compile(
    r"(?<!\w)\d{1,4}\s*(?:pages?|screens?|products?|items?|sections?)(?!\w)", re.I
)
NUMBER_RE = re.compile(r"(?<![\w/])\d+(?:,\d{3})*(?:\.\d+)?(?![\w/])")
MONEY_RE = re.compile(
    r"(?:[₹$€£]\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|thousand|lakh|lakhs|cr|crore))?|"
    r"\b(?:INR|USD|EUR|GBP)\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|thousand|lakh|lakhs|cr|crore))?|"
    r"\b\d[\d,]*(?:\.\d+)?\s?(?:k|thousand|lakh|lakhs|cr|crore)?\s?"
    r"(?:INR|USD|EUR|GBP|rupees?|dollars?|euros?|pounds?)\b)", re.I
)
BUDGET_CONTEXT_RE = re.compile(
    r"(?<!\w)(?:budget|cost|price|spend(?:ing)?|max(?:imum)?|limit|बजट|कीमत|मूल्य)"
    r"[^.!?\n]{0,40}\d[\d,]*(?:\.\d+)?\s?(?:k|thousand|lakh|lakhs|cr|crore)?"
    r"(?:\s?(?:INR|USD|EUR|GBP|rupees?|dollars?|euros?|pounds?))?",
    re.I,
)
QUESTION_START_RE = re.compile(
    r"^\s*(?:can you|could you|would you|will you|do you|does it|is it|"
    r"are there|what|which|when|who|where|how|kya\b|क्या\b)", re.I
)
SENTENCE_BOUNDARY_RE = re.compile(r"[.?!\n;]")
TECH_TERMS = re.compile(
    r"(?<!\w)(?:razorpay|stripe|paypal|upi|cash on delivery|cod|godaddy|"
    r"hostinger|wordpress|next\.js|react|python|fastapi)(?!\w)", re.I
)
CONTRADICTION_RULES: list[tuple[str, Category, re.Pattern[str], re.Pattern[str], str]] = [
    (
        "login-conflict",
        "Feature",
        re.compile(r"\b(?:login|log ?in|sign ?up|customer accounts?)\b", re.I),
        re.compile(r"\b(?:no|without|don't need|do not need|not required|not needed)\s+"
                   r"(?:(?:user|customer)\s+)?(?:login|log ?in|sign ?up|customer accounts?)\b", re.I),
        "Should customer accounts or login be included?",
    ),
    (
        "payment-conflict",
        "Feature",
        re.compile(r"\b(?:checkout|online payments?|payment gateway|accept payments?)\b", re.I),
        re.compile(r"\b(?:no|without|don't need|do not need|not required|not needed)\s+"
                   r"(?:online\s+)?(?:payments?|checkout|payment gateway)\b", re.I),
        "Should checkout or online payment be included?",
    ),
]

PRIORITY_ORDER = {"High": 0, "Medium": 1, "Low": 2}


def _js_offset(text: str, index: int) -> int:
    return len(text[:index].encode("utf-16-le")) // 2


def _sentence_boundaries(text: str) -> tuple[list[int], list[int]]:
    starts = [0]
    ends: list[int] = []
    for match in SENTENCE_BOUNDARY_RE.finditer(text):
        ends.append(match.start())
        starts.append(match.end())
    ends.append(len(text))
    return starts, ends


def _sentence_bounds(
    text: str,
    start: int,
    end: int,
    boundaries: tuple[list[int], list[int]] | None = None,
) -> tuple[int, int]:
    if boundaries:
        starts, ends = boundaries
        index = max(0, bisect_right(starts, start) - 1)
        return starts[index], ends[index]
    left = max(text.rfind(mark, 0, start) for mark in (".", "?", "!", "\n", ";")) + 1
    right_candidates = [text.find(mark, end) for mark in (".", "?", "!", "\n", ";")]
    right = min((value for value in right_candidates if value >= 0), default=len(text))
    return left, right


def _is_question(
    text: str,
    start: int,
    end: int,
    boundaries: tuple[list[int], list[int]] | None = None,
) -> bool:
    left, right = _sentence_bounds(text, start, end, boundaries)
    sentence = text[left:right]
    return "?" in sentence or bool(QUESTION_START_RE.search(sentence))


def _is_uncertain_requirement(
    text: str,
    start: int,
    end: int,
    boundaries: tuple[list[int], list[int]] | None = None,
) -> bool:
    if _is_question(text, start, end, boundaries):
        return True
    left, _ = _sentence_bounds(text, start, end, boundaries)
    prefix = text[max(left, start - 32) : start]
    return bool(re.search(
        r"(?:\b(?:maybe|perhaps|might|not sure|not decided|undecided)\b|शायद|पता नहीं)"
        r"[^.!?\n]{0,24}$",
        prefix,
        re.I,
    ))


def _find_contradictions(text: str) -> list[tuple[str, Category, re.Match[str], re.Match[str], str]]:
    conflicts = []
    for identifier, category, positive_pattern, negative_pattern, question in CONTRADICTION_RULES:
        negative = list(negative_pattern.finditer(text))
        positive = [
            match for match in positive_pattern.finditer(text)
            if not any(value.start() <= match.start() < value.end() for value in negative)
        ]
        if positive and negative:
            conflicts.append((identifier, category, positive[0], negative[0], question))
    return conflicts


def _item(
    text: str,
    category: Category,
    title: str,
    status: str,
    quote: str | None,
    start: int | None,
    explanation: str,
) -> dict[str, Any]:
    if quote is None or start is None or text[start : start + len(quote)] != quote:
        quote = None
        start = None
        if status == "confirmed":
            status = "unclear"
            explanation = "No exact source phrase could be verified."
    end = start + len(quote) if start is not None and quote is not None else None
    return {
        "id": "",
        "category": category,
        "title": title,
        "status": status,
        "quote": quote,
        "start": _js_offset(text, start) if start is not None else None,
        "end": _js_offset(text, end) if end is not None else None,
        "quoteVerified": quote is not None,
        "explanation": explanation,
        "_start_py": start,
        "_end_py": end,
    }


def _missing_item(category: Category, title: str, explanation: str) -> dict[str, Any]:
    return {
        "id": "",
        "category": category,
        "title": title,
        "status": "missing",
        "quote": None,
        "start": None,
        "end": None,
        "quoteVerified": False,
        "explanation": explanation,
        "_start_py": None,
        "_end_py": None,
    }


def _find_domain(text: str) -> str:
    if re.search(r"\b(?:e[- ]?commerce|shopping (?:app|website|site)|online (?:store|shop)|"
                 r"(?:shoe|clothing|product|electronics) store|sell(?:ing)? online|bakery|"
                 r"restaurant|food orders?)\b|ऑनलाइन दुकान|शॉपिंग (?:ऐप|वेबसाइट)|बेकरी|"
                 r"केक|ऑर्डर|दुकान|शॉप", text, re.I):
        return "ecommerce"
    if re.search(r"\b(?:portfolio|landing page|brochure site|personal website)\b|"
                 r"पोर्टफोलियो|लैंडिंग पेज", text, re.I):
        return "portfolio"
    if re.search(r"\b(?:mobile app|android app|ios app|iphone app|play store|app store)\b|"
                 r"मोबाइल ऐप|एंड्रॉइड ऐप|आईओएस ऐप", text, re.I):
        return "mobile"
    return "general"


def _date_value(match: str) -> date | None:
    value = match.strip().replace(",", "")
    try:
        if re.fullmatch(r"\d{4}-\d{1,2}-\d{1,2}", value):
            year, month, day = (int(part) for part in value.split("-"))
            parts = value.split("-")
        elif re.fullmatch(r"\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?", value):
            parts = re.split(r"[/-]", value)
            first, second = int(parts[0]), int(parts[1])
            if first > 12:
                day, month = first, second
            elif second > 12:
                month, day = first, second
            else:
                day, month = first, second
            year = int(parts[2]) if len(parts) == 3 else datetime.now(timezone.utc).year
        else:
            parts = value.split()
            if parts[0].isalpha():
                month = MONTHS[parts[0].lower()[:4] if parts[0].lower().startswith("sept") else parts[0].lower()[:3]]
                day = int(parts[1])
                year = int(parts[2]) if len(parts) > 2 else datetime.now(timezone.utc).year
            else:
                day = int(parts[0])
                month = MONTHS[parts[1].lower()[:4] if parts[1].lower().startswith("sept") else parts[1].lower()[:3]]
                year = int(parts[2]) if len(parts) > 2 else datetime.now(timezone.utc).year
        if year < 100:
            year += 2000
        parsed = date(year, month, day)
        if len(parts) < 3 and parsed < datetime.now(timezone.utc).date():
            parsed = date(year + 1, month, day)
        return parsed
    except (KeyError, ValueError, IndexError):
        return None


def _scope_protection(text: str, language: Language) -> dict[str, Any]:
    hindi = language == "hi"
    domain = _find_domain(text)
    labels = {
        "en": {
            "ecommerce": "E-commerce / online store",
            "portfolio": "Portfolio / landing page",
            "mobile": "Mobile app",
            "general": "General project",
        },
        "hi": {
            "ecommerce": "ई-कॉमर्स / ऑनलाइन स्टोर",
            "portfolio": "पोर्टफोलियो / लैंडिंग पेज",
            "mobile": "मोबाइल ऐप",
            "general": "सामान्य प्रोजेक्ट",
        },
    }["hi" if hindi else "en"]
    spots: list[dict[str, Any]] = []

    def spot(
        identifier: str,
        title: str,
        why: str,
        question: str,
        priority: str,
        pattern: str,
        options: list[str] | None = None,
    ) -> None:
        spots.append({
            "id": identifier,
            "title": title,
            "whyItMatters": why,
            "question": question,
            "priority": priority,
            "addressed": bool(re.search(pattern, text, re.I)),
            **({"options": options} if options else {}),
        })

    if domain == "ecommerce":
        spot(
            "payment-method",
            "भुगतान का तरीका" if hindi else "Payment method or gateway",
            "भुगतान का तरीका तय न होने पर checkout का दायरा बदल सकता है।" if hindi else "The checkout scope depends on the chosen payment method.",
            "कौन-से भुगतान विकल्प चाहिए—UPI, कार्ड, Razorpay, COD या कुछ और?" if hindi else "Which payment options should be supported—UPI, cards, Razorpay, COD, or something else?",
            "High", r"\b(?:razorpay|stripe|paypal|payment gateway|upi|cash on delivery|cod)\b|यूपीआई|भुगतान गेटवे",
            ["UPI", "Cards", "Cash on delivery", "Razorpay", "Not decided", "Other"],
        )
        spot(
            "customer-accounts",
            "ग्राहक लॉगिन" if hindi else "Customer login and accounts",
            "लॉगिन से ऑर्डर इतिहास और ग्राहक डेटा की ज़रूरत पड़ सकती है।" if hindi else "Accounts can add order history and customer-data requirements.",
            "क्या ग्राहकों को अकाउंट बनाना या लॉगिन करना होगा?" if hindi else "Should customers create accounts or log in?",
            "Medium", r"\b(?:log ?in|sign ?up|customer account|user account|authentication|guest checkout)\b|लॉग ?इन|साइन ?अप",
        )
        spot(
            "inventory-admin",
            "उत्पाद और स्टॉक मैनेज करने का तरीका" if hindi else "Product and inventory management",
            "उत्पाद, कीमत और स्टॉक अपडेट करने का तरीका तय होना चाहिए।" if hindi else "The store owner may need a way to update products, prices, and stock.",
            "उत्पाद और स्टॉक कौन अपडेट करेगा? क्या एडमिन पैनल चाहिए?" if hindi else "Who will update products and stock? Is an admin panel needed?",
            "High", r"\b(?:admin panel|dashboard|manage products|inventory|stock control|product management)\b|एडमिन पैनल|स्टॉक",
        )
        spot(
            "shipping-returns",
            "डिलीवरी और वापसी के नियम" if hindi else "Shipping, delivery, and returns",
            "डिलीवरी क्षेत्र और वापसी की शर्तें ऑर्डर प्रक्रिया को प्रभावित करती हैं।" if hindi else "Delivery areas and return rules shape the order flow.",
            "डिलीवरी कहाँ होगी और वापसी की क्या शर्तें होंगी?" if hindi else "Where will you deliver, and what are the return rules?",
            "High", r"\b(?:shipping|delivery|courier|return policy|delivery area)\b|डिलीवरी|शिपिंग|वापसी नीति",
        )
        spot(
            "product-content-rights",
            "उत्पाद जानकारी और तस्वीरों के अधिकार" if hindi else "Product data and image rights",
            "व्यावसायिक उपयोग के लिए सामग्री और तस्वीरों के अधिकार जाँचें।" if hindi else "Product content and image rights need to be agreed.",
            "उत्पाद की कीमत, विवरण और अनुमति वाली तस्वीरें कौन देगा?" if hindi else "Who provides product details and commercially licensed images?",
            "High", r"\b(?:product (?:data|details|descriptions?|prices?)|catalog(?:ue)?|client provides|licensed images?)\b|उत्पाद विवरण|कीमत",
        )
    elif domain == "portfolio":
        spot("copywriting", "लिखित सामग्री" if hindi else "Copywriting and content",
             "पेज का टेक्स्ट किसे तैयार करना है, यह तय होना चाहिए।" if hindi else "It should be clear who writes the page copy.",
             "पेज का टेक्स्ट और परिचय कौन देगा?" if hindi else "Who will provide the page copy and bio?",
             "Medium", r"\b(?:copywriting|website copy|content provided|write the copy|client provides content)\b|कंटेंट देगा")
        spot("seo-analytics", "SEO और विज़िटर आँकड़े" if hindi else "SEO and analytics",
             "खोज में दिखने और विज़िटर मापने की ज़रूरत तय करें।" if hindi else "Search visibility and visitor measurement should be agreed upfront.",
             "क्या SEO या वेबसाइट विज़िटर के आँकड़े चाहिए?" if hindi else "Do you need SEO setup or visitor analytics?",
             "Low", r"\b(?:SEO|analytics|google analytics|search console)\b")
        spot("form-routing", "फ़ॉर्म के जवाब कहाँ जाएँगे" if hindi else "Contact form email routing",
             "फ़ॉर्म के संदेश सही व्यक्ति तक पहुँचने चाहिए।" if hindi else "Form submissions need to reach the right inbox.",
             "फ़ॉर्म का संदेश किस ईमेल पर पहुँचना चाहिए?" if hindi else "Which email should receive form submissions?",
             "High", r"\b(?:contact form|email form|form.*email)\b|संपर्क फ़ॉर्म")
        spot("mobile-layout", "मोबाइल पर लेआउट" if hindi else "Mobile responsiveness",
             "लोग वेबसाइट फ़ोन पर देख सकते हैं।" if hindi else "Many visitors may use a phone.",
             "क्या मोबाइल और टैबलेट के लिए लेआउट जाँचना है?" if hindi else "Should the layout be checked on phones and tablets?",
             "Medium", r"\b(?:responsive|mobile[- ]friendly|phone layout|tablet layout)\b|मोबाइल")
    elif domain == "mobile":
        spot("platforms", "iOS और Android प्लेटफ़ॉर्म" if hindi else "iOS and Android platforms",
             "हर प्लेटफ़ॉर्म पर बनाना और जाँचना अलग काम हो सकता है।" if hindi else "Each platform can require separate implementation and testing.",
             "ऐप iPhone, Android या दोनों के लिए चाहिए?" if hindi else "Should the app support iPhone, Android, or both?",
             "High", r"\b(?:ios|iphone|android|both platforms)\b|आईओएस|एंड्रॉइड")
        spot("developer-accounts", "ऐप स्टोर डेवलपर अकाउंट" if hindi else "App Store developer accounts",
             "ऐप प्रकाशित करने के लिए मालिक के डेवलपर अकाउंट चाहिए।" if hindi else "Publishing requires owner-controlled developer accounts.",
             "क्या आपके पास Apple और Google के डेवलपर अकाउंट हैं?" if hindi else "Do you have Apple and Google developer accounts?",
             "Medium", r"\b(?:developer account|app store account|play console)\b|डेवलपर अकाउंट")
        spot("backend-hosting", "बैकएंड और होस्टिंग" if hindi else "Backend and hosting",
             "डेटा और लॉगिन के लिए सर्वर लग सकता है।" if hindi else "Data and login features may require a backend.",
             "क्या ऐप को सर्वर या ऑनलाइन डेटाबेस चाहिए?" if hindi else "Will the app need a server or online database?",
             "High", r"\b(?:backend|back-end|server|hosting|database|cloud)\b|बैकएंड|सर्वर")

    date_matches = list(DATE_RE.finditer(text))
    parsed_dates = [(match, _date_value(match.group())) for match in date_matches]
    parsed_dates = [(match, value) for match, value in parsed_dates if value is not None]
    deadline_words = bool(re.search(
        r"\b(?:deadline|due date|launch date|deliver by|finish by|asap|soon|"
        r"within \d+ days?)\b|समय[- ]सीमा|डेडलाइन|जल्दी|इस रविवार",
        text, re.I,
    ))
    if not parsed_dates and not deadline_words:
        spot("general-deadline", "समय-सीमा" if hindi else "Deadline",
             "समय-सीमा से काम और प्राथमिकताएँ तय होती हैं।" if hindi else "The target date affects delivery and priorities.",
             "किस तारीख तक काम पूरा होना चाहिए?" if hindi else "By what date should the work be completed?",
             "High", r"(?!)")
    if not re.search(r"\b(?:budget|price range|cost limit)\b|बजट|कीमत की सीमा|[₹$€£]\s?\d", text, re.I):
        spot("general-budget", "बजट" if hindi else "Budget",
             "बजट से प्राथमिकताएँ और दायरा तय करने में मदद मिलती है।" if hindi else "A budget helps set priorities and realistic scope.",
             "क्या आपके मन में कोई बजट या कीमत की सीमा है?" if hindi else "Do you have a budget or price range in mind?",
             "Medium", r"(?!)")

    alerts: list[dict[str, Any]] = []
    additional_risk = 0
    amount = BUDGET_CONTEXT_RE.search(text)
    has_budget_currency = bool(
        amount and re.search(r"[₹$€£]|\b(?:INR|USD|EUR|GBP|rupees?|dollars?|euros?|pounds?)\b", amount.group(), re.I)
    )
    if amount and not has_budget_currency:
        alerts.append({
            "id": "currency-unclear", "level": "medium",
            "text": "बजट की मुद्रा स्पष्ट नहीं है।" if hindi else "The budget currency is unclear. Confirm INR, USD, or another currency.",
            "question": "यह बजट किस मुद्रा में है?" if hindi else "Which currency is this budget in?",
        })
        additional_risk += 1

    page_match = re.search(r"\b(\d{1,2})\s*(?:pages?|screens?)\b", text, re.I)
    if domain == "ecommerce" and page_match and int(page_match.group(1)) <= 2 and not re.search(
        r"\b(?:catalog(?:ue)? only|whatsapp[- ]only|without checkout)\b|सिर्फ़ कैटलॉग|केवल व्हाट्सऐप", text, re.I
    ):
        alerts.append({
            "id": "store-pages-conflict", "level": "high",
            "text": f"{page_match.group(1)} pages may not cover full shopping checkout." if not hindi else "कम पेज और पूरा शॉपिंग चेकआउट एक-दूसरे से मेल न खा सकते हैं।",
            "question": "Do you want a catalog/WhatsApp-order site or a full online store?" if not hindi else "सिर्फ़ कैटलॉग/WhatsApp ऑर्डर चाहिए या पूरा ऑनलाइन स्टोर?",
        })
        additional_risk += 2

    if re.search(r"\b(?:open[- ]source|images? (?:from|off|taken from) (?:the )?(?:internet|web|online))\b|इंटरनेट से (?:तस्वीर|फ़ोटो)", text, re.I) and not re.search(
        r"\b(?:commercial(?:ly)? licen[cs]e|royalty[- ]free|commercial use)\b|व्यावसायिक उपयोग की अनुमति", text, re.I
    ):
        alerts.append({
            "id": "asset-license", "level": "high",
            "text": "Images found online are not automatically licensed for commercial use." if not hindi else "इंटरनेट की तस्वीरों का व्यावसायिक उपयोग करने से पहले लाइसेंस जाँचें।",
            "question": "Will image licenses and commercial-use permissions be checked?" if not hindi else "क्या तस्वीरों के लाइसेंस और व्यावसायिक अनुमति जाँची जाएगी?",
        })
        additional_risk += 1

    unique_dates = {value for _, value in parsed_dates}
    if len(unique_dates) > 1:
        first_date = parsed_dates[0][1]
        second_match = next(match for match, value in parsed_dates if value != first_date)
        quoted_dates = [parsed_dates[0][0].group(), second_match.group()]
        alerts.append({
            "id": "conflicting-deadlines", "level": "high",
            "text": f"Conflicting dates were mentioned: {quoted_dates[0]} and {quoted_dates[1]}." if not hindi else f"दो अलग तारीखें मिलीं: {quoted_dates[0]} और {quoted_dates[1]}।",
            "question": "Which date is the actual deadline?" if not hindi else "इनमें से सही समय-सीमा कौन-सी है?",
        })
        additional_risk += 2

    for identifier, _, positive, negative, question in _find_contradictions(text):
        alerts.append({
            "id": identifier,
            "level": "high",
            "text": f"Conflicting requirements: “{positive.group()}” and “{negative.group()}”." if not hindi
            else f"ज़रूरतों में टकराव है: “{positive.group()}” और “{negative.group()}”。",
            "question": question if not hindi else "इन दोनों में से कौन-सी ज़रूरत लागू है?",
        })
        for spot_item in spots:
            if identifier == "login-conflict" and spot_item["id"] == "customer-accounts":
                spot_item["addressed"] = False
            if identifier == "payment-conflict" and spot_item["id"] == "payment-method":
                spot_item["addressed"] = False
        additional_risk += 2

    missing_count = sum(not spot["addressed"] for spot in spots)
    score = min(10, max(1, missing_count + additional_risk))
    risk_level = "high" if score >= 7 else "medium" if score >= 4 else "low"
    milestone_note = (
        "तारीख तय होने के बाद संपादन योग्य माइलस्टोन सुझाए जाएँगे।" if hindi
        else "Add a clear target date to get editable milestone suggestions."
    )
    milestones: list[dict[str, str]] = []
    if parsed_dates:
        deadline = parsed_dates[0][1]
        assert deadline is not None
        days = (deadline - datetime.now(timezone.utc).date()).days
        if days >= 7:
            titles = (
                ["दायरा और सामग्री पक्की करें", "पक्की सुविधाएँ तैयार करें", "क्लाइंट समीक्षा और अंतिम जाँच"]
                if hindi else
                ["Confirm scope and content", "Build confirmed features", "Client review and final checks"]
            )
            for title, fraction in zip(titles, (0.45, 0.76, 0.94), strict=True):
                milestone_date = datetime.now(timezone.utc).date() + timedelta(days=int(days * fraction))
                milestones.append({"title": title, "date": milestone_date.strftime("%d %b %Y")})
            milestone_note = "ये ड्राफ़्ट चरण हैं; तारीखें क्लाइंट के साथ जाँचें।" if hindi else "These are draft milestones; review dates with the client."
        elif days < 0:
            milestone_note = "बताई गई तारीख निकल चुकी है। नई तारीख तय करें।" if hindi else "The stated date has passed. Confirm a new target date."
        else:
            milestone_note = "समय-सीमा एक हफ़्ते से कम दूर है; व्यवहार्यता जाँचें।" if hindi else "The deadline is less than a week away; check feasibility."

    missing_titles = [spot["title"] for spot in spots if not spot["addressed"]][:6]
    if missing_titles:
        clause = (
            f"इन बातों को लिखित रूप से तय होने तक काम में शामिल न मानें: {'、'.join(missing_titles)}। यह ड्राफ़्ट कानूनी अनुबंध नहीं है。"
            if hindi else
            f"Treat these as out of scope until agreed in writing: {', '.join(missing_titles)}. This editable draft is not a legal contract."
        )
    else:
        clause = (
            "केवल ऊपर लिखे और क्लाइंट से पक्के किए गए काम को शामिल मानें। यह ड्राफ़्ट कानूनी अनुबंध नहीं है।"
            if hindi else
            "Include only the work listed above and confirmed with the client. This draft is not a legal contract."
        )
    return {
        "domain": domain,
        "domainLabel": labels[domain],
        "riskScore": score,
        "riskLevel": risk_level,
        "blindSpots": spots,
        "alerts": alerts,
        "milestones": milestones,
        "milestoneNote": milestone_note,
        "outOfScopeClause": clause,
    }


def _question(text: str, priority: str, category: Category) -> dict[str, str]:
    return {"text": text, "priority": priority, "category": category}


def _dedupe_questions(questions: list[dict[str, str]]) -> list[dict[str, str]]:
    unique: dict[str, dict[str, str]] = {}
    for question in questions:
        text = question["text"].strip()
        if not text:
            continue
        key = text.casefold()
        old = unique.get(key)
        if old is None or PRIORITY_ORDER[question["priority"]] < PRIORITY_ORDER[old["priority"]]:
            unique[key] = {**question, "text": text}
    return sorted(unique.values(), key=lambda item: PRIORITY_ORDER[item["priority"]])


def create_rule_review(
    text: str,
    language: Language = "en",
    mode: Mode = "fast",
) -> dict[str, Any]:
    original = text
    hindi = language == "hi"
    items: list[dict[str, Any]] = []
    seen_items: set[tuple[str, str, str | None, str]] = set()
    questions: list[dict[str, str]] = []
    sentence_boundaries = _sentence_boundaries(original)

    def add_item(item: dict[str, Any]) -> None:
        key = (item["category"], item["status"], item["quote"], item["title"])
        if key not in seen_items:
            seen_items.add(key)
            items.append(item)

    for pattern, category, priority, question_en, question_hi in VAGUE_RULES:
        for match in pattern.finditer(original):
            phrase = match.group()
            title = f"“{phrase}” को स्पष्ट करें" if hindi else f"Clarify “{phrase}”"
            explanation = (
                "इस शब्द के अलग-अलग अर्थ हो सकते हैं। क्लाइंट से खास अपेक्षा पूछें।"
                if hindi else "This term can mean different things. Confirm the specific expectation with the client."
            )
            add_item(_item(original, category, title, "unclear", phrase, match.start(), explanation))
            questions.append(_question(
                question_hi.format(term=phrase) if hindi else question_en.format(term=phrase),
                priority, category,
            ))

    deliverables = list(DELIVERABLE_RE.finditer(original))
    for match in deliverables:
        phrase = match.group()
        status = "unclear" if _is_uncertain_requirement(original, match.start(), match.end(), sentence_boundaries) else "confirmed"
        add_item(_item(
            original, "Deliverable", phrase[:1].upper() + phrase[1:], status, phrase, match.start(),
            "The deliverable is stated in the source." if status == "confirmed" else "The message asks about this; confirm the answer.",
        ))

    for pattern, category in FEATURE_PATTERNS:
        for match in pattern.finditer(original):
            phrase = match.group()
            status = "unclear" if _is_uncertain_requirement(original, match.start(), match.end(), sentence_boundaries) else "confirmed"
            add_item(_item(
                original, category, phrase[:1].upper() + phrase[1:], status, phrase, match.start(),
                "The feature is directly stated in the source." if status == "confirmed" else "This appears as a question; confirm the requirement.",
            ))

    for match in TECH_TERMS.finditer(original):
        phrase = match.group()
        if any(item["quote"] == phrase for item in items):
            continue
        status = "unclear" if _is_uncertain_requirement(original, match.start(), match.end(), sentence_boundaries) else "confirmed"
        add_item(_item(
            original, "Feature", "Technology mention: " + phrase, status, phrase, match.start(),
            "The technology is mentioned, but implementation details may need confirmation.",
        ))

    for match in RESPONSIBILITY_RE.finditer(original):
        phrase = match.group()
        status = "unclear" if _is_uncertain_requirement(original, match.start(), match.end(), sentence_boundaries) else "confirmed"
        add_item(_item(
            original, "Responsibility", "Responsibility: " + phrase[:80], status, phrase, match.start(),
            "The responsible party is stated in the source." if status == "confirmed" else "The responsibility is phrased as a question.",
        ))

    for match in DATE_RE.finditer(original):
        phrase = match.group()
        parsed_date = _date_value(phrase)
        numeric_date = re.fullmatch(r"(\d{1,2})[/-](\d{1,2})(?:[/-]\d{2,4})?", phrase)
        ambiguous_numeric = bool(
            numeric_date
            and int(numeric_date.group(1)) <= 12
            and int(numeric_date.group(2)) <= 12
            and numeric_date.group(1) != numeric_date.group(2)
        )
        status = (
            "unclear"
            if parsed_date is None or ambiguous_numeric
            or _is_uncertain_requirement(original, match.start(), match.end(), sentence_boundaries)
            else "confirmed"
        )
        if parsed_date is None:
            explanation = "This does not appear to be a valid calendar date; confirm it."
            questions.append(_question(
                "Could you confirm the correct calendar date?" if not hindi
                else "कृपया सही कैलेंडर तारीख की पुष्टि करें।",
                "High", "Timeline",
            ))
        elif ambiguous_numeric:
            explanation = "This numeric date could use either day/month or month/day order."
            questions.append(_question(
                "Is this date written as day/month or month/day?" if not hindi
                else "क्या यह तारीख दिन/महीना या महीना/दिन क्रम में है?",
                "High", "Timeline",
            ))
        else:
            explanation = (
                "The date is quoted from the source."
                if status == "confirmed"
                else "The date is being asked about; confirm it."
            )
        add_item(_item(
            original, "Timeline", ("तारीख: " if hindi else "Date: ") + phrase, status, phrase, match.start(),
            explanation,
        ))
    for match in COUNT_RE.finditer(original):
        phrase = match.group()
        status = "unclear" if _is_uncertain_requirement(original, match.start(), match.end(), sentence_boundaries) else "confirmed"
        add_item(_item(
            original, "Deliverable", ("संख्या: " if hindi else "Count: ") + phrase, status, phrase, match.start(),
            "The count is directly stated in the source." if status == "confirmed" else "The count is phrased as a question.",
        ))

    covered_numbers = sorted({
        match.span()
        for pattern in (DATE_RE, COUNT_RE, MONEY_RE, BUDGET_CONTEXT_RE)
        for match in pattern.finditer(original)
    })
    covered_index = 0
    for match in NUMBER_RE.finditer(original):
        while covered_index < len(covered_numbers) and covered_numbers[covered_index][1] <= match.start():
            covered_index += 1
        if (
            covered_index < len(covered_numbers)
            and covered_numbers[covered_index][0] <= match.start() < covered_numbers[covered_index][1]
        ):
            continue
        phrase = match.group()
        if sum(character.isdigit() for character in phrase) >= 7:
            continue
        status = "unclear" if _is_uncertain_requirement(original, match.start(), match.end()) else "confirmed"
        add_item(_item(
            original, "Planning", ("संख्या: " if hindi else "Number: ") + phrase,
            status, phrase, match.start(),
            "The number is directly stated in the source." if status == "confirmed"
            else "The number is uncertain or phrased as a question.",
        ))

    money_matches = list(MONEY_RE.finditer(original))
    money_matches.extend(match for match in BUDGET_CONTEXT_RE.finditer(original)
                         if not any(
                             existing.start() < match.end() and match.start() < existing.end()
                             for existing in money_matches
                         ))
    for match in sorted(money_matches, key=lambda value: value.start()):
        phrase = match.group()
        has_currency = bool(re.search(r"[₹$€£]|\b(?:INR|USD|EUR|GBP|rupees?|dollars?|euros?|pounds?)\b", phrase, re.I))
        status = "unclear" if not has_currency or _is_uncertain_requirement(
            original, match.start(), match.end(), sentence_boundaries
        ) else "confirmed"
        explanation = (
            "The amount is stated, but its currency is missing." if not hindi and not has_currency
            else "रकम बताई गई है, लेकिन मुद्रा स्पष्ट नहीं है।" if hindi and not has_currency
            else "The budget amount is quoted from the source." if not hindi
            else "बजट की रकम स्रोत से ली गई है।"
        )
        add_item(_item(
            original, "Planning", ("बजट: " if hindi else "Budget: ") + phrase, status, phrase, match.start(), explanation,
        ))
        if not has_currency:
            questions.append(_question(
                "यह रकम किस मुद्रा में है—INR, USD या कोई और?" if hindi
                else "Which currency is this amount in—INR, USD, or another currency?",
                "High", "Planning",
            ))

    domain = _find_domain(original)
    has_timeline = bool(DATE_RE.search(original) or any(
        pattern.search(original)
        for pattern, category, _, _, _ in VAGUE_RULES
        if category == "Timeline"
    ))
    has_budget = bool(BUDGET_CONTEXT_RE.search(original) or MONEY_RE.search(original))
    if not deliverables:
        add_item(_missing_item(
            "Deliverable",
            "पेज और ज़रूरी सुविधाएँ" if hindi else "Deliverables and must-have features",
            "अनुरोध में खास काम का नतीजा नहीं बताया गया।" if hindi else "The request does not clearly state what should be built.",
        ))
        questions.append(_question(
            "तैयार प्रोजेक्ट में क्या-क्या होना चाहिए?" if hindi else "What should the finished project include?",
            "High", "Deliverable",
        ))
    if not has_timeline:
        add_item(_missing_item(
            "Timeline", "समय-सीमा या शुरू करने की तारीख" if hindi else "Deadline or launch date",
            "अनुरोध में समय-सीमा नहीं मिली।" if hindi else "No deadline or launch date was found.",
        ))
        questions.append(_question(
            "इसे कब तक पूरा करना या शुरू करना है?" if hindi else "When should this be finished or ready to launch?",
            "High", "Timeline",
        ))
    if not has_budget:
        add_item(_missing_item(
            "Planning", "बजट या कीमत की सीमा" if hindi else "Budget or price range",
            "अनुरोध में बजट नहीं मिला।" if hindi else "No budget or price range was found.",
        ))
        questions.append(_question(
            "क्या आपके मन में कोई बजट या कीमत की सीमा है?" if hindi else "Do you have a budget or price range in mind?",
            "Medium", "Planning",
        ))
    if not RESPONSIBILITY_RE.search(original):
        add_item(_missing_item(
            "Responsibility", "सामग्री और एसेट कौन देगा?" if hindi else "Who provides content and assets?",
            "सामग्री और एसेट की ज़िम्मेदारी स्पष्ट नहीं है।" if hindi else "Content and asset ownership are not stated.",
        ))
        questions.append(_question(
            "टेक्स्ट, तस्वीरें और उत्पाद जानकारी कौन देगा?" if hindi else "Who will provide the text, images, and product details?",
            "Medium", "Responsibility",
        ))

    protection = _scope_protection(original, language)
    for spot in protection["blindSpots"]:
        if spot["addressed"]:
            continue
        category: Category = "Responsibility" if spot["id"] in {"product-content-rights", "copywriting"} else "Feature"
        add_item(_missing_item(
            category, spot["title"],
            spot["whyItMatters"],
        ))
        questions.append(_question(spot["question"], spot["priority"], category))
    for alert in protection["alerts"]:
        if alert.get("question"):
            questions.append(_question(alert["question"], "High" if alert["level"] == "high" else "Medium", "Planning"))

    for identifier, category, positive, negative, question in _find_contradictions(original):
        for item in items:
            start = item.get("_start_py")
            end = item.get("_end_py")
            if start is not None and end is not None and (
                start < positive.end() and positive.start() < end
                or start < negative.end() and negative.start() < end
            ):
                item["status"] = "unclear"
                item["explanation"] = "Conflicting statements were found; ask which requirement applies."
        for match in (positive, negative):
            add_item(_item(
                original, category,
                ("ज़रूरतों में टकराव: " if hindi else "Conflicting requirement: ") + match.group(),
                "unclear", match.group(), match.start(),
                "Conflicting statements were found; ask which requirement applies.",
            ))
        questions.append(_question(
            "इन दोनों में से कौन-सी ज़रूरत लागू है?" if hindi else question,
            "High", category,
        ))

    parsed_date_values = {
        value for match in DATE_RE.finditer(original)
        if (value := _date_value(match.group())) is not None
    }
    if len(parsed_date_values) > 1:
        for match in DATE_RE.finditer(original):
            for item in items:
                if item["category"] == "Timeline" and item["quote"] == match.group():
                    item["status"] = "unclear"
                    item["explanation"] = "Conflicting dates were stated; ask which one applies."

    for index, item in enumerate(items, start=1):
        item["id"] = f"{item['category'].lower()}-{index}"
        item.pop("_start_py", None)
        item.pop("_end_py", None)

    labels = {
        "en": {"Deliverable": "Deliverable", "Feature": "Feature", "Timeline": "Timeline",
               "Design": "Design", "Responsibility": "Responsibility", "Planning": "Planning"},
        "hi": {"Deliverable": "काम का नतीजा", "Feature": "सुविधा", "Timeline": "समय-सीमा",
               "Design": "डिज़ाइन", "Responsibility": "ज़िम्मेदारी", "Planning": "योजना"},
    }["hi" if hindi else "en"]
    checklist = [
        (f"✓  {labels[item['category']]}: “{item['quote']}”"
         if item["status"] == "confirmed" and item["quoteVerified"]
         else f"□  {labels[item['category']]}: {item['title']} — {'पुष्टि बाकी' if hindi else 'To be confirmed'}")
        for item in items
    ]
    confirmed = [
        f"• {labels[item['category']]}: “{item['quote']}”"
        for item in items
        if item["status"] == "confirmed" and item["quoteVerified"] and item["quote"]
    ]
    unresolved = [
        f"• {item['title']}: {'पुष्टि बाकी' if hindi else 'To be confirmed'}"
        for item in items if item["status"] != "confirmed"
    ]
    brief = "\n".join([
        "अनुरोध से पक्की बातें:" if hindi else "Confirmed from the request:",
        *(confirmed or ["• अभी कोई ज़रूरत पक्की नहीं हुई है।" if hindi else "• No requirements are confirmed yet."]),
        "",
        "जिन्हें स्पष्ट करना है:" if hindi else "Still to clarify:",
        *(unresolved or ["• कोई खुला बिंदु नहीं मिला।" if hindi else "• No unresolved items identified."]),
        "",
        "यह ड्राफ़्ट केवल सत्यापित उद्धरणों पर आधारित है।" if hindi
        else "This draft is grounded only in verified excerpts from the request.",
    ])
    blind_questions = [
        _question(spot["question"], spot["priority"], "Feature")
        for spot in protection["blindSpots"] if not spot["addressed"]
    ]
    result: dict[str, Any] = {
        "original": original,
        "items": items,
        "questions": _dedupe_questions(questions + blind_questions),
        "checklist": checklist,
        "brief": brief,
        "language": language,
        "mode": mode,
        "fallback": False,
        "scopeProtection": protection,
    }
    return result
