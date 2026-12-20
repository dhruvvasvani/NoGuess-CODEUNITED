"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import Image from "next/image";
import { HeroPreview, ScrollStory } from "@/components/ScrollStory";
import type { ApprovalQuestion, ApprovalResponse, ApprovalSnapshot } from "@/lib/approval-types";
import {
  SAMPLE_REQUEST,
  dedupeQuestions,
  type ReviewItem,
  type ReviewMode,
  type ReviewResult,
} from "@/lib/review";
import { messages, type AppLanguage } from "@/lib/messages";

const EMPTY_REVIEW: ReviewResult = {
  original: "",
  items: [],
  questions: [],
  checklist: [],
  brief: "",
};

function getQuestionsText(review: ReviewResult, language: AppLanguage) {
  const t = messages[language];
  return dedupeQuestions(review.questions)
    .map((question) => {
      const priority = question.priority.toLowerCase() as "high" | "medium" | "low";
      return `${t[priority]}  ${question.text}`;
    })
    .join("\n");
}

function getChecklistText(review: ReviewResult) {
  return review.checklist
    .map((item) => item.replace(/^□\s+/, "").replace(/^✓\s+/, "✓  "))
    .map((item) => item.startsWith("✓") ? item : `□  ${item}`)
    .join("\n");
}

function SourceText({
  text,
  items,
  activeId,
  onSelect,
}: {
  text: string;
  items: ReviewItem[];
  activeId: string | null;
  onSelect: (id: string) => void;
}) {
  const spans = items
    .filter(
      (item): item is ReviewItem & { start: number; end: number } =>
        item.start !== null && item.end !== null,
    )
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const parts: React.ReactNode[] = [];
  let cursor = 0;

  for (const item of spans) {
    if (item.start < cursor) continue;
    if (item.start > cursor) {
      parts.push(text.slice(cursor, item.start));
    }
    parts.push(
      <mark
        className={`source-mark source-mark-${item.status}${activeId === item.id ? " is-active" : ""}`}
        key={item.id}
        onClick={() => onSelect(item.id)}
        title={`${item.status}: ${item.title}`}
        data-item-id={item.id}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onSelect(item.id);
          }
        }}
      >
        {text.slice(item.start, item.end)}
      </mark>,
    );
    cursor = item.end;
  }
  if (cursor < text.length) parts.push(text.slice(cursor));

  return <p className="source-copy">{parts}</p>;
}

function StatusPill({ status, language }: { status: ReviewItem["status"]; language: AppLanguage }) {
  const labels = {
    en: { confirmed: "Confirmed", unclear: "Unclear", missing: "Missing" },
    hi: { confirmed: "पक्का", unclear: "अस्पष्ट", missing: "छूटा हुआ" },
  };
  return <span className={`status-pill status-${status}`}>{labels[language][status]}</span>;
}

function getCategoryLabel(category: ReviewItem["category"], language: AppLanguage) {
  const labels = {
    en: {
      Deliverable: "Deliverable",
      Feature: "Feature",
      Timeline: "Timeline",
      Design: "Design",
      Responsibility: "Responsibility",
      Planning: "Planning",
    },
    hi: {
      Deliverable: "काम का नतीजा",
      Feature: "सुविधा",
      Timeline: "समय-सीमा",
      Design: "डिज़ाइन",
      Responsibility: "ज़िम्मेदारी",
      Planning: "योजना",
    },
  };
  return labels[language][category];
}

export default function Home() {
  const reduceMotion = useReducedMotion();
  const [language, setLanguage] = useState<AppLanguage>("en");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [request, setRequest] = useState(SAMPLE_REQUEST);
  const [reply, setReply] = useState("");
  const [review, setReview] = useState(EMPTY_REVIEW);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draftBrief, setDraftBrief] = useState("");
  const [checklist, setChecklist] = useState("");
  const [questions, setQuestions] = useState("");
  const [outOfScopeClause, setOutOfScopeClause] = useState("");
  const [projectName, setProjectName] = useState("");
  const [approvalPath, setApprovalPath] = useState("");
  const [approvalExpiresAt, setApprovalExpiresAt] = useState("");
  const [approvalRecord, setApprovalRecord] = useState<ApprovalResponse | null>(null);
  const [includePaymentSplit, setIncludePaymentSplit] = useState(false);
  const [isCreatingApproval, setIsCreatingApproval] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [shareFeedback, setShareFeedback] = useState("");
  const [shareFeedbackError, setShareFeedbackError] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [activeReviewMode, setActiveReviewMode] = useState<ReviewMode | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const skipNextDraftSave = useRef(false);
  const t = messages[language];

  useEffect(() => {
    queueMicrotask(() => {
      try {
        let savedLanguage: AppLanguage = "en";
        const savedPreferences = window.localStorage.getItem("noguess-preferences");
        if (savedPreferences) {
          const parsedPreferences = JSON.parse(savedPreferences) as {
            language?: AppLanguage;
            theme?: "light" | "dark";
          };
          if (parsedPreferences.language === "en" || parsedPreferences.language === "hi") {
            savedLanguage = parsedPreferences.language;
            setLanguage(parsedPreferences.language);
          }
          if (parsedPreferences.theme === "light" || parsedPreferences.theme === "dark") {
            setTheme(parsedPreferences.theme);
          }
        }
        const saved = window.localStorage.getItem("noguess-draft");
        if (saved) {
          const parsed = JSON.parse(saved) as {
            request?: string;
            review?: ReviewResult;
            draftBrief?: string;
            checklist?: string;
            questions?: string;
            reply?: string;
            outOfScopeClause?: string;
            projectName?: string;
            approvalPath?: string;
            approvalExpiresAt?: string;
            includePaymentSplit?: boolean;
          };
          if (parsed.request) {
            setRequest(parsed.request);
            setReply(parsed.reply ?? "");
            setOutOfScopeClause(parsed.outOfScopeClause ?? parsed.review?.scopeProtection?.outOfScopeClause ?? "");
            setProjectName(parsed.projectName ?? "");
            setApprovalPath(parsed.approvalPath ?? "");
            setApprovalExpiresAt(parsed.approvalExpiresAt ?? "");
            setIncludePaymentSplit(parsed.includePaymentSplit ?? false);
            if (parsed.review?.items) {
              setReview(parsed.review);
              setDraftBrief(parsed.draftBrief ?? parsed.review.brief);
              setChecklist(parsed.checklist ?? getChecklistText(parsed.review));
              setQuestions(parsed.questions ?? getQuestionsText(parsed.review, savedLanguage));
            }
          }
        }
      } catch {
        window.localStorage.removeItem("noguess-draft");
      } finally {
        setHydrated(true);
      }
    });
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    document.documentElement.lang = language;
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem("noguess-preferences", JSON.stringify({ language, theme }));
  }, [hydrated, language, theme]);

  useEffect(() => {
    if (!hydrated) return;
    if (skipNextDraftSave.current) {
      skipNextDraftSave.current = false;
      return;
    }
    window.localStorage.setItem(
      "noguess-draft",
      JSON.stringify({
        request,
        review,
        draftBrief,
        checklist,
        questions,
        reply,
        outOfScopeClause,
        projectName,
        approvalPath,
        approvalExpiresAt,
        includePaymentSplit,
      }),
    );
  }, [hydrated, request, review, draftBrief, checklist, questions, reply, outOfScopeClause, projectName, approvalPath, approvalExpiresAt, includePaymentSplit]);

  const counts = useMemo(
    () => ({
      confirmed: review.items.filter((item) => item.status === "confirmed").length,
      unclear: review.items.filter((item) => item.status === "unclear").length,
      missing: review.items.filter((item) => item.status === "missing").length,
    }),
    [review],
  );

  async function runReview(
    requestText = request,
    clientReply?: string,
    reviewMode: ReviewMode = "fast",
  ) {
    const trimmed = requestText.trim();
    const trimmedReply = clientReply?.trim() ?? "";
    if (trimmed.length < 10) {
      setError(t.tooShort);
      setNotice("");
      return;
    }
    if ((trimmedReply ? `${trimmed}\n\nClient reply:\n${trimmedReply}` : trimmed).length > 5000) {
      setError(t.tooLong);
      setNotice("");
      return;
    }
    if (clientReply !== undefined && trimmedReply.length < 3) {
      setError(t.replyRequired);
      setNotice("");
      return;
    }

    setError("");
    setNotice("");
    setIsLoading(true);
    setActiveReviewMode(reviewMode);

    try {
      const response = await fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          request: trimmed,
          language,
          mode: reviewMode,
          ...(clientReply !== undefined
            ? {
                reply: trimmedReply,
                priorItems: review.items.map(({ id, category, title, status, quote }) => ({
                  id,
                  category,
                  title,
                  status,
                  quote,
                })),
              }
            : {}),
        }),
      });
      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          typeof payload?.error === "string"
            ? payload.error
            : t.reviewFailed,
        );
      }

      const nextReview = payload as ReviewResult;
      if (clientReply === undefined) setRequest(trimmed);
      setReview(nextReview);
      setDraftBrief(nextReview.brief);
      setChecklist(getChecklistText(nextReview));
      setQuestions(getQuestionsText(nextReview, language));
      setOutOfScopeClause(nextReview.scopeProtection?.outOfScopeClause ?? "");
      if (clientReply !== undefined) setReply("");
      setActiveId(null);
      setNotice(
        nextReview.fallback
          ? t.fallbackNotice.replace("{reason}", nextReview.fallbackReason ?? t.reviewFailed)
          : nextReview.mode === "fast" || reviewMode === "fast"
            ? t.fastCompleted
            : t.completed,
      );
    } catch (caught) {
      setNotice("");
      setError(
        caught instanceof Error
          ? caught.message
          : t.reviewFailed,
      );
    } finally {
      setIsLoading(false);
      setActiveReviewMode(null);
    }
  }

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setError("");
      setNotice(t.copied.replace("{label}", label));
      setShareFeedback(t.copied.replace("{label}", label));
      setShareFeedbackError(false);
    } catch {
      setNotice("");
      setError(t.clipboardBlocked);
      setShareFeedback(t.clipboardBlocked);
      setShareFeedbackError(true);
    }
  }

  function clearDraft() {
    skipNextDraftSave.current = true;
    window.localStorage.removeItem("noguess-draft");
    setRequest("");
    setReply("");
    setReview(EMPTY_REVIEW);
    setActiveId(null);
    setDraftBrief("");
    setChecklist("");
    setQuestions("");
    setOutOfScopeClause("");
    setProjectName("");
    setApprovalPath("");
    setApprovalExpiresAt("");
    setApprovalRecord(null);
    setIncludePaymentSplit(false);
    setError("");
    setNotice(t.draftCleared);
    setShareFeedback("");
    setShareFeedbackError(false);
  }

  function selectItemFromFinding(id: string) {
    setActiveId(id);
    window.requestAnimationFrame(() => {
      document.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(id)}"]`)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    });
  }

  function selectItemFromSource(id: string) {
    setActiveId(id);
    window.requestAnimationFrame(() => {
      document.getElementById(`finding-${id}`)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    });
  }

  async function createApprovalLink() {
    if (!review.scopeProtection) {
      setError(t.reviewBeforeSharing);
      return;
    }
    if (review.language && review.language !== language) {
      setError(t.rerunToShare);
      return;
    }

    const preparedQuestions: ApprovalQuestion[] = questions
      .split(/\r?\n/)
      .map((line, index) => {
        const text = line.replace(/^(?:HIGH|MEDIUM|LOW|अधिक|मध्यम|कम)\s+/i, "").trim();
        if (!text) return null;
        const matchingSpot = review.scopeProtection?.blindSpots.find((spot) => spot.question.trim() === text);
        return {
          id: `client-question-${index + 1}`,
          text,
          priority: review.questions[index]?.priority ?? "Medium",
          ...(matchingSpot?.options ? { options: matchingSpot.options } : {}),
        };
      })
      .filter((question): question is ApprovalQuestion => question !== null)
      .slice(0, 12);

    const snapshot: ApprovalSnapshot = {
      language,
      projectName: projectName.trim() || t.proposalTitle,
      brief: draftBrief,
      checklist,
      questions: preparedQuestions,
      outOfScopeClause,
      scopeProtection: review.scopeProtection,
      includePaymentSplit,
    };

    setError("");
    setNotice("");
    setIsCreatingApproval(true);
    try {
      const response = await fetch("/api/approvals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ snapshot }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(typeof payload?.error === "string" ? payload.error : t.approvalServerError);
      }
      if (typeof payload?.path !== "string" || typeof payload?.expiresAt !== "string") {
        throw new Error(t.approvalServerError);
      }
      setApprovalPath(payload.path);
      setApprovalExpiresAt(payload.expiresAt);
      setApprovalRecord(null);
      setNotice(t.linkCreated);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t.approvalServerError);
    } finally {
      setIsCreatingApproval(false);
    }
  }

  async function checkApprovalResponse() {
    const token = approvalPath.split("/").pop();
    if (!token) return;
    setError("");
    try {
      const response = await fetch(`/api/approvals/${encodeURIComponent(token)}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(typeof payload?.error === "string" ? payload.error : t.approvalServerError);
      const savedApproval = payload as ApprovalResponse;
      setApprovalRecord(savedApproval);
      setNotice(savedApproval.approvedAt ? t.scopeApproved : t.approvalPending);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t.approvalServerError);
    }
  }

  const confirmedItems = review.items.filter(
    (item) => item.status === "confirmed" && item.quoteVerified && item.quote,
  );
  const canShare = review.items.length > 0 && (!review.language || review.language === language);
  const riskLabel = review.scopeProtection
    ? {
        low: t.riskLow,
        medium: t.riskMedium,
        high: t.riskHigh,
      }[review.scopeProtection.riskLevel]
    : "";
  const approvalUrl = typeof window !== "undefined" && approvalPath
    ? `${window.location.origin}${approvalPath}`
    : "";
  const shareText = [
    `${t.proposalTitle}: ${projectName.trim() || t.proposalTitle}`,
    "",
    t.proposalConfirmed,
    ...(confirmedItems.length
      ? confirmedItems.map((item) => `- ${item.title}: “${item.quote}”`)
      : [t.noConfirmedItems]),
    "",
    t.projectBrief,
    draftBrief.trim(),
    "",
    t.deliverables,
    checklist.trim(),
    ...(questions.trim() ? ["", t.questionsForClient, questions.trim()] : []),
    ...(outOfScopeClause.trim() ? ["", t.proposalOutOfScope, outOfScopeClause.trim()] : []),
    ...(review.scopeProtection?.milestones.length ? ["", t.proposalMilestones] : []),
    ...(review.scopeProtection?.milestones.map((milestone) => `- ${milestone.title}: ${milestone.date}`) ?? []),
    ...(includePaymentSplit ? ["", t.proposalPaymentSplit, t.proposalPaymentSchedule] : []),
    ...(approvalUrl ? ["", t.openClientLink, approvalUrl] : []),
    "",
    t.proposalDisclaimer,
    t.proposalRightsFooter,
    t.poweredBy,
  ].join("\n");
  const shareSubject = `${t.shareSubject}: ${projectName.trim() || t.proposalTitle}`;
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const emailHref = `mailto:?subject=${encodeURIComponent(shareSubject)}&body=${encodeURIComponent(shareText)}`;
  const checklistLines = checklist.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const questionLines = questions.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

  async function downloadProposalPdf() {
    if (!canShare) {
      setError(review.items.length ? t.rerunToShare : t.reviewBeforeSharing);
      return;
    }

    const proposal = document.querySelector<HTMLElement>(".proposal-print");
    if (!proposal) {
      setError(t.pdfExportFailed);
      return;
    }

    setError("");
    setNotice("");
    setShareFeedback("");
    setShareFeedbackError(false);
    setIsExportingPdf(true);
    let exportNode: HTMLElement | null = null;
    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import("html2canvas"),
        import("jspdf"),
      ]);
      exportNode = proposal.cloneNode(true) as HTMLElement;
      exportNode.classList.add("proposal-export-render");
      exportNode.setAttribute("aria-hidden", "true");
      document.body.appendChild(exportNode);
      await document.fonts.ready;

      const canvas = await html2canvas(exportNode, {
        backgroundColor: "#ffffff",
        logging: false,
        scale: 2,
        windowWidth: 794,
      });
      if (!canvas.width || !canvas.height) {
        throw new Error("The proposal could not be rendered.");
      }

      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const pageWidthMm = 190;
      const pageHeightMm = 277;
      const pixelsPerMm = canvas.width / pageWidthMm;
      const sliceHeight = Math.floor(pageHeightMm * pixelsPerMm);
      const renderScale = canvas.height / exportNode.scrollHeight;
      const exportTop = exportNode.getBoundingClientRect().top;
      const safeBreaks = Array.from(
        exportNode.querySelectorAll<HTMLElement>(
          ".proposal-print-header, .proposal-confirmed-list li, .proposal-print-list li, .proposal-print > section, .proposal-print > section > ol li, .proposal-approval-stamp, .proposal-print > footer",
        ),
      )
        .map((element) =>
          Math.round((element.getBoundingClientRect().bottom - exportTop) * renderScale),
        )
        .filter((position) => position > 0 && position < canvas.height)
        .sort((left, right) => left - right);
      let pageIndex = 0;

      for (let top = 0; top < canvas.height;) {
        const pageLimit = Math.min(top + sliceHeight, canvas.height);
        const safeBoundary = safeBreaks.reduce<number | null>(
          (best, position) =>
            position > top && position <= pageLimit ? position : best,
          null,
        );
        const bottom = safeBoundary ?? pageLimit;
        const height = bottom - top;
        const pageCanvas = document.createElement("canvas");
        pageCanvas.width = canvas.width;
        pageCanvas.height = height;
        const context = pageCanvas.getContext("2d");
        if (!context) throw new Error("The PDF page could not be prepared.");
        context.drawImage(canvas, 0, top, canvas.width, height, 0, 0, canvas.width, height);
        if (pageIndex > 0) pdf.addPage();
        pdf.addImage(pageCanvas.toDataURL("image/png"), "PNG", 10, 10, pageWidthMm, height / pixelsPerMm);
        pageIndex += 1;
        top = bottom;
      }

      pdf.setProperties({
        title: projectName.trim() || t.proposalTitle,
        author: "NoGuess",
        subject: t.proposalSubtitle,
      });
      const fileName = (projectName.trim() || "NoGuess-project-proposal")
        .replace(/[<>:"/\\|?*\x00-\x1f]/g, "-")
        .replace(/\s+/g, "-")
        .slice(0, 80);
      pdf.save(`${fileName}.pdf`);
      setNotice(t.pdfDownloaded);
      setShareFeedback(t.pdfDownloaded);
    } catch {
      setError(t.pdfExportFailed);
      setShareFeedback(t.pdfExportFailed);
      setShareFeedbackError(true);
    } finally {
      exportNode?.remove();
      setIsExportingPdf(false);
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label={t.home}>
          <span className="brand-mark brand-mark-image">
            <Image src="/noguess-icon.png" alt="" width={36} height={36} priority />
          </span>
          <span>NoGuess</span>
        </a>
        <div className="topbar-right">
          <nav className="header-nav" aria-label={t.mainNavigation}>
            <a className="github-link" href="#how-it-works">{t.howNav}</a>
            <a className="github-link" href="#what-to-mention">{t.mentionNav}</a>
            <a className="github-link" href="#faq-title">{t.faqNav}</a>
            <a className="github-link" href="/pro">{t.proNav}</a>
          </nav>
          <div className="appearance-controls">
            <label className="language-control">
              <span className="sr-only">{t.language}</span>
              <select
                aria-label={t.language}
                value={language}
                onChange={(event) => {
                  const nextLanguage = event.target.value as AppLanguage;
                  setLanguage(nextLanguage);
                  setError("");
                  setNotice(review.items.length ? messages[nextLanguage].languageChanged : "");
                }}
              >
                <option value="en">English</option>
                <option value="hi">हिन्दी</option>
              </select>
            </label>
            <button
              className="theme-toggle"
              type="button"
              aria-pressed={theme === "dark"}
              aria-label={theme === "dark" ? t.themeToLight : t.themeToDark}
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              <span aria-hidden="true">{theme === "dark" ? "☀" : "☾"}</span>
              {theme === "dark" ? t.light : t.dark}
            </button>
          </div>
          <a className="header-demo-button" href="#demo">{t.tryFree} <span aria-hidden="true">→</span></a>
        </div>
      </header>

      <section className="intro">
        <div className="hero-layout">
          <div className="hero-copy-column">
            <motion.div
              className="eyebrow"
              initial={reduceMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 220, damping: 26 }}
            >
              <span className="eyebrow-line" /> {t.introEyebrow}
            </motion.div>
            <motion.h1
              initial={reduceMotion ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 180, damping: 24, delay: 0.06 }}
            >
              {t.heroTitle}<br /><span>{t.heroHighlight}</span>
            </motion.h1>
            <p className="intro-copy">{t.heroCopy}</p>
            <motion.div
              className="hero-actions"
              initial={reduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 220, damping: 26, delay: 0.16 }}
            >
              <a className="primary-button" href="#demo">{t.tryFree} <span aria-hidden="true">↓</span></a>
              <a className="copy-secondary" href="#how-it-works">{t.seeHow}</a>
            </motion.div>
            <div className="hero-proof" aria-label={t.productHighlights}>
              <span><b>✓</b> {t.proofQuotes}</span>
              <span><b>3</b> {t.proofStates}</span>
              <span><b>✓</b> {t.proofQuestions}</span>
              <span><b>✓</b> {t.proofPrivate}</span>
            </div>
          </div>
          <HeroPreview language={language} />
        </div>
      </section>

      <ScrollStory language={language} />

      <section className="audience-section" aria-labelledby="audience-title">
        <div className="audience-heading">
          <span className="section-kicker">{t.audienceKicker}</span>
          <h2 id="audience-title">{t.audienceTitle}</h2>
          <p>{t.audienceCopy}</p>
        </div>
        <div className="audience-grid">
          <article><span>01</span><h3>{t.audienceFreelancersTitle}</h3><p>{t.audienceFreelancersCopy}</p></article>
          <article><span>02</span><h3>{t.audienceTeamsTitle}</h3><p>{t.audienceTeamsCopy}</p></article>
          <article><span>03</span><h3>{t.audienceJuniorTitle}</h3><p>{t.audienceJuniorCopy}</p></article>
          <article><span>04</span><h3>{t.audienceClientsTitle}</h3><p>{t.audienceClientsCopy}</p></article>
        </div>
      </section>

      <section className="mention-section" id="what-to-mention" aria-labelledby="mention-title">
        <div className="mention-copy">
          <span className="section-kicker">{t.mentionKicker}</span>
          <h2 id="mention-title">{t.mentionTitle}</h2>
          <p>{t.mentionCopy}</p>
        </div>
        <div className="mention-grid">
          <div><span>01</span><strong>{t.goal}</strong><p>{t.goalQuestion}</p></div>
          <div><span>02</span><strong>{t.people}</strong><p>{t.peopleQuestion}</p></div>
          <div><span>03</span><strong>{t.mustHaves}</strong><p>{t.mustHavesQuestion}</p></div>
          <div><span>04</span><strong>{t.boundaries}</strong><p>{t.boundariesQuestion}</p></div>
        </div>
      </section>

      <section className="engine-intro">
        <div className="section-heading">
          <span>{t.engineKicker}</span>
          <h2>{t.engineTitle}</h2>
          <p>{t.engineCopy}</p>
        </div>
      </section>

      <section className="request-box" id="demo" aria-labelledby="request-heading">
        <div className="request-heading">
          <div>
            <label id="request-heading" htmlFor="request-input">{t.requestLabel}</label>
            <p>{t.requestHint}</p>
          </div>
          <span className="character-count">{request.length.toLocaleString()} / 5,000</span>
        </div>
        <textarea
          id="request-input"
          className="request-input"
          value={request}
          maxLength={5000}
          onChange={(event) => {
            setRequest(event.target.value);
            setError("");
            setNotice("");
          }}
          placeholder={t.requestPlaceholder}
          rows={4}
        />
        <div className="request-actions">
          <div className="request-action-copy">
            <p className="privacy-note" id="privacy-note"><span aria-hidden="true">◈</span> {t.privacy}</p>
            <p className="privacy-warning">{t.privacyWarning}</p>
          </div>
          <div className="request-action-buttons">
            <button
              className="try-sample-button"
              onClick={() => {
                setRequest(SAMPLE_REQUEST);
                void runReview(SAMPLE_REQUEST, undefined, "fast");
              }}
              type="button"
              disabled={isLoading}
            >
              {t.trySample}
            </button>
            <button
              className="try-sample-button"
              onClick={() => void runReview(request, undefined, "fast")}
              type="button"
              disabled={isLoading}
            >
              {isLoading && activeReviewMode === "fast" ? t.reviewing : t.instantCheck}
            </button>
            <button
              className="primary-button"
              onClick={() => void runReview(request, undefined, "ai")}
              type="button"
              disabled={isLoading}
            >
              {isLoading && activeReviewMode === "ai" ? t.deepAiReviewing : t.deepAiReview}
              <span aria-hidden="true">{isLoading && activeReviewMode === "ai" ? "◌" : "→"}</span>
            </button>
          </div>
        </div>
        <p className="deep-ai-note">{t.deepAiNote}</p>
        {(error || notice) && (
          <p className={`feedback ${error ? "feedback-error" : "feedback-success"}`} role={error ? "alert" : "status"}>
            {error || notice}
          </p>
        )}
      </section>

      {review.items.length > 0 && (
        <section className="request-box answer-back-box" aria-labelledby="answer-back-title">
          <div className="request-heading">
            <div>
              <label id="answer-back-title" htmlFor="client-reply">{t.answerBackTitle}</label>
              <p>{t.answerBackHint}</p>
            </div>
          </div>
          <textarea
            id="client-reply"
            className="request-input"
            value={reply}
            maxLength={5000}
            onChange={(event) => {
              setReply(event.target.value);
              setError("");
              setNotice("");
            }}
            placeholder={t.answerBackPlaceholder}
            rows={3}
          />
          <div className="request-actions">
            <p className="privacy-warning">{t.privacyWarning}</p>
            <div className="request-action-buttons">
              <button
                className="try-sample-button"
                onClick={() => void runReview(review.original, reply, "fast")}
                type="button"
                disabled={isLoading}
              >
                {isLoading && activeReviewMode === "fast" ? t.answeringReply : t.reviewReply}
              </button>
              <button
                className="primary-button"
                onClick={() => void runReview(review.original, reply, "ai")}
                type="button"
                disabled={isLoading}
              >
                {isLoading && activeReviewMode === "ai" ? t.deepAiReviewing : t.deepAiReply}
              </button>
            </div>
          </div>
        </section>
      )}

      <div className="results-heading">
        <div>
          <h2>{t.briefReview}</h2>
          <p>{t.reviewSummary}</p>
        </div>
        <div className="legend" aria-label="Review status counts">
          <span><i className="legend-dot dot-confirmed" />{counts.confirmed} {t.confirmed}</span>
          <span><i className="legend-dot dot-unclear" />{counts.unclear} {t.unclear}</span>
          <span><i className="legend-dot dot-missing" />{counts.missing} {t.missing}</span>
        </div>
      </div>

      <section className="workspace-grid">
        <section className="panel original-panel" aria-labelledby="original-title">
          <div className="panel-heading">
            <div className="panel-title-group">
              <span className="panel-index">01</span>
              <div><h3 id="original-title">{t.originalRequest}</h3><p>{t.clickFinding}</p></div>
            </div>
            <span className="source-tag">{t.source}</span>
          </div>
          <div className="original-body">
            <SourceText text={review.original} items={review.items} activeId={activeId} onSelect={selectItemFromSource} />
          </div>
          <div className="panel-footnote"><span className="tiny-spark">✳</span> {t.exactQuotes}</div>
        </section>

        <section className="panel findings-panel" aria-labelledby="findings-title">
          <div className="panel-heading">
            <div className="panel-title-group">
              <span className="panel-index">02</span>
              <div><h3 id="findings-title">{t.requirementCheck}</h3><p>{t.pointsToReview.replace("{count}", String(review.items.length))}</p></div>
            </div>
            <span className="rules-tag">
              {review.fallback || review.mode === "fast" ? t.ruleScan : t.evidenceVerified}
            </span>
          </div>
          <div className="finding-list">
            {review.items.map((item) => (
              <button
                className={`finding-card${activeId === item.id ? " finding-active" : ""}`}
                key={item.id}
                type="button"
                id={`finding-${item.id}`}
                onClick={() => selectItemFromFinding(item.id)}
              >
                <div className="finding-topline">
                  <span className="category-label">{getCategoryLabel(item.category, language)}</span>
                  <StatusPill status={item.status} language={language} />
                </div>
                <strong>{item.title}</strong>
                <p className="finding-explanation">{item.explanation}</p>
                {item.quote ? (
                  <span className="quote-chip">“{item.quote}”</span>
                ) : (
                  <span className="no-quote">{t.noSourcePhrase}</span>
                )}
                {item.quote && (
                  <span className={`verification-tag ${item.quoteVerified ? "is-verified" : "is-unverified"}`}>
                    {item.quoteVerified ? t.quoteVerified : t.noSource}
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="panel-footnote">
            {review.fallback
              ? t.fallbackFootnote
              : review.mode === "fast"
                ? t.fastFootnote
              : t.aiFootnote}
          </div>
        </section>

        <section className="panel brief-panel" aria-labelledby="brief-title">
          <div className="panel-heading">
            <div className="panel-title-group">
              <span className="panel-index">03</span>
              <div><h3 id="brief-title">{t.workingBrief}</h3><p>{t.editFreely}</p></div>
            </div>
            <span className="draft-tag">{t.draft}</span>
          </div>
          <div className="editor-section">
            <label htmlFor="brief-editor">{t.projectBrief}</label>
            <textarea id="brief-editor" className="brief-editor" value={draftBrief} onChange={(event) => setDraftBrief(event.target.value)} />
          </div>
          <div className="editor-section">
            <label htmlFor="checklist-editor">{t.deliverables}</label>
            <textarea id="checklist-editor" className="checklist-editor" value={checklist} onChange={(event) => setChecklist(event.target.value)} />
          </div>
          <div className="editor-section questions-section">
            <div className="question-heading">
              <label htmlFor="questions-editor">{t.questionsForClient}</label>
              <span className="copy-hint">{t.prioritized}</span>
            </div>
            <textarea id="questions-editor" className="questions-editor" value={questions} onChange={(event) => setQuestions(event.target.value)} />
          </div>
          <div className="copy-actions">
            <button
              type="button"
              className="share-action-button share-copy"
              onClick={() => copyText(shareText, t.copyFullBrief)}
              disabled={!canShare}
              title={!canShare ? (review.items.length ? t.rerunToShare : t.reviewBeforeSharing) : undefined}
            >
              <span aria-hidden="true">▣</span> {t.copyFullBrief}
            </button>
            <button
              type="button"
              className="share-action-button share-pdf"
              onClick={downloadProposalPdf}
              disabled={!canShare || isExportingPdf}
            >
              <span aria-hidden="true">↓</span>
              {isExportingPdf ? t.pdfExporting : t.exportProposal}
            </button>
            {canShare ? (
              <>
                <a
                  className="share-action-button share-whatsapp"
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    setShareFeedback(t.shareDraftOpened);
                    setShareFeedbackError(false);
                  }}
                >
                  <span aria-hidden="true">↗</span> {t.shareWhatsApp}
                </a>
                <a
                  className="share-action-button share-email"
                  href={emailHref}
                  onClick={() => {
                    setShareFeedback(t.shareDraftOpened);
                    setShareFeedbackError(false);
                  }}
                >
                  <span aria-hidden="true">✉</span> {t.shareEmail}
                </a>
              </>
            ) : (
              <>
                <button type="button" className="share-action-button share-whatsapp" disabled>
                  <span aria-hidden="true">↗</span> {t.shareWhatsApp}
                </button>
                <button type="button" className="share-action-button share-email" disabled>
                  <span aria-hidden="true">✉</span> {t.shareEmail}
                </button>
              </>
            )}
          </div>
          <p className="share-actions-hint">{t.printToPdf}</p>
          {shareFeedback && (
            <p className={`share-feedback${shareFeedbackError ? " is-error" : ""}`} role={shareFeedbackError ? "alert" : "status"}>
              {shareFeedback}
            </p>
          )}
          <p className="review-reminder">{t.draftReminder}</p>
        </section>
      </section>

      {review.scopeProtection && (
        <section className="scope-section" aria-labelledby="scope-title">
          <div className="scope-heading">
            <div>
              <span className="section-kicker">{t.detectedAs}: {review.scopeProtection.domainLabel}</span>
              <h2 id="scope-title">{t.scopeProtectionTitle}</h2>
              <p>{t.scopeProtectionCopy}</p>
            </div>
            <div className={`scope-risk scope-risk-${review.scopeProtection.riskLevel}`}>
              <span>{t.riskScore}</span>
              <strong>{riskLabel} · {review.scopeProtection.riskScore}/10</strong>
              <div className="scope-risk-track" aria-hidden="true">
                <span style={{ width: `${review.scopeProtection.riskScore * 10}%` }} />
              </div>
            </div>
          </div>
          <p className="scope-disclaimer">{t.riskDisclaimer}</p>

          <div className="scope-content-grid">
            <section className="scope-subpanel" aria-labelledby="scope-alert-title">
              <h3 id="scope-alert-title">{t.alertTitle}</h3>
              {review.scopeProtection.alerts.length ? (
                <ul className="scope-alert-list">
                  {review.scopeProtection.alerts.map((alert) => (
                    <li className={`scope-alert scope-alert-${alert.level}`} key={alert.id}>
                      <strong>{alert.level === "high" ? t.high : t.medium}</strong>
                      <p>{alert.text}</p>
                      {alert.question && <span>{alert.question}</span>}
                    </li>
                  ))}
                </ul>
              ) : <p className="scope-empty">{t.noAlerts}</p>}
            </section>

            <section className="scope-subpanel" aria-labelledby="scope-blindspot-title">
              <h3 id="scope-blindspot-title">{t.blindspotTitle}</h3>
              {review.scopeProtection.blindSpots.length ? (
                <div className="blindspot-list">
                  {review.scopeProtection.blindSpots.map((spot) => (
                    <article className="blindspot-card" key={spot.id}>
                      <div className="blindspot-title-row">
                        <strong>{spot.title}</strong>
                        <span className={spot.addressed ? "blindspot-addressed" : "blindspot-open"}>
                          {spot.addressed ? t.addressed : t.needsConfirm}
                        </span>
                      </div>
                      <p>{spot.whyItMatters}</p>
                      {!spot.addressed && <span>{spot.question}</span>}
                    </article>
                  ))}
                </div>
              ) : <p className="scope-empty">{t.noBlindspots}</p>}
            </section>
          </div>

          <section className="scope-subpanel milestone-panel" aria-labelledby="milestones-title">
            <h3 id="milestones-title">{t.milestonesTitle}</h3>
            {review.scopeProtection.milestones.length ? (
              <ol className="milestone-list">
                {review.scopeProtection.milestones.map((milestone, index) => (
                  <li key={`${milestone.title}-${milestone.date}`}>
                    <span>{String(index + 1).padStart(2, "0")}</span>
                    <strong>{milestone.title}</strong>
                    <time>{milestone.date}</time>
                  </li>
                ))}
              </ol>
            ) : <p className="scope-empty">{review.scopeProtection.milestoneNote || t.milestoneNote}</p>}
            {review.scopeProtection.milestones.length > 0 && <p className="scope-disclaimer">{review.scopeProtection.milestoneNote || t.milestoneNote}</p>}
          </section>

          <div className="scope-sharing">
            <div className="scope-sharing-heading">
              <div>
                <span className="section-kicker">{t.sendToClient}</span>
                <h3>{t.proposalTitle}</h3>
              </div>
              <span className="draft-tag">{t.draft}</span>
            </div>
            <div className="scope-edit-grid">
              <label>
                <span>{t.projectName}</span>
                <input
                  type="text"
                  value={projectName}
                  maxLength={120}
                  placeholder={t.projectNamePlaceholder}
                  onChange={(event) => setProjectName(event.target.value)}
                />
              </label>
              <label className="out-of-scope-editor">
                <span>{t.outOfScopeTitle}</span>
                <textarea value={outOfScopeClause} maxLength={4000} onChange={(event) => setOutOfScopeClause(event.target.value)} />
              </label>
            </div>
            <label className="payment-split-toggle">
              <input
                type="checkbox"
                checked={includePaymentSplit}
                onChange={(event) => setIncludePaymentSplit(event.target.checked)}
              />
              <span>{t.includePaymentSplit}</span>
            </label>
            <p className="scope-disclaimer">{t.clientLinkConsent}</p>
            <div className="scope-action-row">
              <button className="primary-button" type="button" onClick={createApprovalLink} disabled={isCreatingApproval}>
                {isCreatingApproval ? t.creatingLink : t.sendToClient} <span aria-hidden="true">→</span>
              </button>
            </div>
            {approvalPath && (
              <div className="approval-link-panel">
                <code>{approvalPath}</code>
                <p>{t.linkSnapshotNotice}</p>
                <div className="scope-action-row">
                  <button className="copy-secondary" type="button" onClick={() => copyText(`${window.location.origin}${approvalPath}`, t.copyLink)}>
                    {t.copyLink}
                  </button>
                  <a className="copy-secondary" href={approvalPath} target="_blank" rel="noreferrer">{t.openClientLink}</a>
                  <button className="copy-secondary" type="button" onClick={checkApprovalResponse}>{t.checkResponse}</button>
                </div>
                {approvalExpiresAt && <p>{t.linkExpires}: {new Intl.DateTimeFormat(language === "hi" ? "hi-IN" : "en-IN", { dateStyle: "medium" }).format(new Date(approvalExpiresAt))}</p>}
                {approvalRecord && (
                  <div className="approval-status">
                    <strong>{approvalRecord.approvedAt ? t.scopeApproved : approvalRecord.respondedAt ? t.scopeAnswered : t.approvalPending}</strong>
                    {approvalRecord.clientName && <span>{approvalRecord.clientName}</span>}
                    {approvalRecord.approvedAt && <time>{t.approvalTimestamp}: {new Intl.DateTimeFormat(language === "hi" ? "hi-IN" : "en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(approvalRecord.approvedAt))}</time>}
                    {approvalRecord.answers && <ul>{Object.entries(approvalRecord.answers).map(([id, answer]) => <li key={id}>{approvalRecord.snapshot.questions.find((question) => question.id === id)?.text}: {answer}</li>)}</ul>}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      <section className="tech-section" aria-labelledby="tech-title">
        <div className="section-heading">
          <span>{t.techKicker}</span>
          <h2 id="tech-title">{t.techTitle}</h2>
          <p>{t.techCopy}</p>
        </div>
        <div className="tech-grid">
          <article>
            <span>{t.techClient}</span>
            <h3>{t.techClientTitle}</h3>
            <p>{t.techClientCopy}</p>
          </article>
          <article>
            <span>{t.techServer}</span>
            <h3>{t.techServerTitle}</h3>
            <p>{t.techServerCopy}</p>
          </article>
          <article>
            <span>{t.techModel}</span>
            <h3>{t.techModelTitle}</h3>
            <p>{t.techModelCopy}</p>
          </article>
          <article>
            <span>{t.techVerification}</span>
            <h3>{t.techVerificationTitle}</h3>
            <p>{t.techVerificationCopy}</p>
          </article>
          <article>
            <span>{t.techFallback}</span>
            <h3>{t.techFallbackTitle}</h3>
            <p>{t.techFallbackCopy}</p>
          </article>
        </div>
      </section>

      <section className="faq-section" aria-labelledby="faq-title">
        <div className="section-heading">
          <span>{t.faqKicker}</span>
          <h2 id="faq-title">{t.faqTitle}</h2>
        </div>
        <div className="faq-list">
          <details>
            <summary>{t.faqOneQuestion}</summary>
            <p>{t.faqOneAnswer}</p>
          </details>
          <details>
            <summary>{t.faqTwoQuestion}</summary>
            <p>{t.faqTwoAnswer}</p>
          </details>
          <details>
            <summary>{t.faqThreeQuestion}</summary>
            <p>{t.faqThreeAnswer}</p>
          </details>
          <details>
            <summary>{t.faqFourQuestion}</summary>
            <p>{t.faqFourAnswer}</p>
          </details>
          <details>
            <summary>{t.faqFiveQuestion}</summary>
            <p>{t.faqFiveAnswer}</p>
          </details>
        </div>
      </section>

      <section className="proposal-print" aria-label={t.proposalTitle}>
        <header className="proposal-print-header">
          <div className="proposal-print-brand">
            <Image className="proposal-brand-icon" src="/noguess-icon.png" alt="" width={32} height={32} />
            <strong>NoGuess</strong>
          </div>
          <p>{t.proposalSubtitle}</p>
          <h1>{projectName.trim() || t.proposalTitle}</h1>
        </header>
        {draftBrief.trim() && (
          <section>
            <h2>{t.projectBrief}</h2>
            <pre className="proposal-print-copy">{draftBrief}</pre>
          </section>
        )}
        <section>
          <h2>{t.proposalConfirmed}</h2>
          {confirmedItems.length ? (
            <ul className="proposal-confirmed-list">
              {confirmedItems.map((item) => (
                <li key={item.id}>
                  <strong>{item.title}</strong>
                  <blockquote>“{item.quote}”</blockquote>
                </li>
              ))}
            </ul>
          ) : <p>{t.noConfirmedItems}</p>}
        </section>
        {checklistLines.length > 0 && (
          <section>
            <h2>{t.deliverables}</h2>
            <ul className="proposal-print-list">
              {checklistLines.map((line, index) => <li key={`${index}-${line}`}>{line}</li>)}
            </ul>
          </section>
        )}
        {questionLines.length > 0 && (
          <section>
            <h2>{t.questionsForClient}</h2>
            <ul className="proposal-print-list">
              {questionLines.map((line, index) => <li key={`${index}-${line}`}>{line}</li>)}
            </ul>
          </section>
        )}
        <section className="proposal-print-outscope">
          <h2>{t.proposalOutOfScope}</h2>
          <p>{outOfScopeClause}</p>
        </section>
        {review.scopeProtection?.milestones.length ? (
          <section>
            <h2>{t.proposalMilestones}</h2>
            <ol>
              {review.scopeProtection.milestones.map((milestone) => <li key={`${milestone.title}-${milestone.date}`}>{milestone.title} — {milestone.date}</li>)}
            </ol>
          </section>
        ) : null}
        {includePaymentSplit && (
          <section>
            <h2>{t.proposalPaymentSplit}</h2>
            <p>{t.proposalPaymentSchedule}</p>
          </section>
        )}
        {approvalRecord?.approvedAt && (
          <p className="proposal-approval-stamp">
            {t.scopeApproved} · {new Intl.DateTimeFormat(language === "hi" ? "hi-IN" : "en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(approvalRecord.approvedAt))}
          </p>
        )}
        <footer>
          <span>{t.proposalDisclaimer}</span>
          <span>{t.proposalRightsFooter}</span>
          <span>{t.poweredBy}</span>
        </footer>
      </section>

      <footer className="page-footer">
        <div className="footer-main">
          <div className="footer-brand-block">
            <span className="footer-brand">NoGuess</span>
            <p>{t.footerTagline}</p>
          </div>
          <div className="footer-links">
            <strong>{t.explore}</strong>
            <a href="#how-it-works">{t.howNav}</a>
            <a href="#what-to-mention">{t.mentionNav}</a>
            <a href="/pro">{t.proNav}</a>
            <a href="/NoGuess-Round-1-Submission.pdf" target="_blank" rel="noreferrer">{t.planNav}</a>
          </div>
          <div className="footer-contact">
            <strong>{t.createdBy}</strong>
            <a href="mailto:dhruvvasvani624@gmail.com">dhruvvasvani624@gmail.com</a>
          </div>
          <div className="footer-social">
            <strong>{t.connect}</strong>
            <a href="https://github.com/dhruvvasvani" target="_blank" rel="noreferrer">GitHub ↗</a>
            <a href="https://www.linkedin.com/in/dhruv-vsv/" target="_blank" rel="noreferrer">LinkedIn ↗</a>
          </div>
        </div>
        <div className="footer-bottom">
          <span>{t.copyright}</span>
          <span>{t.degree}</span>
          <a href="https://github.com/dhruvvasvani" target="_blank" rel="noreferrer">GitHub</a>
          <a href="#privacy-note">{t.howWeHandleText}</a>
          <button className="clear-draft-button" type="button" onClick={clearDraft}>{t.clearDraft}</button>
        </div>
      </footer>
    </main>
  );
}
