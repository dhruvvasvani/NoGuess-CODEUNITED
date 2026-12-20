"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import type { ApprovalResponse } from "@/lib/approval-types";
import { messages, type AppLanguage } from "@/lib/messages";

export function ClientApproval({ token }: { token: string }) {
  const [approval, setApproval] = useState<ApprovalResponse | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [clientName, setClientName] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [language, setLanguage] = useState<AppLanguage>("en");
  const t = messages[language];

  useEffect(() => {
    let active = true;
    async function loadApproval() {
      try {
        const response = await fetch(`/api/approvals/${encodeURIComponent(token)}`, {
          cache: "no-store",
        });
        const payload = await response.json();
        if (!response.ok) {
          throw new Error(typeof payload?.error === "string" ? payload.error : messages.en.approvalLoadError);
        }
        if (!active) return;
        const loaded = payload as ApprovalResponse;
        setApproval(loaded);
        setLanguage(loaded.snapshot.language);
        setAnswers(loaded.answers ?? {});
        if (loaded.respondedAt) setSuccess(messages[loaded.snapshot.language].approvalSuccess);
      } catch (caught) {
        if (active) {
          setError(caught instanceof Error ? caught.message : messages.en.approvalLoadError);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    queueMicrotask(() => {
      try {
        const saved = window.localStorage.getItem("noguess-preferences");
        if (saved) {
          const preferences = JSON.parse(saved) as { theme?: "light" | "dark" };
          if (active && (preferences.theme === "light" || preferences.theme === "dark")) {
            setTheme(preferences.theme);
          }
        }
      } catch {
        window.localStorage.removeItem("noguess-preferences");
      }
    });
    void loadApproval();
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dataset.theme = theme;
  }, [language, theme]);

  async function submitApproval(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!approval) return;
    const required = approval.snapshot.questions.every((question) => answers[question.id]?.trim());
    if (!required) {
      setError(messages[language].answerRequired);
      setSuccess("");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const response = await fetch(`/api/approvals/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers, clientName, approved: true }),
      });
      const payload = await response.json();
      if (!response.ok) {
        if (payload?.code === "ALREADY_RESPONDED") {
          setError(messages[language].approvalAlreadySubmitted);
        } else if (payload?.code === "LINK_EXPIRED" || payload?.code === "INVALID_LINK") {
          setError(messages[language].approvalLoadError);
        } else {
          setError(typeof payload?.error === "string" ? payload.error : messages[language].approvalServerError);
        }
        return;
      }
      setApproval(payload as ApprovalResponse);
      setSuccess(messages[language].approvalSuccess);
    } catch {
      setError(messages[language].approvalServerError);
    } finally {
      setSubmitting(false);
    }
  }

  const dateLocale = language === "hi" ? "hi-IN" : "en-IN";
  const canRespond = Boolean(approval && !approval.respondedAt);

  return (
    <main className="approval-shell">
      <header className="approval-header">
        <Link className="brand" href="/" aria-label={t.home}>
          <span className="brand-mark">N</span>
          <span>NoGuess</span>
        </Link>
        <div className="appearance-controls">
          <span className="approval-language">{language === "hi" ? "हिन्दी" : "English"}</span>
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
      </header>

      {loading ? (
        <p className="approval-loading" role="status">{t.reviewing}</p>
      ) : !approval ? (
        <section className="approval-error-card" role="alert">
          <h1>{t.approvalPageTitle}</h1>
          <p>{error || t.approvalLoadError}</p>
        </section>
      ) : (
        <section className="approval-content">
          <div className="approval-intro">
            <span className="section-kicker">{t.poweredBy}</span>
            <h1>{approval.snapshot.projectName || t.approvalPageTitle}</h1>
            <p>{t.approvalPageIntro}</p>
            <p className="approval-bearer-warning">{t.approvalBearerWarning}</p>
          </div>

          {approval.respondedAt && (
            <div className={`approval-result-banner${approval.approvedAt ? " is-approved" : ""}`} role="status">
              <strong>{approval.approvedAt ? t.scopeApproved : t.scopeAnswered}</strong>
              {approval.clientName && <span> · {approval.clientName}</span>}
              {approval.approvedAt && (
                <time dateTime={approval.approvedAt}>
                  {new Intl.DateTimeFormat(dateLocale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(approval.approvedAt))}
                </time>
              )}
            </div>
          )}

          <article className="approval-card">
            <h2>{t.projectBrief}</h2>
            <pre>{approval.snapshot.brief}</pre>
          </article>
          {approval.snapshot.checklist && (
            <article className="approval-card">
              <h2>{t.deliverables}</h2>
              <pre>{approval.snapshot.checklist}</pre>
            </article>
          )}
          {approval.snapshot.scopeProtection.alerts.length > 0 && (
            <article className="approval-card approval-alerts">
              <h2>{t.alertTitle}</h2>
              {approval.snapshot.scopeProtection.alerts.map((alert) => (
                <p key={alert.id}>{alert.text}</p>
              ))}
            </article>
          )}
          {approval.snapshot.scopeProtection.milestones.length > 0 && (
            <article className="approval-card">
              <h2>{t.proposalMilestones}</h2>
              <ol className="approval-milestones">
                {approval.snapshot.scopeProtection.milestones.map((milestone) => (
                  <li key={`${milestone.title}-${milestone.date}`}>
                    <strong>{milestone.title}</strong>
                    <time>{milestone.date}</time>
                  </li>
                ))}
              </ol>
              <p>{approval.snapshot.scopeProtection.milestoneNote || t.milestoneNote}</p>
            </article>
          )}
          {approval.snapshot.includePaymentSplit && (
            <article className="approval-card">
              <h2>{t.proposalPaymentSplit}</h2>
              <p>{t.proposalPaymentSchedule}</p>
            </article>
          )}
          {approval.snapshot.outOfScopeClause && (
            <article className="approval-card approval-out-of-scope">
              <h2>{t.proposalOutOfScope}</h2>
              <p>{approval.snapshot.outOfScopeClause}</p>
            </article>
          )}

          <form className="approval-form" onSubmit={submitApproval}>
            <h2>{t.questionsForClient}</h2>
            <p>{t.approvalPageIntro}</p>
            {approval.snapshot.questions.map((question, index) => {
              const answer = answers[question.id] ?? "";
              const otherSelected = question.options?.some((option) =>
                (option === "Other" && answer.startsWith("Other:")) ||
                (option === "अन्य" && answer.startsWith("अन्य:")),
              ) ?? false;
              return (
                <div className="approval-question" key={question.id}>
                  <label htmlFor={`answer-${question.id}`}>
                    <span>{String(index + 1).padStart(2, "0")} · {question.priority === "High" ? t.high : question.priority === "Medium" ? t.medium : t.low}</span>
                    <strong>{question.text}</strong>
                  </label>
                  {question.options?.length && !otherSelected ? (
                    <select
                      id={`answer-${question.id}`}
                      value={answer}
                      disabled={!canRespond}
                      onChange={(event) => {
                        const selected = event.target.value;
                        const isOther = selected === "Other" || selected === "अन्य";
                        setAnswers((current) => ({
                          ...current,
                          [question.id]: isOther ? `${selected}: ` : selected,
                        }));
                      }}
                    >
                      <option value="">{t.selectAnswer}</option>
                      {question.options.map((option) => <option value={option} key={option}>{option}</option>)}
                    </select>
                  ) : otherSelected ? (
                    <input
                      autoFocus
                      id={`answer-${question.id}`}
                      maxLength={2000}
                      placeholder={t.otherAnswer}
                      value={answer.replace(/^(?:Other|अन्य):\s*/, "")}
                      disabled={!canRespond}
                      onChange={(event) => {
                        const prefix = answer.startsWith("अन्य:") ? "अन्य: " : "Other: ";
                        setAnswers((current) => ({ ...current, [question.id]: `${prefix}${event.target.value}` }));
                      }}
                    />
                  ) : (
                    <textarea
                      id={`answer-${question.id}`}
                      rows={3}
                      maxLength={2000}
                      placeholder={t.typeAnswer}
                      value={answer}
                      disabled={!canRespond}
                      onChange={(event) => setAnswers((current) => ({ ...current, [question.id]: event.target.value }))}
                    />
                  )}
                  {question.options?.length && otherSelected && (
                    <button
                      type="button"
                      className="approval-back-option"
                      onClick={() => setAnswers((current) => ({ ...current, [question.id]: "" }))}
                    >
                      {t.chooseOption}
                    </button>
                  )}
                </div>
              );
            })}

            {canRespond && (
              <>
                <div className="approval-question">
                  <label htmlFor="client-name">{t.approvalName}</label>
                  <input
                    id="client-name"
                    maxLength={120}
                    placeholder={t.approvalNamePlaceholder}
                    value={clientName}
                    onChange={(event) => setClientName(event.target.value)}
                  />
                </div>
                <button className="primary-button approval-submit" type="submit" disabled={submitting}>
                  {submitting ? t.submittingApproval : t.approveScope}
                </button>
              </>
            )}
            {(error || success) && (
              <p className={`feedback ${error ? "feedback-error" : "feedback-success"}`} role={error ? "alert" : "status"}>
                {error || success}
              </p>
            )}
          </form>

          <footer className="approval-footer">
            <span>{t.poweredBy}</span>
            <span>{t.linkExpires}: {new Intl.DateTimeFormat(dateLocale, { dateStyle: "medium" }).format(new Date(approval.expiresAt))}</span>
          </footer>
        </section>
      )}
    </main>
  );
}
