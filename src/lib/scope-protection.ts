import type { AppLanguage } from "@/lib/messages";
import type { ReviewQuestion, ScopeAlert, ScopeBlindSpot, ScopeMilestone, ScopeProtection } from "@/lib/review";

type Domain = ScopeProtection["domain"];

const monthNumbers: Record<string, number> = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3,
  may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7, sep: 8,
  sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11,
  december: 11,
};

function detectDomain(original: string): Domain {
  if (/\b(?:e[- ]?commerce|shopping (?:app|website|webapp|site)|online (?:store|shop)|(?:shoe|clothing|product) store|sell(?:ing)? online)\b|ऑनलाइन दुकान|शॉपिंग (?:ऐप|वेबसाइट)|बेकरी|केक|ऑर्डर|दुकान|शॉप/i.test(original)) {
    return "ecommerce";
  }
  if (/\b(?:portfolio|landing page|brochure site|personal website|business landing page)\b|पोर्टफोलियो|लैंडिंग पेज/i.test(original)) {
    return "portfolio";
  }
  if (/\b(?:mobile app|android app|ios app|iphone app|play store|app store)\b|मोबाइल ऐप|एंड्रॉइड ऐप|आईओएस ऐप/i.test(original)) {
    return "mobile";
  }
  return "general";
}

function detectDeadline(original: string): Date | null {
  const monthDate = original.match(
    /\b(\d{1,2})\s*(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s*,?\s*(\d{2,4}))?\b/i,
  );
  const namedMonthDate = original.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:\s*,?\s*(\d{2,4}))?\b/i,
  );
  const numericDate = original.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/);

  let day: number;
  let month: number;
  let year: number | undefined;
  if (monthDate) {
    day = Number(monthDate[1]);
    month = monthNumbers[monthDate[2].toLowerCase()];
    year = monthDate[3] ? Number(monthDate[3]) : undefined;
  } else if (namedMonthDate) {
    month = monthNumbers[namedMonthDate[1].toLowerCase()];
    day = Number(namedMonthDate[2]);
    year = namedMonthDate[3] ? Number(namedMonthDate[3]) : undefined;
  } else if (numericDate) {
    day = Number(numericDate[1]);
    month = Number(numericDate[2]) - 1;
    year = numericDate[3] ? Number(numericDate[3]) : undefined;
  } else {
    return null;
  }

  if (year !== undefined && year < 100) year += 2000;
  const now = new Date();
  let deadline = new Date(year ?? now.getFullYear(), month, day, 12);
  if (
    deadline.getDate() !== day ||
    deadline.getMonth() !== month ||
    (year !== undefined && deadline.getFullYear() !== year)
  ) {
    return null;
  }
  if (year === undefined && deadline.getTime() < now.getTime()) {
    deadline = new Date(now.getFullYear() + 1, month, day, 12);
  }
  return deadline;
}

function makeSpot(
  id: string,
  title: string,
  whyItMatters: string,
  question: string,
  priority: ScopeBlindSpot["priority"],
  addressed: boolean,
  options?: string[],
): ScopeBlindSpot {
  return { id, title, whyItMatters, question, priority, addressed, options };
}

function findBlindSpots(domain: Domain, original: string, language: AppLanguage): ScopeBlindSpot[] {
  const hindi = language === "hi";
  if (domain === "ecommerce") {
    return [
      makeSpot(
        "payment-method",
        hindi ? "भुगतान का तरीका" : "Payment method or gateway",
        hindi ? "भुगतान का तरीका तय न होने पर checkout का दायरा और लागत बदल सकते हैं।" : "The checkout scope and cost depend on the chosen payment method.",
        hindi ? "कौन-से भुगतान विकल्प चाहिए—UPI, कार्ड, Razorpay, COD या कुछ और?" : "Which payment options should be supported—UPI, cards, Razorpay, COD, or something else?",
        "High",
        /\b(?:razorpay|stripe|paypal|payment gateway|payment provider|upi|cash on delivery|\bCOD\b|पेमेंट गेटवे|भुगतान गेटवे|यूपीआई|कैश ऑन डिलीवरी)\b/i.test(original),
        hindi
          ? ["UPI", "कार्ड", "कैश ऑन डिलीवरी (COD)", "Razorpay", "अभी तय नहीं", "अन्य"]
          : ["UPI", "Cards", "Cash on delivery (COD)", "Razorpay", "Not decided yet", "Other"],
      ),
      makeSpot(
        "customer-accounts",
        hindi ? "ग्राहक लॉगिन" : "Customer login and accounts",
        hindi ? "लॉगिन से ऑर्डर इतिहास और ग्राहक डेटा की ज़रूरत पड़ सकती है।" : "Accounts can add order history and customer-data requirements.",
        hindi ? "क्या ग्राहकों को अकाउंट बनाना या लॉगिन करना होगा?" : "Should customers create accounts or log in?",
        "Medium",
        /\b(?:log ?in|sign ?up|customer account|user account|authentication|guest checkout)\b|लॉग ?इन|साइन ?अप|ग्राहक अकाउंट/i.test(original),
      ),
      makeSpot(
        "inventory-admin",
        hindi ? "उत्पाद और स्टॉक मैनेज करने का तरीका" : "Product and inventory management",
        hindi ? "क्लाइंट को उत्पाद, कीमत और स्टॉक अपडेट करने का तरीका चाहिए हो सकता है।" : "The store owner may need a way to update products, prices, and stock.",
        hindi ? "उत्पाद और स्टॉक कौन अपडेट करेगा? क्या एडमिन पैनल चाहिए?" : "Who will update products and stock? Is an admin panel needed?",
        "High",
        /\b(?:admin panel|dashboard|manage products|inventory management|stock control|product management)\b|एडमिन पैनल|इन्वेंटरी|स्टॉक मैनेज/i.test(original),
      ),
      makeSpot(
        "shipping-returns",
        hindi ? "डिलीवरी और वापसी के नियम" : "Shipping, delivery, and returns",
        hindi ? "डिलीवरी क्षेत्र, शुल्क और वापसी की शर्तें ऑर्डर प्रक्रिया को प्रभावित करती हैं।" : "Delivery areas, fees, and return rules shape the order flow.",
        hindi ? "डिलीवरी कहाँ होगी और COD या वापसी की क्या शर्तें होंगी?" : "Where will you deliver, and what are the COD and return rules?",
        "High",
        /\b(?:shipping|delivery|courier|cash on delivery|\bCOD\b|return policy|delivery area)\b|डिलीवरी|शिपिंग|कूरियर|वापसी नीति/i.test(original),
      ),
      makeSpot(
        "product-content-rights",
        hindi ? "उत्पाद जानकारी और तस्वीरों के अधिकार" : "Product data and image rights",
        hindi ? "ऑनलाइन मिली तस्वीरों या कॉपी की अनुमति अपने-आप व्यावसायिक उपयोग के लिए नहीं होती।" : "Images or copy found online are not automatically licensed for commercial use.",
        hindi ? "उत्पाद की कीमत, साइज़, विवरण और व्यावसायिक उपयोग की अनुमति वाली तस्वीरें कौन देगा?" : "Who provides product prices, sizes, descriptions, and commercially licensed images?",
        "High",
        /\b(?:product (?:data|details|descriptions?|prices?|sizes?)|catalogue|catalog|commercial(?:ly)? licen[cs]e|owned by|provided by client|client provides)\b|उत्पाद (?:विवरण|कीमत|साइज़)|व्यावसायिक अनुमति/i.test(original),
      ),
    ];
  }
  if (domain === "portfolio") {
    return [
      makeSpot("copywriting", hindi ? "लिखित सामग्री" : "Copywriting and content", hindi ? "पेज का टेक्स्ट और परिचय किसे तैयार करना है, यह तय होना चाहिए।" : "It should be clear who writes the page copy and bio.", hindi ? "पेज का टेक्स्ट, परिचय और सेवाओं की जानकारी कौन देगा?" : "Who will provide the page copy, bio, and service descriptions?", "Medium", /\b(?:copywriting|website copy|content provided|write the copy|client provides content|bio provided)\b|लिखित सामग्री|कंटेंट देगा/i.test(original)),
      makeSpot("seo-analytics", hindi ? "SEO और विज़िटर आँकड़े" : "SEO and analytics", hindi ? "खोज में दिखने और विज़िटर मापने की ज़रूरत पहले तय करें।" : "Search visibility and visitor measurement should be agreed upfront.", hindi ? "क्या SEO सेटअप या वेबसाइट विज़िटर के आँकड़े चाहिए?" : "Do you need SEO setup or website visitor analytics?", "Low", /\b(?:SEO|search engine|analytics|google analytics|search console)\b/i.test(original)),
      makeSpot("form-routing", hindi ? "फ़ॉर्म के जवाब कहाँ जाएँगे" : "Contact form email routing", hindi ? "फ़ॉर्म से आए संदेश सही व्यक्ति तक पहुँचने चाहिए।" : "Form submissions need to reach the right inbox.", hindi ? "फ़ॉर्म का संदेश किस ईमेल पते पर पहुँचना चाहिए?" : "Which email address should receive form submissions?", "High", /\b(?:contact form|email form|send.*email|email.*form|form.*(?:inbox|email)|contact email)\b|संपर्क फ़ॉर्म|ईमेल पते/i.test(original)),
      makeSpot("mobile-layout", hindi ? "मोबाइल पर लेआउट" : "Mobile responsiveness", hindi ? "अधिकतर लोग साइट फ़ोन पर देख सकते हैं।" : "Many visitors may view the site on a phone.", hindi ? "क्या मोबाइल और टैबलेट के लिए अलग से जाँच और लेआउट चाहिए?" : "Should the layout be checked and optimized for phones and tablets?", "Medium", /\b(?:responsive|mobile[- ]friendly|phone layout|tablet layout)\b|मोबाइल (?:लेआउट|फ्रेंडली)|फ़ोन पर/i.test(original)),
    ];
  }
  if (domain === "mobile") {
    return [
      makeSpot("platforms", hindi ? "iOS और Android प्लेटफ़ॉर्म" : "iOS and Android platforms", hindi ? "हर प्लेटफ़ॉर्म पर बनाना और जाँचना अलग काम हो सकता है।" : "Each platform can require separate implementation and testing.", hindi ? "ऐप iPhone, Android या दोनों के लिए चाहिए?" : "Should the app support iPhone, Android, or both?", "High", /\b(?:ios|iphone|android|both platforms)\b|आईओएस|एंड्रॉइड/i.test(original)),
      makeSpot("developer-accounts", hindi ? "ऐप स्टोर डेवलपर अकाउंट" : "App Store developer accounts", hindi ? "ऐप प्रकाशित करने के लिए मालिक के डेवलपर अकाउंट और मंज़ूरी चाहिए।" : "Publishing requires owner-controlled developer accounts and store approval.", hindi ? "क्या आपके पास Apple और Google के डेवलपर अकाउंट हैं?" : "Do you have Apple and Google developer accounts?", "Medium", /\b(?:developer account|app store account|play console|apple developer|google play console)\b|डेवलपर अकाउंट/i.test(original)),
      makeSpot("backend-hosting", hindi ? "बैकएंड और होस्टिंग" : "Backend and hosting", hindi ? "लॉगिन, डेटा और नोटिफ़िकेशन जैसी सुविधाओं के लिए सर्वर लग सकता है।" : "Accounts, data, and notifications may require a backend server.", hindi ? "क्या ऐप को सर्वर या ऑनलाइन डेटाबेस से जुड़ना होगा?" : "Will the app need a server or online database?", "High", /\b(?:backend|back-end|server|hosting|database|cloud)\b|बैकएंड|सर्वर|होस्टिंग|डेटाबेस/i.test(original)),
    ];
  }
  return [];
}

function buildMilestones(deadline: Date | null, language: AppLanguage): {
  milestones: ScopeMilestone[];
  note: string;
} {
  if (!deadline) {
    return {
      milestones: [],
      note: language === "hi"
        ? "तारीख तय होने के बाद ही संपादन योग्य माइलस्टोन सुझाए जाएँगे।"
        : "Add a clear target date to get editable milestone suggestions.",
    };
  }

  const now = new Date();
  const days = Math.ceil((deadline.getTime() - now.getTime()) / 86_400_000);
  if (days < 0) {
    return {
      milestones: [],
      note: language === "hi"
        ? "बताई गई तारीख निकल चुकी है। नई समय-सीमा क्लाइंट से पक्की करें।"
        : "The stated date has passed. Confirm a new target date with the client.",
    };
  }
  if (days < 7) {
    return {
      milestones: [],
      note: language === "hi"
        ? "समय-सीमा एक हफ़्ते से कम दूर है; चरण सुझाने से पहले काम की व्यवहार्यता जाँचें।"
        : "The deadline is less than a week away; check feasibility before setting milestones.",
    };
  }

  const labels = language === "hi"
    ? ["दायरा और सामग्री पक्की करें", "पक्की सुविधाएँ तैयार करें", "क्लाइंट समीक्षा और अंतिम जाँच"]
    : ["Confirm scope and content", "Build confirmed features", "Client review and final checks"];
  const dates = [0.45, 0.76, 0.94].map((fraction) => {
    const date = new Date(now);
    date.setDate(now.getDate() + Math.floor(days * fraction));
    return new Intl.DateTimeFormat(language === "hi" ? "hi-IN" : "en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(date);
  });
  return {
    milestones: labels.map((title, index) => ({ title, date: dates[index] })),
    note: language === "hi"
      ? "ये अनुमानित ड्राफ़्ट चरण हैं—क्लाइंट और टीम के साथ तारीखें जाँचकर बदलें।"
      : "These are rough draft milestones. Review dates with the client and delivery team.",
  };
}

export function createScopeProtection(original: string, language: AppLanguage): ScopeProtection {
  const hindi = language === "hi";
  const domain = detectDomain(original);
  const domainLabels: Record<Domain, string> = hindi
    ? {
        ecommerce: "ई-कॉमर्स / ऑनलाइन स्टोर",
        portfolio: "पोर्टफोलियो / लैंडिंग पेज",
        mobile: "मोबाइल ऐप",
        general: "सामान्य प्रोजेक्ट",
      }
    : {
        ecommerce: "E-commerce / online store",
        portfolio: "Portfolio / landing page",
        mobile: "Mobile app",
        general: "General project",
      };
  const blindSpots = findBlindSpots(domain, original, language);
  const alerts: ScopeAlert[] = [];
  let additionalRisk = 0;

  const amountMentioned = /\b(?:budget|cost|price|बजट|कीमत|मूल्य)\b[\s\S]{0,16}\b\d+(?:[,.]\d+)*(?:\s?k)?\b/i.test(original);
  const currencySpecified = /₹|\$|€|£|\b(?:INR|USD|EUR|GBP|rupees?|रुपये|रुपया|डॉलर)\b/i.test(original);
  if (amountMentioned && !currencySpecified) {
    alerts.push({
      id: "currency-unclear",
      level: "medium",
      text: hindi
        ? "बजट की मुद्रा स्पष्ट नहीं है। रकम की पुष्टि INR, USD या किसी दूसरी मुद्रा में करें।"
        : "The budget currency is unclear. Confirm whether the amount is INR, USD, or another currency.",
      question: hindi
        ? "यह बजट किस मुद्रा में है—INR, USD या कोई और?"
        : "Which currency is this budget in—INR, USD, or another currency?",
    });
    additionalRisk += 1;
  }

  const pageCountMatch = original.match(/\b(\d{1,2})\s*(?:pages?|screens?)\b/i);
  if (domain === "ecommerce" && pageCountMatch && Number(pageCountMatch[1]) <= 2 && !/\b(?:catalog(?:ue)? only|whatsapp[- ]only|without checkout)\b|सिर्फ़ कैटलॉग|केवल व्हाट्सऐप/i.test(original)) {
    alerts.push({
      id: "store-pages-conflict",
      level: "high",
      text: hindi
        ? `${pageCountMatch[1]} पेज और पूरा शॉपिंग चेकआउट एक-दूसरे से मेल न खा सकते हैं। स्पष्ट करें कि सिर्फ़ कैटलॉग/WhatsApp ऑर्डर चाहिए या पूरा ऑनलाइन स्टोर।`
        : `${pageCountMatch[1]} pages may not cover a full shopping checkout. Clarify whether this is a catalog/WhatsApp-order site or a full online store.`,
      question: hindi
        ? "क्या आपको सिर्फ़ कैटलॉग/WhatsApp ऑर्डर चाहिए या पूरा ऑनलाइन स्टोर?"
        : "Do you want a catalog/WhatsApp-order site or a full online store?",
    });
    additionalRisk += 2;
  }

  if (/\bopen[- ]source\b|\b(?:images?|photos?)\s+(?:from|off|taken from)\s+(?:the\s+)?(?:internet|web|online)\b|ओपन सोर्स|इंटरनेट से (?:तस्वीर|फ़ोटो)/i.test(original) && !/\bcommercial(?:ly)? licen[cs]e|royalty[- ]free|commercial use|व्यावसायिक उपयोग की अनुमति/i.test(original)) {
    alerts.push({
      id: "asset-license",
      level: "high",
      text: hindi
        ? "इंटरनेट पर उपलब्ध तस्वीरों का व्यावसायिक उपयोग अपने-आप सुरक्षित नहीं होता। हर तस्वीर की लाइसेंस और उपयोग की अनुमति जाँचें।"
        : "Images found online are not automatically safe for commercial use. Check each image's license and usage rights.",
      question: hindi
        ? "क्या सभी तस्वीरों के व्यावसायिक उपयोग की अनुमति और लाइसेंस जाँचे जाएँगे?"
        : "Will the commercial-use permissions and licenses for all images be checked?",
    });
    additionalRisk += 1;
  }

  const deadline = detectDeadline(original);
  const deadlineWords = /\b(?:deadline|due date|launch date|deliver by|finish by|asap|within \d+ days?)\b|समय[- ]सीमा|डेडलाइन/i.test(original);
  if (deadline && deadline.getTime() < Date.now()) {
    alerts.push({
      id: "deadline-passed",
      level: "high",
      text: hindi ? "बताई गई समय-सीमा निकल चुकी है। नई तारीख और प्राथमिकताएँ पक्की करें।" : "The stated deadline has passed. Confirm a new date and priorities.",
      question: hindi ? "क्या हम नई समय-सीमा और प्राथमिकताएँ तय करें?" : "Can we agree on a new deadline and priorities?",
    });
    additionalRisk += 2;
  } else if (!deadline && !deadlineWords) {
    blindSpots.push(makeSpot(
      "general-deadline",
      hindi ? "समय-सीमा" : "Deadline",
      hindi ? "समय-सीमा से काम और प्राथमिकताएँ तय होती हैं।" : "The target date affects delivery and priorities.",
      hindi ? "किस तारीख तक काम पूरा होना चाहिए?" : "By what date should the work be completed?",
      "High",
      false,
    ));
  }

  const budgetSpecified = /\b(?:budget|price range|cost limit|बजट|कीमत की सीमा)\b|[$₹€£]\s?\d/i.test(original);
  if (!budgetSpecified) {
    blindSpots.push(makeSpot(
      "general-budget",
      hindi ? "बजट" : "Budget",
      hindi ? "बजट से प्राथमिकताएँ और काम का दायरा तय करने में मदद मिलती है।" : "A budget helps set priorities and a realistic scope.",
      hindi ? "क्या आपके मन में कोई बजट या कीमत की सीमा है?" : "Do you have a budget or price range in mind?",
      "Medium",
      false,
    ));
  }

  const missingCount = blindSpots.filter((spot) => !spot.addressed).length;
  const riskScore = Math.min(10, Math.max(1, missingCount + additionalRisk));
  const riskLevel = riskScore >= 7 ? "high" : riskScore >= 4 ? "medium" : "low";
  const { milestones, note: milestoneNote } = buildMilestones(deadline, language);
  const missingTitles = blindSpots
    .filter((spot) => !spot.addressed)
    .slice(0, 6)
    .map((spot) => spot.title);
  const outOfScopeClause = missingTitles.length
    ? hindi
      ? `गलतफ़हमी से बचने के लिए, इन बातों को लिखित रूप से तय होने तक काम में शामिल न मानें: ${missingTitles.join("、")}। यह संपादन योग्य ड्राफ़्ट है, कानूनी अनुबंध नहीं।`
      : `To avoid misunderstandings, treat these as out of scope until agreed in writing: ${missingTitles.join(", ")}. This editable draft is not a legal contract.`
    : hindi
      ? "केवल ऊपर लिखे और क्लाइंट से पक्के किए गए काम को शामिल मानें। बदलाव और अतिरिक्त काम की कीमत अलग से तय करें। यह ड्राफ़्ट कानूनी अनुबंध नहीं है।"
      : "Include only the work listed above and confirmed with the client. Agree separately on changes and additional work. This draft is not a legal contract.";

  return {
    domain,
    domainLabel: domainLabels[domain],
    riskScore,
    riskLevel,
    blindSpots,
    alerts,
    milestones,
    milestoneNote,
    outOfScopeClause,
  };
}

export function getScopeQuestions(protection: ScopeProtection): ReviewQuestion[] {
  const questions = [
    ...protection.blindSpots
      .filter((spot) => !spot.addressed)
      .map((spot) => ({ priority: spot.priority, text: spot.question })),
    ...protection.alerts
      .filter((alert): alert is ScopeAlert & { question: string } => Boolean(alert.question))
      .map((alert) => ({
        priority: alert.level === "high" ? "High" as const : "Medium" as const,
        text: alert.question,
      })),
  ];
  const unique = new Map<string, ReviewQuestion>();
  for (const question of questions) {
    const key = question.text.trim().toLocaleLowerCase();
    if (key && !unique.has(key)) unique.set(key, question);
  }
  return Array.from(unique.values());
}
