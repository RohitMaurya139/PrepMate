# PrepMate

AI interview preparation: keep up to five resumes, get them ATS-scored, match any
of them against a job description (after a free keyword check), run a voice-driven
mock interview with an AI avatar (choose the
difficulty, length and target company), receive a scored report with a model
answer for every question, track your progress on the dashboard, and generate a
personalised learning roadmap. The resume builder autosaves drafts and can
rewrite sections with AI. Paid for with a virtual "interview coin" balance,
charged server-side and topped up through Razorpay.

---

## Architecture

```
                React 19 + Vite + Tailwind (frontend)
                          |  axios, cookies
                          v
                  API gateway  :8000
                  session auth, rate limiting, proxying
        ____________|______|______|______|____________
       |            |             |            |      |
     auth        resume      interview     roadmap  billing
     :8001        :8002        :8003        :8004    :8005
       |____________|_____________|____________|_______|
                          |                 |
                      MongoDB            Redis
```

**The gateway is the only place identity enters the system.** It resolves the
session cookie against Redis and injects `x-user-id` downstream; the services
perform no authentication of their own and trust that header. Any
client-supplied copy of it is stripped at the edge.

| Service | Responsibility |
|---|---|
| `gateway` | CORS, session auth, rate limiting, request routing |
| `auth` | Firebase sign-in, sessions, the coin ledger (internal spend / refund / credit) |
| `resume` | PDF text extraction, a resume library (up to five per account, one default), ATS analysis, job-description matching with a free keyword preview, AI writing assistant |
| `interview` | LangGraph agents: question generation (difficulty, length, company), per-answer feedback with a model answer, final report |
| `roadmap` | LangGraph pipeline: roadmap generation, then resource lookup (YouTube results cached, searches paused when the quota runs out, documentation links checked before saving) |
| `billing` | Razorpay orders, payment verification, coin delivery, the public price list |

### AI providers: Groq first, Gemini as the fallback

Every AI call goes through a small, dependency-free router in `backend/shared/llm`.
It tries an ordered chain of models (by default Groq `openai/gpt-oss-120b`, then
Gemini `gemini-3.6-flash`, then `gemini-flash-latest`) and returns the first
usable answer:

- A rate limit, outage, timeout, retired model, rejected key **or an unreadable
  reply** from one model falls straight through to the next one.
- A failing model is kept out of rotation for a while (a circuit breaker), so a
  rate-limited or retired model does not slow down every request.
- Only when the whole chain has failed does the router wait, and only for
  failures waiting can fix, within a per-call deadline that keeps each request
  under the gateway's 120 s AI timeout.
- Gemini is called over its REST API in JSON mode. A model that rejects the
  configured thinking level is retried without it automatically.

Each service logs its chain at boot, e.g.
`[interview] LLM chain: groq:openai/gpt-oss-120b -> gemini:gemini-3.6-flash -> gemini:gemini-flash-latest`.

### How resume scoring works

A resume is marked out of 100 for fresher and entry-level roles, and the model never writes the number:

1. **Checks in code** (`backend/services/resume/analysis/checks.js`): the page count and link annotations from the PDF, contact details, profile links, standard and spaced-out headings, bullets with numbers, duty phrasing ("Responsible for…"), first-person "I", date formats, personal details such as date of birth or father's name, soft skills listed as skills, a declaration section, and text addressed to AI screeners.
2. **Two model calls in parallel** (`agents/resume.agent.js`): one reads the resume into structured sections with bullets kept verbatim; the other rates impact, projects and skills on anchored 0–4 scales, quoting the line it judged, and lists issues, strengths and rewrites. The resume is passed as delimited, untrusted data, and both calls ask for a strict JSON schema, falling back to plain JSON mode on a provider that rejects it.
3. **Marks in code** (`analysis/marks.js`): ATS readability 15, contact and links 10, impact and evidence 25, projects and internships 20, skills for the target role 15, education 5, writing and hygiene 10. Bands start at 85 (Interview-ready), 70 (Good) and 50 (Getting there). Quotes are checked against the PDF text, rewrites that invent numbers are dropped, model issues that repeat a check are removed, and every issue carries the marks fixing it would earn.

Reports are saved in `resumeanalyses`, and uploading the same text for the same target role again returns the saved report without charging. The `Resume` document keeps the latest report in `report`, plus the flat fields that interviews, roadmaps, JD Match and the builder import read. `DELETE /api/resume` removes the default resume and its reports (`DELETE /api/resume/library/:id` removes any one). A resume analysed before the marking scheme gets one free re-score from its stored text through `POST /api/resume/upgrade-report`; the page-count and link checks are skipped because they need the PDF. Bump `RUBRIC_VERSION` whenever weights, anchors or prompts change.

On Groq's free tier (8,000 tokens per minute) one analysis uses a large share of the budget, so busy periods show up as "AI service is busy" retries. A paid tier, or a second model in `GROQ_MODEL`, gives the scorer headroom. `node backend/scripts/seed-scorer-report.mjs --user=<id>` seeds a report without an API key; the UI tests use it.

### Coins are charged by the server

The AI services charge coins themselves, through the auth service's internal
API, **after** validating the request and **before** doing the paid work, and
refund the exact charge if the work fails. When the work succeeds they settle
the charge, which makes it final. A charge that is never settled, because the
service crashed or was stopped mid-request, is refunded by the auth service's
sweep once the 15-minute refund window has passed. Prices live in `backend/shared/pricing.js`
and are published by `GET /api/billing/plans`, so the browser never chooses a price:

| Action | Coins |
|---|---|
| AI interview (3 / 6 / 10 questions) | 30 / 50 / 80 |
| Resume analysis | 10 |
| Adding a resume without analysis, JD match keyword preview | free |
| Roadmap generation | 20 |
| JD match analysis | 10 |
| AI writing assistant: rewrite a section (2–3 options) | 5 |
| Resume builder: rewrite one bullet (improve, shorten or add impact) | 2 |
| Resume builder: review (score and what to fix) | 5 |
| Resume builder: tailor to a job | 10 |
| Resume builder: import, saved resumes, writing checks, PDF and Word downloads | free |

---

## Running locally (no Docker required)

Docker Desktop is **not** needed. One command starts all six services plus a
Redis stand-in:

```bash
cd backend
npm install          # once
npm run dev
```

This starts an in-memory Redis on `127.0.0.1:6379` (skipped if something is
already listening there), then every service and the gateway, streaming their
logs with colour-coded prefixes. Ctrl+C stops everything.

Then, in a second terminal:

```bash
cd frontend
npm install          # once
npm run dev
```

### About the bundled Redis

`backend/scripts/dev-redis.mjs` is a small Redis-compatible server written in
plain Node. It speaks real RESP over a real TCP socket, so the application code,
the `ioredis` client and the command semantics are identical to production —
only the storage is in-memory and non-persistent.

**It is a development and test tool only.** In production point `REDIS_URL` at a
real Redis (ElastiCache). If you do have Docker, `docker compose up --build`
runs the whole stack in containers instead.

---

## Testing

```bash
cd backend
npm run test:unit     # fast unit tests: LLM router, Gemini client, coins, pricing, prompts, sessions, errors, env, roadmap normalising, link safety, YouTube quota
npm test              # full end-to-end suite, including the AI features
npm run test:smoke    # same, minus the slow LLM-backed tests
npm test -- --verbose # stream service logs while testing
E2E_REQUIRE_PDF=1 npm test  # fail the PDF tests, instead of skipping them, when Chromium can't start

cd ../frontend
npm run test:unit       # resume builder model (drafts and sync rules, fit, writing checks, tailoring, Word export), profile links, pending payments
npm run test:templates  # prints every resume template to PDF in Chrome and checks pages, text and links
```

To run the AI tests against Gemini alone (proving the fallback can serve every
feature), set `LLM_PROVIDERS=gemini` in the shell first: `LLM_PROVIDERS=gemini npm test`
in bash, or `$env:LLM_PROVIDERS="gemini"; npm test` in PowerShell. Variables
exported in the shell take precedence over the `.env` files.

The end-to-end suite starts the real stack as child processes and drives it over HTTP
through the gateway, exactly as the browser does. Almost nothing is mocked: real
Express, real proxying, real MongoDB, real Redis, real Groq and Gemini calls. The
one stand-in is YouTube search, served by a stub inside the test process, because
every run used to spend the real daily search quota.

It covers health and service wiring, authentication, the security regressions
listed below, the coin economy (including concurrency), input validation, resume
analysis, the resume library (default rules, ownership, the five-resume cap and the
free keyword preview), the full interview lifecycle, roadmap generation and ownership,
payment verification and idempotency, and dashboard aggregation.

The resume-personalised variants of the interview and roadmap flows are checked
with a deliberately unusual seeded resume (Elixir/OTP for a role that otherwise
produces Node/Express questions). That makes the assertion discriminating: if
the questions mention the BEAM or GenStage, the resume genuinely reached the
prompt; a passing test cannot be explained by the role alone.

Sign-in is the one thing that cannot be automated — it needs a Google ID token
minted in a browser — so the suite seeds a user and a session directly, which is
exactly what the auth service writes on a successful login, then exercises every
authenticated route through the gateway. Test data is cleaned up afterwards.

### Browser (UI) tests

```bash
# terminal 1
cd backend  && FRONTEND_URL=http://localhost:5174 node scripts/dev.mjs
# terminal 2
cd frontend && VITE_BACKEND_URL=http://localhost:8000 npx vite --port 5174
# terminal 3
cd frontend && npm run test:ui          # add --headed to watch it run
```

Drives the real app in your locally installed Chrome through `playwright-core`
(no browser download). It walks the landing page, dashboard, resume builder and
preview, scorer, roadmap, billing, a full interview turn and sign-out, checking
each page for uncaught exceptions, console errors and failed requests, and
writing a screenshot per step to `frontend/tests/screenshots/`.

Google sign-in needs a Firebase popup and cannot be automated, so the suite
seeds a session with `backend/scripts/dev-login.mjs` -- the same records a real
login leaves behind -- and cleans up afterwards. That script is also handy on
its own when you want to click around the UI without signing in:

```bash
cd backend && node scripts/dev-login.mjs            # prints a cookie snippet
cd backend && node scripts/dev-login.mjs --cleanup  # remove the test user
```

### When the AI features stop working

Providers retire hosted models on a rolling basis, and a retired id fails every
request with a 404 that is easy to mistake for a prompt or parsing problem. The
fallback chain hides a single failing model from users, so check the logs for
`llm ... failed` lines and run:

```bash
cd backend
node scripts/check-llm.mjs                    # Groq and Gemini
node scripts/check-llm.mjs --provider=gemini   # one provider
```

This lists the models each API key can currently use, flags the configured ones,
and sends a live JSON test to each. Rate limits and "high demand" 503s are shown
as warnings, because the router already falls through when they happen. To
switch models, set `GROQ_MODEL` / `GEMINI_MODEL` (comma-separated lists, tried in
order) in the resume, interview and roadmap `.env` files — no code change needed.

---

## Configuration

Every service has a `.env.example` listing its variables with explanations.
Copy each to `.env` and fill it in:

```bash
cd backend
cp gateway/.env.example gateway/.env
cp services/auth/.env.example services/auth/.env
# ...and so on for resume, interview, roadmap, billing
cp ../frontend/.env.example ../frontend/.env
```

Two variables are worth calling out:

- **`INTERNAL_API_SECRET`** — shared by `auth`, `billing`, `resume`, `interview`
  and `roadmap`: billing credits coins after verifying a payment, and the AI
  services charge and refund coins around paid work. **Required everywhere,
  with no default**: while it is blank the internal coin API refuses every
  call. `npm run dev` generates a temporary one automatically, and
  `docker compose up` refuses to start without it (export it, or put it in
  `backend/.env`). Generate a real one with
  `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
- **`COOKIE_SECURE` / `COOKIE_SAME_SITE`** — default to secure cookies when
  `NODE_ENV=production` and plain ones otherwise, so sign-in works over
  `http://localhost`. Set both explicitly when the frontend and API are on
  different sites.

The AI services (resume, interview, roadmap) read the provider settings below.
At least one API key is required; a provider without a key is skipped.

| Variable | Default | Purpose |
|---|---|---|
| `LLM_PROVIDERS` | `groq,gemini` | Provider order |
| `GROQ_API_KEY` | — | Groq key |
| `GROQ_MODEL` | `openai/gpt-oss-120b` | Comma-separated, tried in order |
| `GEMINI_API_KEY` or `GOOGLE_API_KEY` | — | Gemini key (either name works) |
| `GEMINI_MODEL` | `gemini-3.6-flash,gemini-flash-latest` | Comma-separated, tried in order |
| `GEMINI_THINKING_LEVEL` | `minimal` | `off` omits it |
| `LLM_TIMEOUT_MS` / `LLM_DEADLINE_MS` | `40000` / `90000` | Per attempt / per call |
| `LLM_MAX_ATTEMPTS` | `3` | Passes through the chain when every model is rate limited |
| `AUTH_SERVICE_URL` | `http://127.0.0.1:8001` | Where the AI services charge coins |

The roadmap service also reads:

| Variable | Default | Purpose |
|---|---|---|
| `YOUTUBE_API_KEY` | — | Tutorial videos for roadmap modules; without it modules have no video |
| `YOUTUBE_API_BASE_URL` | `https://www.googleapis.com` | Where searches go; the e2e suite points it at a stub |
| `ROADMAP_VERIFY_LINKS` | `true` | Check documentation links before saving them; `false` skips the check (for offline work) |

The resume service prints "Download PDF" files with headless Chromium, through `playwright-core`:

| Variable | Default | Purpose |
|---|---|---|
| `PDF_CHROMIUM_PATH` | — | A Chrome or Chromium executable to use |
| `PDF_CHROMIUM_CHANNEL` | `chrome` outside production | An installed browser channel (`chrome`, `msedge`) when no path is set |
| `PDF_CHROMIUM_SANDBOX` | sandbox on | Only the exact value `false` disables Chromium's sandbox |

With neither set in production, it uses the headless shell installed in its Docker image. When no browser can start, `POST /api/resume/pdf` answers 503 and the builder opens the browser's print dialog instead.

The renderer is sandboxed. It already runs with JavaScript off, the network blocked and every request aborted, but it is the one component that parses markup shaped by user input, so the sandbox guards against a bug in Chromium's own parsing. **This has not yet been exercised in the container** — the resume image has never been built. A container typically needs unprivileged user namespaces for the sandbox to start; if PDFs answer 503 with a Chromium launch failure there, give the task that capability rather than setting `PDF_CHROMIUM_SANDBOX=false`.

Secrets must never be committed. `.gitignore` covers `.env` files and
`serviceAccountKey.json`; in production supply Firebase credentials through
`FIREBASE_SERVICE_ACCOUNT` (from Secrets Manager) instead of a key file.

---

## Deploying to AWS

### On a single EC2 instance (the current deployment)

One `t3.small` running Amazon Linux 2023 serves everything with Docker Compose.
[docs/deploy-ec2.md](docs/deploy-ec2.md) is the step-by-step guide (in
Hinglish), from account setup to verifying the live site. The pieces:

| File | Purpose |
|---|---|
| `backend/docker-compose.prod.yml` | Production layer over `docker-compose.yml`: restart policies, capped logs, Redis persistence (sessions survive restarts), two-minute stop grace for the AI services, and the `web` service |
| `deploy/ec2/Caddyfile`, `deploy/ec2/web.Dockerfile` | Caddy serves the built frontend, gets and renews the HTTPS certificate, and proxies `/api` to the gateway, so the app and the API share one origin |
| `deploy/ec2/bootstrap.sh` | First-boot host setup (EC2 user data): Docker, the compose and buildx plugins, git, 2 GB swap |
| `deploy/ec2/fetch-env.sh` | Writes every `.env` file from SSM Parameter Store (`/prepmate/prod/<group>/<NAME>`) using the instance role |
| `deploy/ec2/deploy.sh` | `git pull`, env files, one image build at a time, `up -d` |
| `deploy/ec2/chromium-seccomp.json` | Docker's default seccomp profile with `clone`, `unshare` and `setns` allowed, so Chromium's PDF sandbox can start |

No load balancer sits in front, so the ALB and Service Connect timeouts below
don't apply. Caddy has no response timeout, and its upstream keep-alive (55s)
is shorter than the gateway's (65s).

### On ECS / behind a load balancer

Each service has a multi-stage Dockerfile that pins `node:22-alpine`, installs
with `npm ci --omit=dev`, runs as the unprivileged `node` user, and uses
`dumb-init` so SIGTERM reaches the process. The resume service uses
`node:22-bookworm-slim` instead: it installs Chromium's headless shell (with its
system libraries and `fonts-liberation`) for PDF downloads, and Playwright's
browsers need glibc, which Alpine lacks. That image hasn't been built on the
development machine (no Docker there), so build it once before deploying.

Build from `backend/`, not from the service directory — every service imports
`backend/shared`, which sits outside its own folder:

```bash
cd backend
docker build -f services/auth/Dockerfile -t fresherai-auth .
docker build -f gateway/Dockerfile       -t fresherai-gateway .
```

Deployment checklist:

- **Health checks** — every service exposes `GET /health`, returning 200 only
  when its dependencies (MongoDB, Redis) are actually reachable. Point the ALB
  target group at it.
- **Graceful shutdown** — services stop accepting connections on SIGTERM, drain
  in-flight requests, close MongoDB and Redis, then exit, with a 15s cap
  (`SHUTDOWN_TIMEOUT_MS`). AI requests can take up to two minutes, so raise it
  for the AI services and set the ECS `stopTimeout` at least as high, or ECS
  stops the task first.
- **Paid work that never finished is refunded.** A charge whose work was cut
  short (a crash, or a stop that outlasts the drain) is refunded by the auth
  service's sweep once the 15-minute refund window has passed
  (`COIN_SWEEP_INTERVAL_MS`, default `60000`; `0` switches it off). Deploy auth
  before the AI services. It builds two indexes on `users` at boot
  (`coin_hold_id` and `pending_coin_holds`); on a large collection, create them
  beforehand.
- **`TRUST_PROXY_HOPS=1`** on the gateway behind a single ALB, so client IPs and
  secure cookies resolve correctly.
- **Timeouts for the AI routes** — they run for up to 120s
  (`LLM_PROXY_TIMEOUT_MS`), but an ALB cuts a silent request off after 60s by
  default and ECS Service Connect after 15s. Raise the ALB idle timeout to about
  130s (and Service Connect's `perRequestTimeoutSeconds` to match, if used),
  then set `KEEP_ALIVE_TIMEOUT_MS` on the gateway above the ALB's value (for
  example `135000`). A keep-alive shorter than the load balancer's idle timeout
  causes intermittent 502s.
- **Redis must be shared**, not per-task: sessions and rate limiting both live
  there, so a per-instance cache would break both.
- **Only the gateway is public.** The services should sit in a private subnet;
  they have no authentication of their own, and `auth` exposes internal coin
  routes (spend, refund, credit) protected solely by `INTERNAL_API_SECRET`.
- Set `NODE_ENV=production`, which enforces the required secrets at boot and
  suppresses internal error details in responses.
- **Run the resume library migration once**, right after deploying the resume
  service (`node scripts/migrate-resume-library.mjs` with `MONGODB_URL` pointing at
  the production database). Until it has run, a second resume per account is refused.

### Deploying the frontend (S3 + CloudFront)

The frontend is a static single-page app: `index.html` serves every page, and
each page's code is a separate file under `assets/` with a content hash in its
name.

1. **Build with the production settings.** `npm run build` refuses to run when
   `VITE_BACKEND_URL`, `VITE_FIREBASE_APIKEY` or `VITE_RAZORPAY_KEY_ID` is
   missing, or when the API address isn't https or points at this machine.
   Those values are copied into the JavaScript, so a build made with the
   development `.env` would send every visitor's API calls to their own
   computer. Export them in the build shell (they win over the `.env` files),
   or put them in `frontend/.env.production`:

   ```bash
   cd frontend
   export VITE_BACKEND_URL=https://api.example.com
   export VITE_FIREBASE_APIKEY=...
   export VITE_RAZORPAY_KEY_ID=...
   npm run build
   ```

   `npm run build:dev` builds with the development settings, for a local check.

2. **Upload.** Hashed files can be cached for a year, but `index.html` must not
   be cached, or visitors keep loading the previous release:

   ```bash
   aws s3 sync dist/assets s3://<bucket>/assets --cache-control "public, max-age=31536000, immutable"
   aws s3 sync dist s3://<bucket> --exclude "assets/*" --cache-control "no-cache"
   ```

   Don't delete the previous release's `assets` straight away (no `--delete`
   on every release): a tab opened before the deploy still asks for them. Clear
   out old files after a few days. If a tab does hit a missing file, the app
   reloads once to pick up the new release instead of going blank.

3. **Distribution.** Keep the bucket private and give CloudFront access with
   Origin Access Control. Routes such as `/dashboard` aren't files, so reloading
   one would get a 404 from S3. Attach this CloudFront Function (runtime
   `cloudfront-js-2.0`) to the distribution's viewer-request event. It serves
   `index.html` for any path without a file extension, while a missing
   JavaScript or CSS file stays a real 404:

   ```js
   function handler(event) {
     var request = event.request;

     // /dashboard and /interview/<id>/report are app routes, not files.
     if (!/\.[a-zA-Z0-9]+$/.test(request.uri)) {
       request.uri = "/index.html";
     }

     return request;
   }
   ```

   Avoid the "custom error response: 403/404 to /index.html" shortcut. It also
   answers a missing JavaScript file with the HTML page, which then fails with a
   confusing MIME-type error.

4. **Domains and cookies.** Serve the app and the API from the same site, for
   example `app.example.com` on CloudFront and `api.example.com` on the ALB. Set
   `FRONTEND_URL=https://app.example.com` on the gateway, and
   `COOKIE_SECURE=true` with `COOKIE_SAME_SITE=lax` on the auth service, which
   sets and clears the session cookie. The cookie then never needs
   `SameSite=None`.

---

## Fifth pass: JD Match resume library

JD Match used to read the one resume an account could hold, without saying which
resume that was. Every upload, from the Scorer or the interview setup, replaced it,
so a paid match could silently run against an old or unrelated resume.

- **Resume library.** An account keeps up to five resumes. One is the default,
  used by interviews, roadmaps and the builder import; `GET /api/resume/get-resume`
  still returns it. Uploading from the Scorer or the interview setup adds a resume
  and makes it the default.
- **JD Match picker.** Choose any resume, or upload a PDF right on the page for
  free (its text is read; scoring it later in the Scorer costs the usual 10 coins).
  The page names the resume being matched, and history records it.
- **Free keyword check.** Before paying, the job description and the resume are
  compared with a fixed skill dictionary (`services/resume/lib/keywords.js`).
  - A longer skill name wins over one inside it ("NoSQL" is not SQL).
  - A resume's skills count what they imply (React work is JavaScript work).
  - A resume that shares no skill with the job asks for confirmation before matching.
- **Scorer.** Lists every resume and scores unscored ones. It re-scores an old
  analysis for the resume on screen, sets the default, and deletes one resume at a time.
- **Rate limits.** Library reads, default changes, deletes and the keyword check
  have their own gateway lane of 120 requests a minute, so browsing never uses up
  the 20-a-minute allowance for AI requests.

| Route | Purpose |
|---|---|
| `GET /api/resume/library` | List resumes, default first |
| `POST /api/resume/library` | Add a PDF without analysis (free; the same text again returns its entry) |
| `GET /api/resume/library/:id` | One resume with its analysis |
| `POST /api/resume/library/:id/analyse` | Score an added resume (10 coins, or free when that text was already scored for the role) |
| `PUT /api/resume/library/:id/default` | Use it for interviews and roadmaps |
| `DELETE /api/resume/library/:id` | Delete it with its saved reports; if it was the default, the newest analysed resume takes over |
| `POST /api/resume/jd-match/preview` | Free keyword check (`resumeId`, `jobDescription`) |

`POST /api/resume/jd-match` and `POST /api/resume/upgrade-report` now accept `resumeId`; without one, the default is used.
Uploading a PDF whose text is already in the library updates that resume instead of adding a copy.

**Migration.** Databases created before this change have a unique index that
allows one resume per account. Deploy the resume service first, then run this
once per environment (the old upload code relies on the index it drops):

```bash
cd backend && node scripts/migrate-resume-library.mjs
```

It is safe to run again. It creates the library's indexes before dropping the old
one, and it corrects any text fingerprint that no longer matches its resume. The
resume service logs an error at boot while the old index exists, and the
end-to-end suite runs the migration itself.

## Resume builder upgrade

The builder had one template that often ran to two pages, printed headings as
`W O R K  E X P E R I E N C E`, and kept drafts only in the browser. Now:

**Output**
- Four one-page, ATS-safe templates (Classic, LaTeX, Modern, Compact). One stylesheet (`frontend/src/components/resume/templates/resume.css`) serves the live preview, the print fallback and the server PDF.
- Customisation: font, accent colour, spacing, A4 or Letter, section order, hidden sections and renamed headings. "Fit to one page" tightens the spacing until the resume fits.
- One-click **Download PDF**, printed by headless Chromium in the resume service (`POST /api/resume/pdf`):
  - the markup is cut down to the templates' tags and `rt-` classes;
  - a stylesheet that could load anything is refused;
  - the server inlines the fonts;
  - pages render with JavaScript and the network off, two at a time.

  If the service can't print, the browser's print dialog opens instead.
- **Word** download (`.docx`), built in the browser.

**Content**
- Sections: contact, summary, education, skills, experience, projects, certifications, achievements, positions of responsibility, coursework and custom sections.
- Import from the analysed resume (`POST /api/resume/builder-import`). Only details that match the uploaded text are kept, and each upload is read once.
- Writing checks as you type: weak openers, first person, long bullets and `[X]` placeholders left in.

**AI (prices in the coin table above)**
- Bullet rewrites in three modes (`POST /api/resume/assist/bullet`). A rewrite that invents a number is dropped; in "add impact" mode the number shows as `[X]` to fill in.
- Review (`POST /api/resume/builder-score`): checks in code plus a model rubric, with "Go to" links to each issue.
- Tailor to a job (`POST /api/resume/tailor`): summary, skill order, bullet rewrites and missing keywords. Each is ticked before it's applied, to this resume or to a copy.

**Saved resumes**
- Up to 10 per account in `resumedrafts` (`/api/resume/drafts`), switched from the builder's header.
- Changes are kept on the device at once and saved to the account every few seconds.
- A save based on an older version is refused with 409 `DRAFT_CONFLICT`, and the builder asks whether to load the latest version or keep this one.
- Offline, changes wait on the device and saving retries.
- Drafts from the old builder move to the account on first load.

The gateway splits `/api/resume` into three rate limits, so autosave can't use up the AI allowance: saved resumes 120 a minute, PDFs 10, AI 20.

---

## Fourth pass: roadmap builder fixes

A live audit of generated roadmaps (four real generations, every returned link
requested) found output problems no test reached. Each fix below ships with a test.

- **No roadmap had a tutorial video.** YouTube's daily search quota was used up,
  and every roadmap still fired one failing search per module.
  - After a daily-quota error, searches now pause until the quota resets at
    midnight Pacific. A short rate limit pauses them for a minute, and a key
    error for ten minutes.
  - Each module now searches by a 2–5 word skill phrase the model supplies.
    Roadmaps share these phrases far more often than full module titles, so
    cached results get reused.
  - The e2e suite searches a local stub instead of the real API.
- **Documentation links were unchecked.** The model recalls URLs from memory: 3
  of 22 returned 404 and 2 more redirected to a homepage. Links are now requested
  before saving and dropped when broken. Because the URLs come from prompts built
  on user input, the checker only fetches `https` links to public host names. It
  refuses any host that resolves to a private, loopback or link-local address.
- **Durations and levels were invented.** One roadmap said "12 months" over
  modules that added up to 36 weeks. "Advanced" was given to a from-scratch plan
  and to a fresher. Module lengths are now numeric weeks, and the total is their
  sum. The level comes from the request (no resume means Beginner) and the plan's
  opening modules.
- **Personalisation ignored half the resume.** Weaknesses, education, strengths
  and the summary were dropped before the prompt. All sanitised fields are now
  sent.
- **The saved roadmap forgot what was asked.** The role and the personalisation
  choice were not stored, and the title and package came from the model. History
  now shows the role and a personalised badge. The list returns summaries (at
  most 50) instead of every module.
- **No way to delete a roadmap** from the page, although the API supported it.
  History rows now have delete with a confirmation.
- **Salary bands started at 10 LPA** and defaulted to 20 LPA. They now run from
  4 to 40 LPA and default to 8 LPA.
- **Smaller fixes:**
  - The role input is labelled, and Enter generates.
  - Escape or a click outside closes the salary list.
  - The logo is a real button.
  - Modules are capped at 15.

## Third pass: audit fixes

A full audit, with every test suite green, still found defects the tests did
not reach. Each fix below ships with a test.

### Critical

- **The internal coin API accepted a key published in the source.** A blank
  `INTERNAL_API_SECRET` silently fell back to a hardcoded development default
  whenever `NODE_ENV` was not `production`, and a blank `INTERNAL_API_SECRET=`
  line in a `.env` file defeated the random secret `npm run dev` generates.
  There is no default any more: without a secret, internal coin calls are
  refused with a 503. `docker compose` requires the secret and binds the
  internal services and Redis to `127.0.0.1`.
- **A payment could leave the user with no coins.** Verification marked the
  order credited *before* crediting it, so a crash or a failed credit made every
  retry answer "already credited". Verification now credits on every call,
  relying on auth's per-order idempotency, and the billing page keeps the
  signed payment until the server confirms it, with a "Confirm payment" retry.
  Orders settled by the previous code are never credited again.

### Warnings

- An answer retried after a lost response was saved as the answer to the
  *next* question. Answers now carry `questionIndex`, a mismatch is a 409, and
  the interview room waits for the server and carries on from where it is.
- A coin spend that timed out could still land after its speculative refund,
  charging for work that never ran. A refund for an unknown charge now voids its
  receipt id, and auth refuses a voided charge with a 409.
- Malformed AI output that the database refused (a roadmap module without a
  description, say) reached users as a 400 blaming their input. Roadmap replies
  are normalised, and such failures are now a 502 after the coins are refunded.
- The roadmap "Resume" toggle worked without an analysed resume and then failed
  with a 400, and the API charged for a "personalised" roadmap sent `resume: {}`.
- A logout landing mid-way through a coin-balance update could recreate the
  session for a week. Session updates now use `SET … KEEPTTL XX`, which needs
  Redis 6.0 or newer.
- Error responses exposed Mongoose and driver internals (model names, index
  names, submitted values). Those errors now get curated messages, and only the
  services' own errors carry a `code`.
- A paid AI writing suggestion was lost if the user changed step while it
  loaded. The builder now keeps suggestions across steps.
- The resume PDF printed `linkedin.com/in/linkedin.com/in/…` for full URLs.
- A Razorpay script that failed to load once left checkout stuck on
  "Processing…" until the page was reloaded.

Known limits: a tab closed before Razorpay's checkout handler runs still needs
the (declined) payment webhook, and a speculative refund that cannot reach the
auth service at all cannot void its charge.

## Second pass: Gemini fallback, coin enforcement, new features

### Fixed

- **AI features were free to call directly.** The browser charged itself (with
  an amount it chose) and the AI routes never checked, so any signed-in user
  could generate unlimited interviews, roadmaps and analyses. Charging now
  happens inside the services; the public spend/refund routes are gone.
- **One provider, stacked retries.** Every AI feature depended on a single Groq
  model, and LangChain's own retries (honouring Retry-After for up to a minute)
  could hold a request past the gateway timeout. Now: the Groq → Gemini chain above.
- **Rate limits were bypassable** by rotating a spoofed `X-Forwarded-For`; the
  limiter now uses `req.ip`, which respects `trust proxy`.
- **Cross-site writes**: with `SameSite=None` cookies a foreign page could post
  forms (for example replace a resume) on a user's behalf. The gateway now
  refuses writes from origins outside `FRONTEND_URL`, and logout is a POST.
- **Helpful errors were hidden in production** (a scanned PDF or an AI parsing
  failure became "Something went wrong"); a corrupt PDF was a 500. These are
  now 422 / 502 / 503 with their real messages, and PDF bytes are checked.
- **Duplicate answer submissions** could run the model twice and race on save;
  answers now take a per-turn lock and a conditional update.
- **Unbounded prompt input**: answers are capped at 12,000 characters and the
  client-sent resume is reduced to the capped fields the prompts use. The raw
  PDF text no longer travels to the browser.
- **YouTube quota** ran out after a handful of roadmaps (up to two searches per
  module); it is now one cached search per topic.
- **Frontend**: the resume was not loaded after signing in until a reload;
  expired sessions surfaced as raw errors; roadmap errors were invisible while a
  roadmap was on screen; sign-in failures went only to the console; several
  controls lacked accessible names or keyboard support; the whole app shipped as
  one 1 MB bundle (now split per route, initial chunk 225 KB); no meta description.

### Added

- **Gemini fallback** for every AI feature, with `check-llm.mjs --provider=gemini`.
- **Interview customisation**: difficulty (mixed/easy/medium/hard), 3/6/10
  questions (priced accordingly) and an optional target company.
- **Model answers** for every question in the interview report.
- **JD match analyzer** (`POST/GET /api/resume/jd-match`): match score, matched
  and missing keywords, strengths, gaps, tailored bullet points and recent history.
- **AI writing assistant** (`POST /api/resume/assist`) in the resume builder for
  the summary, experience and project descriptions, as accept-or-discard suggestions.
- **Dashboard interview history and score trend**, so past reports and
  unfinished interviews are reachable again.
- **Resume builder autosave** (per user, in the browser) and import from the
  analysed resume. PDF download is free.

## What was fixed (first pass)

### Security

- **Coin endpoints were publicly reachable.** `/api/auth/*` sat outside the
  gateway's auth middleware, so anyone could call `add-coins` and mint an
  unlimited balance for any account. Coin routes now require a verified session;
  the public `add-coins` route is gone entirely.
- **Payment could be skipped.** The browser called `verify` and then separately
  asked for coins, so the second call alone granted them. Coins are now credited
  server-side inside the verified payment, idempotently, with a constant-time
  signature comparison and an ownership check.
- **IDOR in the roadmap service.** `GET /api/roadmap/:id` read the cache before
  the ownership query, so any signed-in user could read another user's roadmap
  by id. Cache keys are now scoped per user.
- **Identity could be spoofed.** `x-user-id` and friends are stripped from
  inbound requests at the gateway before it injects its own.
- **Upload path traversal.** Uploaded PDFs were saved under their
  client-supplied filename, which allowed overwriting another user's in-flight
  upload — or escaping the upload directory. Filenames are now randomised.
- Added Redis-backed per-user rate limiting, hardening headers, request body
  size limits, and atomic coin updates that cannot go negative under concurrency.

### Correctness

- **Redis was never configured.** `shared/redis` read `REDIS_URL` at import
  time, but the services called `dotenv.config()` in the module *body* — which
  runs after all imports have been evaluated. Every service silently connected
  to `localhost:6379` instead of the configured endpoint.
- **The AI model had been decommissioned.** `llama-3.3-70b-versatile` no longer
  exists on Groq, so every AI feature returned a 500. The model id is now an
  environment variable, defaulting to a current one.
- **Error handling hid its own failures.** All four agents referenced
  `response.content` inside a `catch` where `response` was declared in the
  `try` — so every failure threw a `ReferenceError` that masked the real cause.
  The resume controller had the same bug with `file`, and the billing controller
  referenced an undefined `Payment` model.
- **Validation used `&&` instead of `||`**, so requests missing one required
  field passed straight through to the model.
- Provider errors now map to honest status codes: a rate limit is a retryable
  429 with `Retry-After`, a missing model is a 503, rather than everything
  becoming a 500.
- A failed report no longer strands a completed interview — the summary falls
  back to a report computed from the per-question feedback.
- Added `/health`, graceful shutdown, central error handling, env validation at
  boot, and cache TTLs on entries that previously never expired.

### Frontend

- API helpers swallowed every failure and returned `null`, so a server error
  became a "cannot read properties of null" crash a few lines later. They now
  reject, and each call site shows a real message.
- **Coins were charged after the work, not before**, so a failed charge still
  consumed the AI call and a thrown error left the user charged with nothing to
  show. Every paid action now charges first and refunds on failure, using a
  single-use receipt the server issues.
- The camera and microphone were never released when leaving an interview — the
  camera light stayed on and the AI kept talking.
- A speech error left the interview awaiting a promise that never settled.
- The countdown could fire mid-submission and send the same answer twice.
- Anonymous visitors triggered a guaranteed 401 on every page load.

### Found by the browser tests

- Razorpay's checkout script was loaded from `index.html`, so a third-party
  payment script ran on every route and fired a blocked request on each page
  load. It is now fetched on demand when checkout starts.
- Icon-only buttons (sign out, sidebar toggles, microphone, camera, code editor)
  had no accessible name, so assistive technology announced them only as
  "button". They now carry `aria-label`/`title`, and the toggles expose
  `aria-pressed`.
- `CodeEditor` rendered two `AnimatePresence` children without keys, logging
  "Encountered two children with the same key" every time it opened.
- `ModuleCard` nested a `<button>` inside an `<a>`, which is invalid HTML and
  confuses keyboard and screen-reader navigation.
