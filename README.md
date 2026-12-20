# NoGuess

NoGuess turns a client message into an evidence-backed draft brief. **Instant Check** uses a deterministic Python rules engine at no Gemini cost. **Deep AI Review** is optional: when its backend and usage protection are configured, it sends the message to Gemini 2.5 Flash and verifies every cited phrase on the server before a finding can be Confirmed. If Deep AI is unavailable, the app returns a clearly labeled rule-scan fallback instead of an unhandled service-configuration error.

The app has no user accounts or billing. Drafts are autosaved in the browser's LocalStorage. Review messages are processed in memory and are not written to the app database or logged by the application code. Hosting providers may retain infrastructure metadata. Creating an approval link intentionally stores the edited brief and the client's response in Supabase; it does not store the original pasted message.

## Run locally

Requirements: Node.js 20.9 or newer and Python 3.10 or newer.

Install the frontend dependencies and start the FastAPI service in separate terminals:

```powershell
npm install
npm run dev
```

```powershell
cd backend
python -m pip install -r requirements.txt
$env:INTERNAL_API_TOKEN = [guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")
$env:INTERNAL_API_TOKEN
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Create `.env.local` in the repository root:

```dotenv
REVIEW_API_URL=http://127.0.0.1:8000/review
REVIEW_API_TOKEN=copy-the-generated-token-here

# Required for Deep AI rate limiting and approval links:
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SECRET_KEY=your-new-server-only-secret-key
```

Set `GEMINI_API_KEY` and optionally `GEMINI_MODEL=gemini-2.5-flash` in the FastAPI process environment to enable Deep AI locally. The Gemini key is not needed for Instant Check. Never use `NEXT_PUBLIC_*` variables for secrets. If an earlier Supabase service-role key was exposed, revoke it and use a newly generated Supabase Secret API key; do not paste credentials into source control, issues, or chat.

## Deploy

The frontend is hosted on Vercel and the FastAPI service is designed for Render.

1. Deploy this repository to Render using the root `render.yaml` blueprint. Configure `INTERNAL_API_TOKEN` and `GEMINI_API_KEY` as Render secrets. `GEMINI_MODEL` defaults to `gemini-2.5-flash`.
2. Apply [`supabase/migrations/20261220000000_noguess_approvals.sql`](supabase/migrations/20261220000000_noguess_approvals.sql) to the Supabase project used by the app.
3. In Vercel, configure `REVIEW_API_URL` as the Render URL ending in `/review`, and `REVIEW_API_TOKEN` with the same secret as Render's `INTERNAL_API_TOKEN`.
4. Add `SUPABASE_URL` and a newly generated `SUPABASE_SECRET_KEY` in Vercel. Supabase is required for Deep AI's hourly rate limit and for approval links. Keep `GEMINI_API_KEY` in Render only; remove any old Vercel copy after Render is configured.
5. Optionally set `NEXT_PUBLIC_SITE_URL` for social-share metadata, then redeploy Vercel.
6. Before a demo, visit the Render `/healthz` endpoint and wait for `{"status":"ok"}`. Render's free service may sleep and take time to wake up.

The browser calls only the same-origin Next.js Route Handler. It forwards requests to FastAPI using a server-only token; the browser never receives the Gemini or internal service credentials. FastAPI does not enable cross-origin browser access. Deep AI is limited to five reviews per hour per network. If Supabase cannot check the limit, no AI request is sent and the user receives the rule-scan fallback. Fast mode does not call Gemini.

## Review behavior

- Both modes accept 10–5,000 characters, including an optional client reply.
- FastAPI validates the input, classifies requirements as `confirmed`, `unclear`, or `missing`, scans common English/Hindi/Hinglish vague terms, and returns a rule-based brief and prioritized questions. If FastAPI is not configured or unavailable, the Next.js route returns its clearly labeled, limited TypeScript rule scan for either review button.
- Deep AI requests Gemini's structured JSON output, retries once on provider/network failure, and returns a clearly labeled deterministic rule review if Gemini, FastAPI, or required usage protection is unavailable. The five-per-hour AI limit remains enforced; when it cannot be checked, no Gemini request is sent.
- Python verifies quotes against the original text, corrects offsets when the model's offsets are wrong, and downgrades unsupported confirmations to `unclear` with a “no source” label. Offsets are emitted in JavaScript UTF-16 units for source highlighting.
- The editable brief includes only Confirmed findings with a verified source quote. Missing or unclear details remain “To be confirmed.”
- Rule checks are estimation aids, not legal, feasibility, or pricing advice. Always review the questions and findings with the client.

## Tests

```powershell
cd backend
python -m pytest -q
```

The golden dataset covers more than 15 English, Hindi, Hinglish, vague, missing, and contradictory examples, plus quote verification and source offsets.

## Stack and reuse disclosure

- UI and proxy: Next.js App Router, React, TypeScript, and browser LocalStorage.
- Backend: Python, FastAPI, Pydantic, and HTTPX.
- Optional AI: Google Gemini 2.5 Flash through the server-side Gemini API.
- Rate limiting and approval links: Supabase REST API.
- Python regex rules and test cases are project code; third-party packages remain under their respective licenses.
- There is no billing or paid-plan enforcement. Deep AI is opt-in and rate-limited for all users.

## Other project files

- [Round 1 submission PDF](public/NoGuess-Round-1-Submission.pdf)
- [Supabase approval and rate-limit migration](supabase/migrations/20261220000000_noguess_approvals.sql)
