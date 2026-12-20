export type RequirementStatus = "confirmed" | "unclear" | "missing";
export type RequirementCategory =
  | "Deliverable"
  | "Feature"
  | "Timeline"
  | "Design"
  | "Responsibility"
  | "Planning";
export type ReviewMode = "fast" | "ai";

export type ReviewItem = {
  id: string;
  category: RequirementCategory;
  title: string;
  status: RequirementStatus;
  quote: string | null;
  start: number | null;
  end: number | null;
  quoteVerified: boolean;
  explanation: string;
};

export type ReviewQuestion = {
  priority: "High" | "Medium" | "Low";
  text: string;
  category?: RequirementCategory;
};

export type ScopeBlindSpot = {
  id: string;
  title: string;
  whyItMatters: string;
  question: string;
  priority: "High" | "Medium" | "Low";
  addressed: boolean;
  options?: string[];
};

export type ScopeAlert = {
  id: string;
  level: "high" | "medium";
  text: string;
  question?: string;
};

export type ScopeMilestone = {
  title: string;
  date: string;
};

export type ScopeProtection = {
  domain: "ecommerce" | "portfolio" | "mobile" | "general";
  domainLabel: string;
  riskScore: number;
  riskLevel: "low" | "medium" | "high";
  blindSpots: ScopeBlindSpot[];
  alerts: ScopeAlert[];
  milestones: ScopeMilestone[];
  milestoneNote: string;
  outOfScopeClause: string;
};

export type ReviewResult = {
  original: string;
  items: ReviewItem[];
  questions: ReviewQuestion[];
  checklist: string[];
  brief: string;
  language?: "en" | "hi";
  mode?: ReviewMode;
  fallback?: boolean;
  fallbackReason?: string;
  scopeProtection?: ScopeProtection;
};

export function dedupeQuestions(questions: ReviewQuestion[]): ReviewQuestion[] {
  const priorityRank = { High: 0, Medium: 1, Low: 2 };
  const questionByKey = new Map<string, ReviewQuestion>();
  const timelinePattern =
    /\b(?:deadline|timeline|due date|launch date|delivery date|finish date|by what date|when.*(?:finished|ready|launch|completed))\b|समय[- ]?सीमा|तारीख|कब तक|कब चाहिए/i;

  for (const question of questions) {
    const text = question.text.trim();
    if (!text) continue;
    const category = String(question.category ?? "").toLocaleLowerCase();
    const key = category === "timeline" || category === "deadline" || timelinePattern.test(text)
      ? "timeline"
      : text.toLocaleLowerCase();
    const current = questionByKey.get(key);
    if (!current || priorityRank[question.priority] < priorityRank[current.priority]) {
      questionByKey.set(key, { ...question, text });
    }
  }

  return Array.from(questionByKey.values());
}

export const SAMPLE_REQUEST =
  "Hey, we need a modern website for our bakery quickly. It should look simple and let customers contact us. Please make it ASAP.";

