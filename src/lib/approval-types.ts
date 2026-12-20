import type { AppLanguage } from "@/lib/messages";
import type { ScopeProtection } from "@/lib/review";

export type ApprovalQuestion = {
  id: string;
  text: string;
  priority: "High" | "Medium" | "Low";
  options?: string[];
};

export type ApprovalSnapshot = {
  language: AppLanguage;
  projectName: string;
  brief: string;
  checklist: string;
  questions: ApprovalQuestion[];
  outOfScopeClause: string;
  scopeProtection: ScopeProtection;
  includePaymentSplit: boolean;
};

export type ApprovalResponse = {
  snapshot: ApprovalSnapshot;
  answers: Record<string, string> | null;
  clientName: string | null;
  respondedAt: string | null;
  approvedAt: string | null;
  expiresAt: string;
};
