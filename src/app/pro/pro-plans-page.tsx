"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { messages, type AppLanguage } from "@/lib/messages";

type Theme = "light" | "dark";

const planCopy = {
  en: {
    kicker: "NO GUESSING. CLEARER PROJECTS.",
    title: "Pick the time that works for you.",
    intro:
      "Try the core workflow, then choose a longer access period if NoGuess fits how you work.",
    basic: "Basic trial",
    trialDuration: "7 days",
    free: "Free",
    trialDescription: "Try the complete NoGuess workflow for one week.",
    trialCta: "Try NoGuess",
    monthly: "Pro · 30 days",
    monthlyDuration: "30 days",
    monthlyDescription: "One 30-day access period for your client work.",
    monthlyCta: "Ask about 30 days",
    quarterly: "Pro · 90 days",
    quarterlyDuration: "90 days",
    quarterlyDescription: "Three months of access at a lower effective monthly price.",
    quarterlyCta: "Ask about 90 days",
    bestValue: "Best value",
    per30Days: "per 30 days",
    total90Days: "total for 90 days",
    effectiveMonthly: "About ₹300 per month",
    save: "Save ₹148 vs three 30-day periods",
    included: "Included",
    trialBadge: "Start here",
    compareTitle: "Compare what is included",
    compareIntro:
      "All options include the same core tools; the difference is the access period.",
    feature: "Feature",
    aiReview: "AI review with Confirmed, Unclear, and Missing states",
    ruleFallback: "Local rules backup when AI is unavailable",
    quoteCheck: "Word-for-word source quote checks",
    bilingual: "English and Hindi interface",
    editableBrief: "Editable brief, checklist, and client questions",
    sharing: "Copy, PDF, WhatsApp, and email sharing",
    scopeTools: "Domain blind spots, risk flags, and draft milestones",
    approval: "Client approval link and timestamp",
    approvalNote: "Requires Supabase setup",
    priceNote:
      "These are proposed prices. Checkout, billing, trial expiry, and plan limits are not active yet; no payment is taken here. Contact us to discuss a Pro plan.",
    contact: "Contact",
    returnHome: "Back to NoGuess",
    monthlySubject: "NoGuess Pro - 30-day plan",
    quarterlySubject: "NoGuess Pro - 90-day plan",
  },
  hi: {
    kicker: "अनुमान कम, प्रोजेक्ट ज़्यादा साफ़।",
    title: "अपने लिए सही अवधि चुनें।",
    intro:
      "पहले मुख्य काम आज़माएँ। NoGuess आपके काम आए, तो लंबी अवधि चुनें।",
    basic: "बेसिक ट्रायल",
    trialDuration: "7 दिन",
    free: "मुफ़्त",
    trialDescription: "एक हफ़्ते के लिए NoGuess का पूरा मुख्य तरीका आज़माएँ।",
    trialCta: "NoGuess आज़माएँ",
    monthly: "प्रो · 30 दिन",
    monthlyDuration: "30 दिन",
    monthlyDescription: "क्लाइंट के काम के लिए 30 दिन की पहुँच।",
    monthlyCta: "30 दिन की जानकारी लें",
    quarterly: "प्रो · 90 दिन",
    quarterlyDuration: "90 दिन",
    quarterlyDescription: "तीन महीने की पहुँच, कम औसत मासिक कीमत पर।",
    quarterlyCta: "90 दिन की जानकारी लें",
    bestValue: "सबसे किफ़ायती",
    per30Days: "हर 30 दिन के लिए",
    total90Days: "90 दिनों की कुल कीमत",
    effectiveMonthly: "लगभग ₹300 प्रति माह",
    save: "तीन 30-दिन की अवधियों से ₹148 की बचत",
    included: "शामिल",
    trialBadge: "यहाँ से शुरू करें",
    compareTitle: "शामिल सुविधाओं की तुलना",
    compareIntro:
      "हर विकल्प में वही मुख्य सुविधाएँ हैं; अंतर केवल पहुँच की अवधि का है।",
    feature: "सुविधा",
    aiReview: "पुष्ट, अस्पष्ट और छूटी ज़रूरतों की AI समीक्षा",
    ruleFallback: "AI उपलब्ध न होने पर स्थानीय नियमों से जाँच",
    quoteCheck: "मूल संदेश से शब्द-दर-शब्द उद्धरण जाँच",
    bilingual: "अंग्रेज़ी और हिंदी इंटरफ़ेस",
    editableBrief: "बदलने योग्य ब्रीफ़, चेकलिस्ट और क्लाइंट सवाल",
    sharing: "कॉपी, PDF, WhatsApp और ईमेल से साझा करना",
    scopeTools: "काम के प्रकार की जाँच, जोखिम संकेत और शुरुआती माइलस्टोन",
    approval: "क्लाइंट स्वीकृति लिंक और समय",
    approvalNote: "Supabase सेटअप ज़रूरी",
    priceNote:
      "ये प्रस्तावित कीमतें हैं। भुगतान, बिलिंग, ट्रायल की अवधि और प्लान सीमाएँ अभी चालू नहीं हैं; यहाँ कोई भुगतान नहीं लिया जाता। प्रो प्लान पर बात करने के लिए संपर्क करें।",
    contact: "संपर्क",
    returnHome: "NoGuess पर वापस जाएँ",
    monthlySubject: "NoGuess Pro - 30-day plan",
    quarterlySubject: "NoGuess Pro - 90-day plan",
  },
} as const;

const featureKeys = [
  "aiReview",
  "ruleFallback",
  "quoteCheck",
  "bilingual",
  "editableBrief",
  "sharing",
  "scopeTools",
  "approval",
] as const;

function isLanguage(value: unknown): value is AppLanguage {
  return value === "en" || value === "hi";
}

function isTheme(value: unknown): value is Theme {
  return value === "light" || value === "dark";
}

export function ProPlansPage() {
  const [language, setLanguage] = useState<AppLanguage>("en");
  const [theme, setTheme] = useState<Theme>("light");
  const copy = planCopy[language];
  const shared = messages[language];

  useEffect(() => {
    queueMicrotask(() => {
      const stored = window.localStorage.getItem("noguess-preferences");
      if (stored) {
        try {
          const preferences: unknown = JSON.parse(stored);
          if (typeof preferences === "object" && preferences !== null) {
            const saved = preferences as { language?: unknown; theme?: unknown };
            if (isLanguage(saved.language)) setLanguage(saved.language);
            if (isTheme(saved.theme)) setTheme(saved.theme);
          }
        } catch (error) {
          console.error("Could not read NoGuess appearance preferences.", error);
        }
      }
    });
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem(
      "noguess-preferences",
      JSON.stringify({ language, theme }),
    );
  }, [language, theme]);

  const monthlyMail = `mailto:dhruvvasvani624@gmail.com?subject=${encodeURIComponent(copy.monthlySubject)}`;
  const quarterlyMail = `mailto:dhruvvasvani624@gmail.com?subject=${encodeURIComponent(copy.quarterlySubject)}`;

  return (
    <main className="app-shell pro-page">
      <header className="topbar">
        <Link className="brand" href="/" aria-label={shared.home}>
          <span className="brand-mark brand-mark-image">
            <Image src="/noguess-icon.png" alt="" width={36} height={36} priority />
          </span>
          <span>NoGuess</span>
        </Link>
        <div className="topbar-right">
          <nav className="header-nav" aria-label={shared.mainNavigation}>
            <Link className="github-link" href="/#how-it-works">{shared.howNav}</Link>
            <Link className="github-link" href="/#what-to-mention">{shared.mentionNav}</Link>
            <Link className="github-link" href="/#faq-title">{shared.faqNav}</Link>
            <Link className="github-link is-current" href="/pro" aria-current="page">{shared.proNav}</Link>
          </nav>
          <div className="appearance-controls">
            <label className="language-control">
              <span className="sr-only">{shared.language}</span>
              <select
                aria-label={shared.language}
                value={language}
                onChange={(event) => setLanguage(event.target.value as AppLanguage)}
              >
                <option value="en">English</option>
                <option value="hi">हिन्दी</option>
              </select>
            </label>
            <button
              className="theme-toggle"
              type="button"
              aria-pressed={theme === "dark"}
              aria-label={theme === "dark" ? shared.themeToLight : shared.themeToDark}
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              <span aria-hidden="true">{theme === "dark" ? "☀" : "☾"}</span>
              {theme === "dark" ? shared.light : shared.dark}
            </button>
          </div>
          <Link className="header-demo-button" href="/#demo">{shared.tryFree} <span aria-hidden="true">→</span></Link>
        </div>
      </header>

      <section className="pro-hero" aria-labelledby="pro-title">
        <span className="pro-kicker">{copy.kicker}</span>
        <h1 id="pro-title">{copy.title}</h1>
        <p>{copy.intro}</p>
      </section>

      <section className="pro-plan-grid" aria-label={copy.compareTitle}>
        <article className="pro-plan-card">
          <span className="pro-plan-badge">{copy.trialBadge}</span>
          <h2>{copy.basic}</h2>
          <p className="pro-plan-description">{copy.trialDescription}</p>
          <p className="pro-price">{copy.free}</p>
          <p className="pro-duration">{copy.trialDuration}</p>
          <Link className="pro-plan-cta pro-trial-cta" href="/#demo">{copy.trialCta}</Link>
        </article>
        <article className="pro-plan-card">
          <h2>{copy.monthly}</h2>
          <p className="pro-plan-description">{copy.monthlyDescription}</p>
          <p className="pro-price">₹349</p>
          <p className="pro-duration">{copy.per30Days}</p>
          <a className="pro-plan-cta" href={monthlyMail}>{copy.monthlyCta}</a>
        </article>
        <article className="pro-plan-card is-featured">
          <span className="pro-plan-badge">{copy.bestValue}</span>
          <h2>{copy.quarterly}</h2>
          <p className="pro-plan-description">{copy.quarterlyDescription}</p>
          <p className="pro-price">₹899</p>
          <p className="pro-duration">{copy.total90Days}</p>
          <p className="pro-savings">{copy.effectiveMonthly} · {copy.save}</p>
          <a className="pro-plan-cta" href={quarterlyMail}>{copy.quarterlyCta}</a>
        </article>
      </section>

      <section className="pro-comparison" aria-labelledby="pro-comparison-title">
        <div className="pro-section-heading">
          <h2 id="pro-comparison-title">{copy.compareTitle}</h2>
          <p>{copy.compareIntro}</p>
        </div>
        <div className="pro-table-wrap" role="region" aria-label={copy.compareTitle} tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th scope="col">{copy.feature}</th>
                <th scope="col">{copy.basic}<span>{copy.trialDuration}</span></th>
                <th scope="col">{copy.monthly}<span>₹349 · {copy.monthlyDuration}</span></th>
                <th scope="col">{copy.quarterly}<span>₹899 · {copy.quarterlyDuration}</span></th>
              </tr>
            </thead>
            <tbody>
              {featureKeys.map((key) => (
                <tr key={key}>
                  <th scope="row">{copy[key]}</th>
                  {[0, 1, 2].map((plan) => (
                    <td key={plan}>
                      <span className="pro-included" aria-label={copy.included}>✓</span>
                      {key === "approval" && <small>{copy.approvalNote}</small>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="pro-price-note">{copy.priceNote}</p>
      </section>

      <footer className="pro-footer">
        <Link href="/">{copy.returnHome}</Link>
        <a href="mailto:dhruvvasvani624@gmail.com">{copy.contact}: dhruvvasvani624@gmail.com</a>
      </footer>
    </main>
  );
}
