# NoGuess

NoGuess turns a vague project request into an editable, evidence-backed draft brief. It keeps exact source phrases beside findings, labels unstated or subjective details instead of filling them in, and prepares a checklist and prioritized client questions.

## Run locally

Requirements: Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Configure Gemini

Create `.env.local` in the project root:

```bash
GEMINI_API_KEY=your_server_side_api_key
GEMINI_MODEL=gemini-2.5-flash

# Required for Gemini review rate limiting and client approval links:
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_server_only_service_role_key
```

Keep both secrets server-side; never add them to a `NEXT_PUBLIC_*` variable or commit them. The Gemini key is read by the server Route Handler. Without a Gemini key, local rule-based reviews still work without Supabase. When Gemini is enabled, Supabase is required to enforce a limit of five AI reviews per hour per network. The app stores only a keyed hash of the client IP and its hourly attempt count for rate limiting, never the IP or chat text. If Supabase cannot verify the limit, the Gemini request is blocked.

### Set up Supabase rate limiting and approval storage

1. Create a Supabase project and set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`.
2. Apply [`supabase/migrations/20261220000000_noguess_approvals.sql`](supabase/migrations/20261220000000_noguess_approvals.sql) to that project.
3. Restart the dev server. The migration provides the hourly counter used by Gemini reviews and approval-link creation.

Links are bearer links: anyone who has the URL can view the shared brief and submit one response. Links expire after 30 days. Supabase stores the edited brief/checklist/questions, scope safeguards, and response/name/timestamps; it does not store the original pasted client message. The app has no user accounts or link revocation UI yet. Do not share passwords, payment details, or other sensitive information.

## Deploy to Vercel

1. Push this repository to GitHub.
2. In Vercel, choose **Add New → Project** and import the repository.
3. Add `GEMINI_API_KEY` and `GEMINI_MODEL` to the Vercel project environment variables.
4. To enable Gemini-backed reviews or approval links, add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, then apply the Supabase migration above.
5. Optionally set `NEXT_PUBLIC_SITE_URL` to the canonical public URL for social-share metadata. Vercel's `VERCEL_URL` is used when this is not set.
6. Keep the detected Next.js settings and select **Deploy**.

The current deployment can run the frontend and Gemini API route together on Vercel. A separate FastAPI/Render backend is not needed for this implementation.

## Round 1 submission

- [NoGuess Round 1 Submission PDF](public/NoGuess-Round-1-Submission.pdf)

## Current features

- Paste and review a client request (10–5,000 characters).
- Gemini 2.5 Flash structured extraction for project types, features, timelines, design constraints, ownership, and budget details.
- Verbatim quote verification and exact character-offset linking between highlighted source text and findings.
- A TypeScript regex scanner that flags common vague terms such as “modern,” “simple,” and “ASAP.”
- A local rule-only fallback for missing AI configuration, provider failures, and invalid AI output; fallback results are labeled and never invent confirmed facts.
- Bidirectional navigation: select a source quote or finding and the matching item is highlighted and brought into view.
- Confirmed / Unclear / Missing states; unverified or missing quotes cannot become confirmed facts.
- Editable draft brief, deliverables checklist, and prioritized client questions.
- Copy the complete brief or open prefilled full-brief WhatsApp and email drafts.
- English/Hindi interface, light/dark themes, animated intro, and reduced-motion support.
- Domain-specific blind-spot prompts, heuristic risk indicators, draft milestones, and editable out-of-scope wording. These are discussion aids, not price/feasibility estimates or legal advice.
- Client approval links with editable questions, one timestamped response, answer/status checking, and 30-day expiry. The original pasted message is excluded from the share snapshot.
- Branded, multi-page proposal PDF downloads directly. Pagination keeps requirement cards together where possible and text spacing is normalized; it includes quote-verified Confirmed items, an editable out-of-scope clause, optional draft milestones/payment split, and an approval timestamp when checked.
- Pro plan preview compares a free 7-day trial with 30-day (₹349) and 90-day (₹899) options. Prices are proposals only; checkout, billing, trial expiry, and plan limits are not implemented.
- Browser draft persistence in LocalStorage. The original request is sent to Gemini for analysis but is not saved in Supabase; shared edited snapshots and client responses are stored there when approval links are used.
- Answer-back review: paste a client reply to re-run the audit. New Confirmed items still require an exact source quote; reply quotes are linked into the combined conversation and conflicting answers are instructed to remain Unclear.
- A one-click sample review, an explicit warning not to paste secrets or personal data, a Clear draft control, a branded 404 page, and Open Graph/Twitter share metadata.

## Scope and next round

This Round 2 build sends requests to Gemini on the server and applies a deterministic quote-verification gate before any Confirmed finding is displayed. A missing or mismatched quote is downgraded to Unclear. Check every classification and question with the client.

## Round 2 implementation status

| Planned item | Status | Implementation |
|---|---|---|
| Next.js App Router UI | Done | One-page product site, split-pane review workspace, and live demo |
| TypeScript typed client state | Done | React state and typed review models |
| Browser draft privacy | Done | Browser LocalStorage autosave; approval snapshots are stored in Supabase only when explicitly shared |
| Gemini structured extraction | Done | Server Route Handler calls Gemini with structured JSON output |
| Verbatim quote gate | Done | Server verifies exact substrings, recomputes offsets, and downgrades invalid Confirmed items |
| Bidirectional offset linking | Done | Findings activate source highlights and source highlights activate findings |
| Editable brief and checklist | Done | Inline editors generated from review results |
| Severity-ranked questions | Done | Gemini priority fields plus High/Medium/Low sorting |
| WhatsApp and email copy | Done | Copy actions format questions for both channels |
| English/Hindi and light/dark UI | Done | English is the default; preferences persist in LocalStorage |
| Motion-led three-step introduction | Done | Scroll story, progress bar, reduced-motion support |
| Input limits | Done | 10–5,000 character validation |
| Gemini timeout/retry | Done | One retry for network errors and provider 429/5xx responses; unusable AI output falls back to local rules |
| Vague-term scanner | Done | TypeScript regex rules flag known vague wording alongside AI findings |
| API-failure fallback | Done | Missing AI configuration, provider errors, and invalid output return a clearly labeled local rule scan |
| Domain safeguards and risk indicators | Done | Rule-based e-commerce, portfolio, and mobile checklists; indicators are not market estimates |
| Client approval storage | Implemented; deployment setup required | Supabase REST API, service-role-only RLS, hashed bearer tokens, 30-day expiry, and hourly link-creation limit; apply migration and configure secrets |
| Client response page | Implemented; deployment setup required | Public, no-login response page; one submission per link |
| Proposal export | Done | Branded browser print view; user saves it as PDF |
| FastAPI/Pydantic backend | Not used | Current backend is a Next.js server Route Handler |
| Python rule engine | Not used | The rule scanner and fallback are implemented in TypeScript in the current Next.js app |
| Zustand | Not used | React state plus LocalStorage is used in this implementation |
| pytest | Not done | Automated Python golden-dataset tests have not been added |
| Public GitHub/deployment | Pending user action | Repository push and Vercel environment/deployment setup |

## Round 3 status and remaining work

The client answer link, proposal export, and a workbench answer-back pass are implemented. The following work remains:

1. **Contradiction and answer matching hardening** — current reply handling relies on Gemini instructions and quote verification; it is not a deterministic answer-to-question matcher.
2. **Hinglish and informal chat hardening** — broader extraction support and tests for fragmented, typo-heavy, and mixed-language messages.
3. **Golden dataset and measurable checks** — at least 15 messy/ambiguous/contradictory cases; verify every Confirmed quote, no unsupported brief facts, vague-term coverage, and pre-scan latency. No Python `pytest` suite exists because this implementation is TypeScript.
4. **Scope-change comparison** — compare a new message with an approved brief and identify additions; not implemented.
5. **Chat/audio import and pricing benchmarks** — not implemented. Current risk indicators are simple rules, not market data.
6. **SaaS accounts, revocation, billing, and team plans** — not implemented; links are bearer URLs without freelancer authentication.
7. **Full accessibility audit and final demo evidence** — keyboard/screen-reader review, live end-to-end testing, walkthrough recording, and deployment warm-up remain.

## Accuracy of the proposed versus implemented stack

The product currently uses Next.js App Router, React, TypeScript, Tailwind CSS, browser LocalStorage, and Next.js server Route Handlers. Gemini is accessed server-side; Supabase is accessed via REST for approval links. The vague-term scanner and rule-only fallback are implemented in TypeScript, not Python. The originally proposed FastAPI, Pydantic v2, Zustand, and pytest are not installed or used in this build. Disclose this stack difference rather than claiming the proposed Python technologies are implemented.
