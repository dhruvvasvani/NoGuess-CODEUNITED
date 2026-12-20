import { dedupeQuestions, type ReviewItem, type ReviewResult } from "@/lib/review";
import type { AppLanguage } from "@/lib/messages";
import { createScopeProtection, getScopeQuestions } from "@/lib/scope-protection";

type VagueRule = {
  pattern: RegExp;
  category: ReviewItem["category"];
  question: (phrase: string, language: AppLanguage) => string;
  title: (phrase: string, language: AppLanguage) => string;
  priority: "High" | "Medium" | "Low";
};

const vagueRules: VagueRule[] = [
  {
    pattern: /\bmodern\b/i,
    category: "Design",
    question: (_phrase, language) => language === "hi"
      ? "“आधुनिक” डिज़ाइन से आपका क्या मतलब है? क्या कोई उदाहरण साझा कर सकते हैं?"
      : "Could you share an example or reference for the style you mean by “modern”?",
    title: (phrase, language) => language === "hi" ? `“${phrase}” को स्पष्ट करें` : `Clarify “${phrase}”`,
    priority: "Medium",
  },
  {
    pattern: /\bsimple\b/i,
    category: "Design",
    question: (_phrase, language) => language === "hi"
      ? "किस चीज़ को सरल रखना है—डिज़ाइन, इस्तेमाल के चरण या सुविधाएँ?"
      : "What should feel simple: the design, the steps, or the features?",
    title: (phrase, language) => language === "hi" ? `“${phrase}” को स्पष्ट करें` : `Clarify “${phrase}”`,
    priority: "Medium",
  },
  {
    pattern: /\bclean\b/i,
    category: "Design",
    question: (_phrase, language) => language === "hi"
      ? "आपके लिए साफ़-सुथरा नतीजा कैसा दिखना चाहिए?"
      : "Could you describe what a “clean” result should look like to you?",
    title: (phrase, language) => language === "hi" ? `“${phrase}” को स्पष्ट करें` : `Clarify “${phrase}”`,
    priority: "Low",
  },
  {
    pattern: /\b(?:beautiful|attractive|nice|professional)\b/i,
    category: "Design",
    question: (phrase, language) => language === "hi"
      ? `आपके मन में ${phrase.toLowerCase()} लुक का क्या उदाहरण है?`
      : `Could you share an example of the ${phrase.toLowerCase()} look you have in mind?`,
    title: (phrase, language) => language === "hi" ? `“${phrase}” को स्पष्ट करें` : `Clarify “${phrase}”`,
    priority: "Low",
  },
  {
    pattern: /\b(?:user[ -]friendly|easy(?: to use)?|intuitive)\b/i,
    category: "Feature",
    question: (_phrase, language) => language === "hi"
      ? "लोगों के लिए कौन-सा काम आसान होना चाहिए?"
      : "What should be especially easy for people to do?",
    title: (phrase, language) => language === "hi" ? `“${phrase}” को स्पष्ट करें` : `Clarify “${phrase}”`,
    priority: "Medium",
  },
  {
    pattern: /\b(?:quickly|soon|fast|urgent|ASAP|as soon as possible)\b/i,
    category: "Timeline",
    question: (_phrase, language) => language === "hi"
      ? "इसे कब तक पूरा करना या शुरू करना है?"
      : "What date do you need this completed or ready to launch?",
    title: (phrase, language) => language === "hi" ? `“${phrase}” को स्पष्ट करें` : `Clarify “${phrase}”`,
    priority: "High",
  },
];

const budgetMention = /\b(?:budget|price range|spend(?:ing)?|cost(?:s| limit)?|afford|how much)\b|[$€£]\s?\d|\b\d+(?:,\d{3})*(?:\.\d+)?\s?(?:USD|dollars?|euros?|pounds?)\b/i;
const deadlineMention = /\b(?:deadline|due date|launch date|delivery date|finish date|deliver by|launch by|ASAP|as soon as possible)\b|\b(?:in|within)\s+\d+\s+(?:business\s+)?(?:days?|weeks?|months?)\b|\b(?:by|before)\s+(?:\d{1,2}[/-]\d{1,2}|\w{3,9}\s+\d{1,2})\b/i;
const scopeMention = /\b(?:pages?|screens?|features?|functions?|functionality|include|must[- ]have|booking|checkout|payments?|contact form|gallery|login|dashboard|catalog(?:ue)?|store|sections?)\b/i;

function makeMissingItem(
  id: string,
  category: ReviewItem["category"],
  title: string,
  explanation: string,
): ReviewItem {
  return {
    id,
    category,
    title,
    status: "missing",
    quote: null,
    start: null,
    end: null,
    quoteVerified: false,
    explanation,
  };
}

export function scanVagueTerms(original: string, language: AppLanguage = "en"): {
  items: ReviewItem[];
  questions: ReviewResult["questions"];
} {
  const matches: Array<{
    start: number;
    end: number;
    quote: string;
    rule: VagueRule;
  }> = [];

  for (const rule of vagueRules) {
    const pattern = new RegExp(rule.pattern.source, "gi");
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(original)) !== null) {
      matches.push({
        start: match.index,
        end: match.index + match[0].length,
        quote: match[0],
        rule,
      });
    }
  }

  matches.sort((a, b) => a.start - b.start || a.end - b.end);
  const items = matches.map(({ start, end, quote, rule }, index): ReviewItem => ({
    id: `rule-vague-${index + 1}`,
    category: rule.category,
    title: rule.title(quote, language),
    status: "unclear",
    quote,
    start,
    end,
    quoteVerified: true,
    explanation: language === "hi"
      ? "इस शब्द के अलग-अलग अर्थ हो सकते हैं। क्लाइंट से इसकी खास अपेक्षा पूछें।"
      : "This word can mean different things. Confirm the specific expectation with the client.",
  }));
  const questions = matches.map(({ quote, rule }) => ({
    priority: rule.priority,
    text: rule.question(quote, language),
    category: rule.category,
  }));

  return { items, questions };
}

export function createRuleFallback(original: string, language: AppLanguage = "en"): ReviewResult {
  const vague = scanVagueTerms(original, language);
  const items = [...vague.items];
  const missingQuestions: ReviewResult["questions"] = [];

  if (!scopeMention.test(original)) {
    items.push(makeMissingItem(
      "rule-missing-scope",
      "Deliverable",
      language === "hi" ? "पेज और ज़रूरी सुविधाएँ" : "Pages and must-have features",
      language === "hi"
        ? "अनुरोध में खास पेज, सुविधाएँ या काम के नतीजे नहीं बताए गए हैं।"
        : "The request does not list specific pages, features, or deliverables.",
    ));
    missingQuestions.push({
      priority: "High",
      text: language === "hi" ? "तैयार प्रोजेक्ट में क्या-क्या होना चाहिए?" : "What should the finished project include?",
      category: "Deliverable",
    });
  }
  if (!deadlineMention.test(original)) {
    items.push(makeMissingItem(
      "rule-missing-deadline",
      "Timeline",
      language === "hi" ? "समय-सीमा या शुरू करने की तारीख" : "Deadline or launch date",
      language === "hi"
        ? "अनुरोध में कोई समय-सीमा या शुरू करने की तारीख नहीं मिली।"
        : "No deadline or launch date was found in the request.",
    ));
    missingQuestions.push({
      priority: "High",
      text: language === "hi" ? "इसे कब तक पूरा करना या शुरू करना है?" : "When do you need this finished or ready to launch?",
      category: "Timeline",
    });
  }
  if (!budgetMention.test(original)) {
    items.push(makeMissingItem(
      "rule-missing-budget",
      "Planning",
      language === "hi" ? "बजट या कीमत की सीमा" : "Budget or price range",
      language === "hi"
        ? "अनुरोध में बजट या कीमत की सीमा नहीं मिली।"
        : "No budget or price range was found in the request.",
    ));
    missingQuestions.push({
      priority: "Medium",
      text: language === "hi" ? "क्या आपके मन में कोई बजट या कीमत की सीमा है?" : "Do you have a budget or price range in mind?",
      category: "Planning",
    });
  }

  const scopeProtection = createScopeProtection(original, language);
  const questions = dedupeQuestions([
    ...vague.questions,
    ...missingQuestions,
    ...getScopeQuestions(scopeProtection),
  ]);
  const priorityOrder = { High: 0, Medium: 1, Low: 2 };
  questions.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);

  const categoryLabels: Record<ReviewItem["category"], string> = language === "hi"
    ? {
        Deliverable: "काम का नतीजा",
        Feature: "सुविधा",
        Timeline: "समय-सीमा",
        Design: "डिज़ाइन",
        Responsibility: "ज़िम्मेदारी",
        Planning: "योजना",
      }
    : {
        Deliverable: "Deliverable",
        Feature: "Feature",
        Timeline: "Timeline",
        Design: "Design",
        Responsibility: "Responsibility",
        Planning: "Planning",
      };
  const checklist = items.map((item) =>
    item.status === "confirmed" && item.quote
      ? `✓  ${categoryLabels[item.category]}: “${item.quote}”`
      : `□  ${categoryLabels[item.category]}: ${item.title} — ${language === "hi" ? "पुष्टि बाकी" : "To be confirmed"}`,
  );
  const unresolved = items.map((item) => `• ${item.title}: ${language === "hi" ? "पुष्टि बाकी" : "To be confirmed"}`);
  const brief = [
    language === "hi" ? "अनुरोध से पक्की बातें:" : "Confirmed from the request:",
    language === "hi"
      ? "• नियमों की सीमित जाँच में अभी कोई बात पक्की नहीं हुई।"
      : "• No requirements are confirmed yet by the rule-only scan.",
    "",
    language === "hi" ? "जिन्हें स्पष्ट करना है:" : "Still to clarify:",
    ...(unresolved.length
      ? unresolved
      : [language === "hi" ? "• कोई नियम मेल नहीं मिला; अनुरोध खुद जाँचें।" : "• No rule matches found; review the request manually."]),
    "",
    language === "hi"
      ? "यह स्थानीय नियम-जाँच कुछ जाने-पहचाने अस्पष्ट शब्दों और बुनियादी छूटी बातों तक सीमित है। क्लाइंट से पुष्टि करें।"
      : "This local rule scan is limited to known vague terms and basic missing details. Review it with the client.",
  ].join("\n");

  return { original, items, questions, checklist, brief, language, scopeProtection };
}

export function isQuestionLikeQuote(quote: string): boolean {
  return quote.includes("?") || /\b(?:can you|kya)\b|क्या(?:\s|$)/i.test(quote);
}
