"use client";

import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { messages, type AppLanguage } from "@/lib/messages";

function StoryStep({
  index,
  active,
  title,
  copy,
  onEnter,
}: {
  index: number;
  active: boolean;
  title: string;
  copy: string;
  onEnter: (index: number) => void;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const inView = useInView(ref, { margin: "-38% 0px -38% 0px" });

  useEffect(() => {
    if (inView) onEnter(index);
  }, [inView, index, onEnter]);

  return (
    <motion.article
      ref={ref}
      className={`story-step${active ? " is-active" : ""}`}
      initial={{ opacity: 0.4, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ type: "spring", stiffness: 220, damping: 26 }}
      aria-current={active ? "step" : undefined}
    >
      <span className="story-step-index">0{index + 1}</span>
      <div>
        <h3>{title}</h3>
        <p>{copy}</p>
      </div>
    </motion.article>
  );
}

function StoryPreview({ step, language }: { step: number; language: AppLanguage }) {
  const t = messages[language];

  return (
    <div className="story-preview-card" aria-live="polite">
      <div className="story-preview-header">
        <span className="story-live-dot" />
        <span>{t.storyPreviewLabel}</span>
        <span className="story-preview-count">0{step + 1} / 03</span>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          className="story-preview-content"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
        >
          {step === 0 && (
            <div className="story-chat-preview">
              <span className="story-preview-kicker">{t.storyRawTitle}</span>
              <div className="story-chat-bubble">
                {language === "hi" ? (
                  <>
                    जूतों की दुकान <mark className="story-vague-mark">आधुनिक</mark> चाहिए।
                    <mark className="story-vague-mark"> जल्दी</mark> बना दें—checkout बाद में तय कर लेंगे।
                  </>
                ) : (
                  <>
                    Need a <mark className="story-vague-mark">modern</mark> shoe store
                    <mark className="story-vague-mark"> quickly</mark>. Keep it simple—we can decide checkout later.
                  </>
                )}
              </div>
              <div className="story-chat-meta">{t.storyChatMeta}</div>
            </div>
          )}
          {step === 1 && (
            <div className="story-check-preview">
              <span className="story-preview-kicker">{t.storyReviewTitle}</span>
              <div className="story-check-row is-clear">
                <span aria-hidden="true">✓</span><p>{t.storyClear}</p>
              </div>
              <div className="story-check-row is-unclear">
                <span aria-hidden="true">!</span><p>{t.storyUnclear}</p>
              </div>
              <div className="story-check-row is-missing">
                <span aria-hidden="true">?</span><p>{t.storyMissing}</p>
              </div>
            </div>
          )}
          {step === 2 && (
            <div className="story-approval-preview">
              <span className="story-preview-kicker">{t.storyApprovalTitle}</span>
              <div className="story-question-card">
                <span>01 · {language === "hi" ? "ज़रूरी सवाल" : "IMPORTANT QUESTION"}</span>
                <p>{t.storyApprovalQuestion}</p>
                <small>{t.storyApprovalAnswer}</small>
              </div>
              <motion.div
                className="story-approval-confirmed"
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ type: "spring", stiffness: 220, damping: 24, delay: 0.12 }}
              >
                <span aria-hidden="true">✓</span>
                {t.storyApprovalDone}
              </motion.div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
      <div className="story-preview-progress" aria-hidden="true">
        {[0, 1, 2].map((index) => (
          <span className={index <= step ? "is-done" : ""} key={index} />
        ))}
      </div>
    </div>
  );
}

export function HeroPreview({ language }: { language: AppLanguage }) {
  const [showAfter, setShowAfter] = useState(true);
  const reduceMotion = useReducedMotion();
  const t = messages[language];

  return (
    <motion.aside
      className="hero-preview-card"
      initial={reduceMotion ? false : { opacity: 0, y: 22 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 220, damping: 26, delay: 0.3 }}
      aria-label={t.storyPreviewLabel}
    >
      <div className="hero-preview-heading">
        <div>
          <span className="hero-preview-kicker">{t.heroExampleLabel}</span>
          <strong>NoGuess</strong>
        </div>
        <div className="hero-preview-toggle" role="group" aria-label={t.storyPreviewLabel}>
          <button type="button" aria-pressed={!showAfter} onClick={() => setShowAfter(false)}>
            {t.heroBefore.split("·")[0].trim()}
          </button>
          <button type="button" aria-pressed={showAfter} onClick={() => setShowAfter(true)}>
            {t.heroAfter.split("·")[0].trim()}
          </button>
        </div>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        {showAfter ? (
          <motion.div
            className="hero-preview-panel"
            key="after"
            initial={reduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.2 }}
          >
            <p className="hero-preview-panel-title">{t.heroAfter}</p>
            <div className="hero-preview-status is-confirmed">
              <span aria-hidden="true">✓</span>
              <p>{t.storyClear}</p>
              <strong>{t.statusConfirmed}</strong>
            </div>
            <div className="hero-preview-status is-unclear">
              <span aria-hidden="true">!</span>
              <p>{t.storyUnclear}</p>
              <strong>{t.statusUnclear}</strong>
            </div>
            <div className="hero-preview-status is-missing">
              <span aria-hidden="true">?</span>
              <p>{t.storyMissing}</p>
              <strong>{t.statusMissing}</strong>
            </div>
            <div className="hero-preview-result-note">
              <span aria-hidden="true">↗</span>
              {t.storyStepThreeCopy}
            </div>
          </motion.div>
        ) : (
          <motion.div
            className="hero-preview-panel"
            key="before"
            initial={reduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.2 }}
          >
            <p className="hero-preview-panel-title">{t.heroBefore}</p>
            <div className="hero-preview-message">
              <span>{t.heroExampleLabel}</span>
              <p>{t.storyRawText}</p>
            </div>
            <p className="hero-preview-note">{t.storyStepTwoCopy}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.aside>
  );
}

export function ScrollStory({ language }: { language: AppLanguage }) {
  const [activeStep, setActiveStep] = useState(0);
  const t = messages[language];

  return (
    <section className="story-section" id="how-it-works" aria-labelledby="how-title">
      <div className="section-heading">
        <span>{t.storyKicker}</span>
        <h2 id="how-title">{t.storyTitle}</h2>
        <p>{t.storyCopy}</p>
      </div>
      <div className="story-layout">
        <div className="story-steps">
          {[t.storyStepOneTitle, t.storyStepTwoTitle, t.storyStepThreeTitle].map((title, index) => {
            const copy = [t.storyStepOneCopy, t.storyStepTwoCopy, t.storyStepThreeCopy][index];
            return (
              <StoryStep
                active={activeStep === index}
                copy={copy}
                index={index}
                key={title}
                onEnter={setActiveStep}
                title={title}
              />
            );
          })}
        </div>
        <aside className="story-preview-sticky" aria-label={t.storyPreviewLabel}>
          <StoryPreview step={activeStep} language={language} />
        </aside>
      </div>
    </section>
  );
}
