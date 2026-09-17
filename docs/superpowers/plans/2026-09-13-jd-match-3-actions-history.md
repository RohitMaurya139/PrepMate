# JD Match Phase 3: Next Steps, History and Reuse Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn a JD match report into action, and keep reports useful over time. From a report the user can:
- practise an interview for the job (role, company and focus areas prefilled);
- open a roadmap for the gaps;
- send the tailored summary and bullets to the Resume Builder;
- copy or download the report.

History becomes a light list with open, delete, "show older" and "match another resume against this job". An identical match is never charged twice.

**Architecture:**
- **Resume service:** fingerprints each match's inputs (`lib/matchHash.js`) and returns an identical earlier report for free. History becomes summaries plus `GET` and `DELETE /api/resume/jd-match/:id`.
- **Interview start and roadmap generation:** accept a short list of focus areas or skills. The list is bounded by a shared helper (`backend/shared/topic-list.js`) and passed into their prompts.
- **Frontend:** a `ReportActions` bar navigates with React Router `state`. The interview setup, roadmap page and resume builder read that state as initial values. The builder shows a suggestions tray that changes nothing until the user chooses.

**Tech Stack:** Node 22 ESM, Express 5, Mongoose 9, LangGraph, React 19, React Router 7, react-to-print 3, Tailwind 4, `node:test`, playwright-core.

**Prerequisites:** Phase 1 (`2026-09-13-jd-match-1-resume-library.md`) and Phase 2 (`2026-09-13-jd-match-2-rich-report.md`) are implemented.

**Verified before writing (2026-09-13):**
- Every exact edit to an existing project file in this plan was applied to a copy of that file as it was at 13:23, and its "replace" text was found exactly once.
- On the edited copies these tests passed: fingerprint 3, topic list 2, interview focus areas 2, roadmap message 3, the existing question-plan 7, report actions 5, builder helpers 3.
- Every resulting frontend file passes the project's ESLint config, and every backend file passes `node --check`.
- `backend/services/roadmap/configs/roadmap.prompt.js` and `graph/roadmap.state.js` use CRLF line endings; the other edited files use LF.

---

## Ground rules for this repository

- **Not a git repository.** "Commit" steps are replaced by **Checkpoint** steps: run the named tests and continue only when they pass.
- **Shell:** commands are written for Git Bash. In PowerShell 5.1 replace `&&` with `;`.
- **End-to-end and UI suites must never run concurrently** (shared Redis on 6379). Announce a run to the other active sessions first, and wait if one is running.
- **Lint rule to respect (eslint-plugin-react-hooks 7):** never call `setState` synchronously inside a `useEffect` body. Reading `location.state` into `useState(() => ...)` initialisers, as this plan does, is fine.
- **Never read `.env` files.**

## Coordination (read before starting)

Three other sessions were changing this project while this plan was written:

1. **Roadmap rewrite (active 13:18–13:22 on 2026-09-13).** New `configs/roadmap-input.js`, `link-check.js`, `link-safety.js` and `youtube-quota.js`, and changed `agents/roadmap.agent.js`, `configs/roadmap.prompt.js`, `controllers/roadmap.controller.js`, `models/roadmap.model.js` and `configs/roadmap-normalise.js`. Task 4's anchors were taken from those files just before that, so **they will not match**.

   The roadmap session (`fresherai-2f`) confirmed there is no job-description input yet. `buildRoadmapMessage` in `configs/roadmap-input.js` builds the model's input, and `controllers/roadmap.controller.js` validates the request. An optional `focusSkills: string[]` fits cleanly there: at most 15 items of 80 characters, skipped when empty. So extend those two files instead of creating `roadmap-message.js`. That session's tier 2 may rewrite them, so **message `fresherai-2f` before editing any roadmap file**. Before Task 4:
   - Ask that session (find it with ListAgents) whether its upgrade already takes focus skills or "gaps from JD Match". Its own audit listed that as its tier 3.
   - If it does: skip Task 4's backend steps, and in Task 8 send the missing skills in the shape its API expects.
   - If it does not: re-derive Task 4's edits against the new files, keeping the same behaviour (a bounded `focusSkills` list, listed in the model's user message, with one prompt rule to cover them early).
2. **Resume builder upgrade (new `components/resume/templates` and `model` folders at 13:09–13:18).** Re-read `frontend/src/pages/ResumeBuilder.jsx` before Task 8. If the page has changed, place the tray above the form in its new layout, and keep `JdSuggestionsTray` unchanged.
3. **Resume Scorer upgrade (`fresherai-c1`).** The rules in Phase 1's coordination warning still apply.

## File map

**Backend**
- Create `backend/shared/topic-list.js` and `topic-list.test.js`: bounded, de-duplicated topic lists.
- Create `backend/services/resume/lib/matchHash.js` and `matchHash.test.js`: the reuse fingerprint.
- Modify `backend/services/resume/controllers/career.controller.js` (whole file): reuse, light history, get and delete by id.
- Modify `backend/services/resume/models/jdMatch.model.js`: `inputHash` and its index.
- Modify `backend/services/resume/routes/resume.route.js`: two routes.
- Create `backend/services/interview/prompts/focusAreas.js` and `focusAreas.test.js`
- Modify `backend/services/interview/prompts/technicalInterviewPrompt.js`, `hrInterviewPrompt.js`, `graph/state.js`, `graph/nodes.js`, `controllers/interview.controller.js`, `models/interview.model.js`
- Create `backend/services/roadmap/configs/roadmap-message.js` and `roadmap-message.test.js`
- Modify `backend/services/roadmap/agents/roadmap.agent.js`, `configs/roadmap.prompt.js`, `graph/roadmap.state.js`, `controllers/roadmap.controller.js`
- Modify `backend/tests/e2e.mjs`

**Frontend**
- Modify `frontend/src/apis/career.api.js` (whole file)
- Create `frontend/src/components/jdMatch/reportActions.js`, `reportActions.test.js`, `ReportActions.jsx`
- Modify `frontend/src/pages/JdMatch.jsx` (whole file)
- Modify `frontend/src/components/interview/Step1setup.jsx`, `frontend/src/pages/Roadmap.jsx`, `frontend/src/pages/ResumeBuilder.jsx`
- Create `frontend/src/components/resume/jdSuggestions.js`, `jdSuggestions.test.js`, `JdSuggestionsTray.jsx`
- Modify `frontend/tests/ui.e2e.mjs`
- Modify `README.md`

---

### Task 1: Shared topic lists

**Files:**
- Create: `backend/shared/topic-list.js`
- Test: `backend/shared/topic-list.test.js`

- [ ] **Step 1: Write the failing test**

Create `backend/shared/topic-list.test.js`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";

import { clampTopicList } from "./topic-list.js";

test("topics are trimmed, de-duplicated regardless of case, and bounded", () => {
  assert.deepEqual(
    clampTopicList(["  JWT   auth ", "jwt AUTH", "", 42, null, "Redis caching", "x".repeat(100)], { max: 3, maxChars: 20 }),
    ["JWT auth", "Redis caching", "x".repeat(20)]
  );
});

test("anything but an array is an empty list", () => {
  assert.deepEqual(clampTopicList("JWT", { max: 5, maxChars: 20 }), []);
  assert.deepEqual(clampTopicList(undefined, { max: 5, maxChars: 20 }), []);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd backend && node --test shared/topic-list.test.js`
Expected: FAIL with `Cannot find module ... topic-list.js`.

- [ ] **Step 3: Write the implementation**

Create `backend/shared/topic-list.js`:

```js
/**
 * A short list of topics a user chose (interview focus areas, roadmap focus
 * skills): trimmed, de-duplicated regardless of letter case, and bounded, like
 * every other client-supplied prompt input (see prompt-input.js).
 */
export const clampTopicList = (value, { max, maxChars }) => {
  if (!Array.isArray(value)) return [];

  const seen = new Set();
  const topics = [];

  for (const item of value) {
    if (topics.length >= max) break;

    const topic = typeof item === "string" ? item.replace(/\s+/g, " ").trim().slice(0, maxChars) : "";
    const key = topic.toLowerCase();

    if (!topic || seen.has(key)) continue;

    seen.add(key);
    topics.push(topic);
  }

  return topics;
};
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd backend && node --test shared/topic-list.test.js`
Expected: PASS, 2 tests.

- [ ] **Step 5: Checkpoint**

Run: `cd backend && npm run test:unit`
Expected: every test passes.

---

### Task 2: Reuse identical matches, lighter history

**Files:**
- Create: `backend/services/resume/lib/matchHash.js`
- Test: `backend/services/resume/lib/matchHash.test.js`
- Modify: `backend/services/resume/models/jdMatch.model.js`
- Modify: `backend/services/resume/controllers/career.controller.js` (whole file)
- Modify: `backend/services/resume/routes/resume.route.js`

- [ ] **Step 1: Write the failing test**

Create `backend/services/resume/lib/matchHash.test.js`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";

import { matchInputHash } from "./matchHash.js";

const base = {
  reportVersion: 2,
  resumeId: "64b7f9c2f1a2b3c4d5e6f7a8",
  resumeUpdatedAt: "2026-09-13T05:37:47.249Z",
  jobDescription: "Backend developer.\n\nNode.js and MongoDB.",
  jobTitle: "Backend Developer",
  company: "Acme",
};

test("the same match gives the same fingerprint, whatever the spacing or letter case in the form", () => {
  const again = matchInputHash({
    ...base,
    jobDescription: "  Backend developer. Node.js   and MongoDB. ",
    jobTitle: "backend developer ",
    company: "ACME",
  });

  assert.equal(matchInputHash(base), again);
  assert.match(matchInputHash(base), /^[0-9a-f]{64}$/);
});

test("anything that can change the report changes the fingerprint", () => {
  const original = matchInputHash(base);

  for (const change of [
    { reportVersion: 3 },
    { resumeId: "64b7f9c2f1a2b3c4d5e6f7a9" },
    { resumeUpdatedAt: "2026-09-14T00:00:00.000Z" },
    { jobDescription: "Frontend developer. React." },
    { jobTitle: "Senior Backend Developer" },
    { company: "Globex" },
  ]) {
    assert.notEqual(matchInputHash({ ...base, ...change }), original, JSON.stringify(change));
  }
});

test("missing or malformed values do not throw", () => {
  assert.match(matchInputHash({}), /^[0-9a-f]{64}$/);
  assert.match(matchInputHash({ ...base, resumeUpdatedAt: "not a date" }), /^[0-9a-f]{64}$/);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd backend && node --test services/resume/lib/matchHash.test.js`
Expected: FAIL with `Cannot find module ... matchHash.js`.

- [ ] **Step 3: Write the fingerprint**

Create `backend/services/resume/lib/matchHash.js`:

```js
import crypto from "node:crypto";

/**
 * A fingerprint of everything that decides a JD match's result.
 *
 * Running the same resume against the same job again returns the saved report
 * instead of charging for an identical one. The resume's `updatedAt` is part of
 * it, so matching after the resume changes (re-analysed, say) runs afresh.
 */
export const matchInputHash = ({ reportVersion, resumeId, resumeUpdatedAt, jobDescription, jobTitle, company }) => {
  const updated = new Date(resumeUpdatedAt ?? 0).getTime();

  return crypto
    .createHash("sha256")
    .update(
      JSON.stringify([
        reportVersion ?? 0,
        String(resumeId ?? ""),
        Number.isFinite(updated) ? updated : 0,
        String(jobDescription ?? "").replace(/\s+/g, " ").trim(),
        String(jobTitle ?? "").trim().toLowerCase(),
        String(company ?? "").trim().toLowerCase(),
      ])
    )
    .digest("hex");
};
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd backend && node --test services/resume/lib/matchHash.test.js`
Expected: PASS, 3 tests.

- [ ] **Step 5: Store the fingerprint**

In `backend/services/resume/models/jdMatch.model.js`, directly after the `interviewTopics` field added in Phase 2, add:

```js
        // Fingerprint of the inputs (lib/matchHash.js), so an identical match is returned instead of charged again.
        inputHash: { type: String, default: "" },
```

and directly after `jdMatchSchema.index({ userId: 1, createdAt: -1 });` add:

```js
// Finding an identical earlier match before charging for a new one.
jdMatchSchema.index({ userId: 1, inputHash: 1 });
```

- [ ] **Step 6: Replace the career controller**

This is the Phase 2 controller with four changes:
- Before charging, `analyseJobMatch` returns an identical match from the last 30 days, unless `force: true` is sent.
- `listJobMatches` returns summaries with a `before` cursor and `hasMore`.
- `getJobMatch` and `deleteJobMatch` are new.
- `toPublicMatch` also hides `inputHash`.

Replace the whole of `backend/services/resume/controllers/career.controller.js` with:

```js
// Career tools built on a library resume: job-description matching (with a
// free keyword preview, reuse of identical runs and a history) and
// section-by-section writing help. The paid tools validate before charging so
// a bad request never costs coins.

import { asyncHandler, badRequest, notFound, requireUserId } from "../../../shared/http/http.js";
import { withCoins } from "../../../shared/coins.js";
import { clampText } from "../../../shared/prompt-input.js";
import { ASSIST_SECTIONS, assistAgent } from "../agents/assist.agent.js";
import { jdMatchAgent } from "../agents/jdMatch.agent.js";
import { REPORT_VERSION } from "../lib/jdMatchReport.js";
import { keywordOverlap } from "../lib/keywords.js";
import { isResumeId, resumeLabel } from "../lib/library.js";
import { matchInputHash } from "../lib/matchHash.js";
import { findDefaultResume, findOwnResume } from "../lib/resumeStore.js";
import JdMatch from "../models/jdMatch.model.js";
import Resume from "../models/resume.model.js";

const JD_MIN_CHARS = 200;
const JD_MAX_CHARS = 15_000;
const HISTORY_LIMIT = 10;

/** An identical match within this window returns the saved report instead of charging again. */
const REUSE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

const ASSIST_MIN_CHARS = 20;
const ASSIST_MAX_CHARS = 3_000;

/** Everything matching needs from a resume, including the text the browser never sees. */
const MATCH_FIELDS = "extractedText skills projects experience name suggestedRole fileName analysed updatedAt";

/** What the history list shows; the full report is fetched when an entry is opened. */
const HISTORY_FIELDS = "jobTitle company resumeId resumeLabel matchScore schemaVersion applyAdvice relevance createdAt";

/** The short, flat context the builder sends alongside a section. */
const CONTEXT_FIELDS = ["role", "company", "techStack", "skills", "experienceTitles", "projectNames", "education"];

const text = (value) => (typeof value === "string" ? value.trim() : "");

/** A saved analysis for the browser, without the pasted description or the reuse fingerprint. */
const toPublicMatch = (match) => {
  const { jobDescription, inputHash, __v, ...rest } = typeof match.toObject === "function" ? match.toObject() : match;
  return rest;
};

/** Validation shared by the paid match and the free preview. */
const readJobDescription = (body) => {
  const jobDescription = text(body?.jobDescription);

  if (jobDescription.length < JD_MIN_CHARS) {
    throw badRequest(`Paste the full job description (at least ${JD_MIN_CHARS} characters).`);
  }

  if (jobDescription.length > JD_MAX_CHARS) {
    throw badRequest(`Job descriptions are limited to ${JD_MAX_CHARS.toLocaleString("en-US")} characters.`);
  }

  return jobDescription;
};

/**
 * The resume to match: the one the user picked, or their default for clients
 * that send no id. Read server-side, because matching needs the full extracted
 * PDF text, which never reaches the browser.
 */
const resolveMatchResume = async (userId, resumeId) => {
  if (resumeId !== undefined && resumeId !== null && resumeId !== "") {
    if (!isResumeId(resumeId)) throw badRequest("That resume id is not valid.", "INVALID_RESUME_ID");

    const chosen = await findOwnResume(userId, resumeId, MATCH_FIELDS);

    if (!chosen) throw notFound("That resume is no longer in your library.", "RESUME_NOT_FOUND");

    return chosen;
  }

  const fallback =
    (await findDefaultResume(userId, MATCH_FIELDS)) ??
    (await Resume.findOne({ userId }).sort({ updatedAt: -1 }).select(MATCH_FIELDS).lean());

  if (!fallback) throw notFound("Add a resume first, then try again.", "RESUME_REQUIRED");

  return fallback;
};

const matchIdFrom = (req) => {
  const { id } = req.params;

  // Match ids are MongoDB ObjectIds, the same shape as resume ids.
  if (!isResumeId(id)) throw badRequest("That match id is not valid.", "INVALID_MATCH_ID");

  return id;
};

export const analyseJobMatch = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const jobDescription = readJobDescription(req.body);
  const jobTitle = clampText(req.body?.jobTitle, 120);
  const company = clampText(req.body?.company, 80);

  // Resolved before charging: a missing or someone else's resume costs nothing.
  const resume = await resolveMatchResume(userId, req.body?.resumeId);

  const inputHash = matchInputHash({
    reportVersion: REPORT_VERSION,
    resumeId: resume._id,
    resumeUpdatedAt: resume.updatedAt,
    jobDescription,
    jobTitle,
    company,
  });

  // The same resume against the same job: return the saved report for free,
  // unless the user asked for a fresh run.
  if (req.body?.force !== true) {
    const previous = await JdMatch.findOne({
      userId,
      inputHash,
      createdAt: { $gte: new Date(Date.now() - REUSE_WINDOW_MS) },
    })
      .sort({ createdAt: -1 })
      .lean();

    if (previous) return res.status(200).json({ success: true, data: toPublicMatch(previous), reused: true });
  }

  // The exact keyword scan is free and deterministic: it feeds the keyword part
  // of the score and is shown to the model as a hint.
  const overlap = keywordOverlap(jobDescription, resume.extractedText);

  const { result: match, interviewCoin } = await withCoins({ req, action: "jd-match" }, async () => {
    const report = await jdMatchAgent({ resume, jobDescription, jobTitle, company, overlap });

    // The report carries the job title and company: the user's, or the ones
    // the model read from the description when the user left them blank.
    return JdMatch.create({
      userId,
      resumeId: resume._id,
      resumeLabel: resumeLabel(resume),
      jobDescription,
      inputHash,
      ...report,
    });
  });

  res.status(201).json({ success: true, data: toPublicMatch(match), interviewCoin });
});

/** Free and instant: which of the job's skills the resume shows, with no model call. */
export const previewJobMatch = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const jobDescription = readJobDescription(req.body);
  const resume = await resolveMatchResume(userId, req.body?.resumeId);

  res.status(200).json({
    success: true,
    data: {
      resumeId: String(resume._id),
      resumeLabel: resumeLabel(resume),
      ...keywordOverlap(jobDescription, resume.extractedText),
    },
  });
});

/** Newest first, ten at a time; `before` (the last `createdAt` shown) loads older entries. */
export const listJobMatches = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const before = new Date(typeof req.query?.before === "string" ? req.query.before : "");
  const filter = Number.isFinite(before.getTime()) ? { userId, createdAt: { $lt: before } } : { userId };

  const matches = await JdMatch.find(filter)
    .select(HISTORY_FIELDS)
    .sort({ createdAt: -1 })
    .limit(HISTORY_LIMIT + 1)
    .lean();

  res.status(200).json({
    success: true,
    data: matches.slice(0, HISTORY_LIMIT),
    hasMore: matches.length > HISTORY_LIMIT,
  });
});

/** One saved report, with its pasted description so the form can be refilled to run it again. */
export const getJobMatch = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);

  const match = await JdMatch.findOne({ _id: matchIdFrom(req), userId }).select("-__v -inputHash").lean();

  if (!match) throw notFound("Match not found", "MATCH_NOT_FOUND");

  res.status(200).json({ success: true, data: match });
});

export const deleteJobMatch = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);

  const deleted = await JdMatch.findOneAndDelete({ _id: matchIdFrom(req), userId }).select("_id").lean();

  if (!deleted) throw notFound("Match not found", "MATCH_NOT_FOUND");

  res.status(200).json({ success: true, message: "Match deleted" });
});

const readContext = (value) => {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return Object.fromEntries(CONTEXT_FIELDS.map((field) => [field, clampText(source[field], 300)]));
};

export const assistResume = asyncHandler(async (req, res) => {
  requireUserId(req);

  const section = String(req.body?.section ?? "");

  if (!ASSIST_SECTIONS.includes(section)) {
    throw badRequest(`Section must be one of: ${ASSIST_SECTIONS.join(", ")}`);
  }

  const draft = text(req.body?.text);

  if (draft.length > ASSIST_MAX_CHARS) {
    throw badRequest(`Keep this section under ${ASSIST_MAX_CHARS.toLocaleString("en-US")} characters.`);
  }

  const context = readContext(req.body?.context);
  const hasContext = Object.values(context).some(Boolean);

  // A summary can be drafted from the rest of the resume; bullet points need
  // real text to rewrite, or the model would have to invent the experience.
  if (draft.length < ASSIST_MIN_CHARS && !(section === "summary" && hasContext)) {
    throw badRequest(
      section === "summary"
        ? "Add your skills, experience or a short draft first, then ask for a summary."
        : `Describe this entry in at least ${ASSIST_MIN_CHARS} characters first.`
    );
  }

  const { result, interviewCoin } = await withCoins({ req, action: "resume-assist" }, () =>
    assistAgent({ section, text: draft, targetRole: clampText(req.body?.targetRole, 120), context })
  );

  res.status(200).json({ success: true, data: result, interviewCoin });
});
```

- [ ] **Step 7: Route the two new endpoints**

In `backend/services/resume/routes/resume.route.js`, change the career import to:

```js
import {
  analyseJobMatch,
  assistResume,
  deleteJobMatch,
  getJobMatch,
  listJobMatches,
  previewJobMatch,
} from "../controllers/career.controller.js";
```

and directly below `resumeRouter.get("/jd-match", listJobMatches);` add:

```js
resumeRouter.get("/jd-match/:id", getJobMatch);
resumeRouter.delete("/jd-match/:id", deleteJobMatch);
```

- [ ] **Step 8: Checkpoint**

Run: `cd backend && node --check services/resume/controllers/career.controller.js && node --check services/resume/routes/resume.route.js && npm run test:unit`
Expected: no syntax errors; every unit test passes.

---

### Task 3: Interview focus areas

**Files:**
- Create: `backend/services/interview/prompts/focusAreas.js`
- Test: `backend/services/interview/prompts/focusAreas.test.js`
- Modify: `backend/services/interview/prompts/technicalInterviewPrompt.js`, `hrInterviewPrompt.js`
- Modify: `backend/services/interview/graph/state.js`, `graph/nodes.js`
- Modify: `backend/services/interview/controllers/interview.controller.js`
- Modify: `backend/services/interview/models/interview.model.js`

- [ ] **Step 1: Write the failing test**

Create `backend/services/interview/prompts/focusAreas.test.js`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";

import hrInterviewPrompt from "./hrInterviewPrompt.js";
import technicalInterviewPrompt from "./technicalInterviewPrompt.js";
import { MAX_FOCUS_AREAS, describeFocusAreas, readFocusAreas } from "./focusAreas.js";

test("focus areas are bounded like other prompt input", () => {
  const many = Array.from({ length: 20 }, (_, index) => `Topic ${index}`);

  assert.equal(readFocusAreas(many).length, MAX_FOCUS_AREAS);
  assert.deepEqual(readFocusAreas(["JWT auth", "jwt AUTH", 7]), ["JWT auth"]);
  assert.deepEqual(readFocusAreas("JWT auth"), []);
});

test("both interview prompts include the focus areas only when there are some", () => {
  for (const build of [technicalInterviewPrompt, hrInterviewPrompt]) {
    const focused = build({ role: "Backend Developer", focusAreas: ["JWT authentication", "Redis caching"] });

    assert.match(focused, /Job Focus Areas/);
    assert.match(focused, /- JWT authentication\n- Redis caching/);
    assert.doesNotMatch(build({ role: "Backend Developer" }), /Job Focus Areas/);
  }

  assert.equal(describeFocusAreas([]), "");
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd backend && node --test services/interview/prompts/focusAreas.test.js`
Expected: FAIL with `Cannot find module ... focusAreas.js`.

- [ ] **Step 3: Write the focus areas module**

Create `backend/services/interview/prompts/focusAreas.js`:

```js
import { clampTopicList } from "../../../shared/topic-list.js";

/** Topics from a JD Match report that the candidate wants the interview to cover. */
export const MAX_FOCUS_AREAS = 8;

export const readFocusAreas = (value) => clampTopicList(value, { max: MAX_FOCUS_AREAS, maxChars: 80 });

/** The prompt block for the focus areas, or "" when there are none. */
export const describeFocusAreas = (areas) =>
  Array.isArray(areas) && areas.length
    ? `
Job Focus Areas (from the job description the candidate is preparing for):

${areas.map((area) => `- ${area}`).join("\n")}

Cover these areas in the questions wherever they fit the role and the difficulty order.
`
    : "";
```

- [ ] **Step 4: Put the focus areas into both prompts**

In `backend/services/interview/prompts/technicalInterviewPrompt.js`:

**Edit 1 of 3.** Replace:

```js
import { buildQuestionPlan, codingQuestionCount, describePlan } from "./questionPlan.js";
```

with:

```js
import { describeFocusAreas } from "./focusAreas.js";
import { buildQuestionPlan, codingQuestionCount, describePlan } from "./questionPlan.js";
```

**Edit 2 of 3.** Replace:

```js
  plan = buildQuestionPlan({ questionCount }),
  company,
}) => {
```

with:

```js
  plan = buildQuestionPlan({ questionCount }),
  company,
  focusAreas,
}) => {
```

**Edit 3 of 3.** Replace:

```js
: ""
}
Resume Available:

${useResume ? "YES" : "NO"}
```

with:

```js
: ""
}${describeFocusAreas(focusAreas)}
Resume Available:

${useResume ? "YES" : "NO"}
```

In `backend/services/interview/prompts/hrInterviewPrompt.js`:

**Edit 1 of 3.** Replace:

```js
import { buildQuestionPlan, describePlan } from "./questionPlan.js";
```

with:

```js
import { describeFocusAreas } from "./focusAreas.js";
import { buildQuestionPlan, describePlan } from "./questionPlan.js";
```

**Edit 2 of 3.** Replace:

```js
  plan = buildQuestionPlan({ questionCount }),
  company,
}) => `
```

with:

```js
  plan = buildQuestionPlan({ questionCount }),
  company,
  focusAreas,
}) => `
```

**Edit 3 of 3.** Replace:

```js
: ""
}
Resume Available:
${useResume ? "YES" : "NO"}
```

with:

```js
: ""
}${describeFocusAreas(focusAreas)}
Resume Available:
${useResume ? "YES" : "NO"}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `cd backend && node --test services/interview/prompts/focusAreas.test.js services/interview/prompts/questionPlan.test.js`
Expected: PASS, 2 focus area tests and the existing question plan tests.

- [ ] **Step 6: Carry the focus areas from the request to the prompt**

In `backend/services/interview/graph/state.js`:

**Edit 1 of 1.** Replace:

```js
  company: Annotation(),
```

with:

```js
  company: Annotation(),

  /** Start only: topics from a JD Match report that the questions should cover. */
  focusAreas: Annotation(),
```

In `backend/services/interview/graph/nodes.js`:

**Edit 1 of 1.** Replace:

```js
    company: state.company,
  });
```

with:

```js
    company: state.company,
    focusAreas: state.focusAreas,
  });
```

In `backend/services/interview/controllers/interview.controller.js`:

**Edit 1 of 4.** Replace:

```js
import { DIFFICULTY_MODES } from "../prompts/questionPlan.js";
```

with:

```js
import { readFocusAreas } from "../prompts/focusAreas.js";
import { DIFFICULTY_MODES } from "../prompts/questionPlan.js";
```

**Edit 2 of 4.** Replace:

```js
    company: clampText(body.company, MAX_COMPANY_CHARS),
    useResume,
```

with:

```js
    company: clampText(body.company, MAX_COMPANY_CHARS),
    focusAreas: readFocusAreas(body.focusAreas),
    useResume,
```

**Edit 3 of 4.** Replace:

```js
        company: options.company,
      });
```

with:

```js
        company: options.company,
        focusAreas: options.focusAreas,
      });
```

**Edit 4 of 4.** Replace:

```js
        company: options.company,
        difficulty: options.difficulty,
```

with:

```js
        company: options.company,
        focusAreas: options.focusAreas,
        difficulty: options.difficulty,
```

In `backend/services/interview/models/interview.model.js`:

**Edit 1 of 1.** Replace:

```js
        // Optional target company the questions were tailored to.
        company: {
            type: String,
            default: "",
            trim: true,
        },
```

with:

```js
        // Optional target company the questions were tailored to.
        company: {
            type: String,
            default: "",
            trim: true,
        },

        // Topics from a JD Match report that the questions were asked to cover.
        focusAreas: {
            type: [String],
            default: [],
        },
```

- [ ] **Step 7: Checkpoint**

Run: `cd backend && node --check services/interview/controllers/interview.controller.js && node --check services/interview/graph/nodes.js && node --check services/interview/graph/state.js && node --check services/interview/models/interview.model.js && npm run test:unit`
Expected: no syntax errors; every unit test passes.

---

### Task 4: Roadmap focus skills (check the Coordination section first)

**Files:**
- Create: `backend/services/roadmap/configs/roadmap-message.js`
- Test: `backend/services/roadmap/configs/roadmap-message.test.js`
- Modify: `backend/services/roadmap/agents/roadmap.agent.js`
- Modify: `backend/services/roadmap/configs/roadmap.prompt.js` (CRLF line endings)
- Modify: `backend/services/roadmap/graph/roadmap.state.js` (CRLF line endings)
- Modify: `backend/services/roadmap/controllers/roadmap.controller.js`

- [ ] **Step 0: Confirm the roadmap files have not moved on**

Open `agents/roadmap.agent.js` and check whether it still builds the user message inline, as the "replace" text below shows. If it does not, follow item 1 of the Coordination section instead of Steps 4 to 6.

- [ ] **Step 1: Write the failing test**

Create `backend/services/roadmap/configs/roadmap-message.test.js`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";

import { MAX_FOCUS_SKILLS, buildRoadmapMessage, readFocusSkills } from "./roadmap-message.js";

const state = { role: "Backend Developer", targetPackage: "20 LPA", useResume: false };

test("without focus skills the message is exactly what the agent sent before", () => {
  assert.equal(buildRoadmapMessage(state), "Target Role:\nBackend Developer\n\nTarget Package:\n20 LPA\n\nResume:\nnull\n");
});

test("focus skills are listed after the resume, de-duplicated and bounded", () => {
  const message = buildRoadmapMessage({ ...state, focusSkills: ["JWT", "jwt", "Kafka", 3] });

  assert.match(message, /Focus Skills \(gaps from a job description the user is targeting\):\n- JWT\n- Kafka\n$/);
  assert.equal(readFocusSkills(Array.from({ length: 30 }, (_, index) => `Skill ${index}`)).length, MAX_FOCUS_SKILLS);
});

test("the resume keeps only the fields the prompt uses", () => {
  const message = buildRoadmapMessage({
    ...state,
    useResume: true,
    resume: { skills: ["Go"], email: "candidate@test.invalid", missingSkills: ["Kafka"] },
  });

  assert.match(message, /"skills": \[\n\s+"Go"\n\s+\]/);
  assert.doesNotMatch(message, /candidate@test\.invalid/);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd backend && node --test services/roadmap/configs/roadmap-message.test.js`
Expected: FAIL with `Cannot find module ... roadmap-message.js`.

- [ ] **Step 3: Write the message builder**

Create `backend/services/roadmap/configs/roadmap-message.js`:

```js
import { clampTopicList } from "../../../shared/topic-list.js";

/** Skills from a JD Match report that the roadmap should close first. */
export const MAX_FOCUS_SKILLS = 12;

export const readFocusSkills = (value) => clampTopicList(value, { max: MAX_FOCUS_SKILLS, maxChars: 60 });

/**
 * The user message for roadmap generation. Kept out of the agent so what
 * reaches the model can be unit tested without a model client.
 */
export const buildRoadmapMessage = (state) => {
  const resume = state.useResume
    ? {
        skills: state.resume?.skills,
        missingSkills: state.resume?.missingSkills,
        projects: state.resume?.projects,
        experience: state.resume?.experience,
        score: state.resume?.score,
        suggestedRole: state.resume?.suggestedRole,
        recommendations: state.resume?.recommendations,
      }
    : null;

  const focusSkills = readFocusSkills(state.focusSkills);

  const sections = [
    `Target Role:\n${state.role}`,
    `Target Package:\n${state.targetPackage}`,
    `Resume:\n${JSON.stringify(resume, null, 2)}`,
  ];

  if (focusSkills.length) {
    sections.push(
      `Focus Skills (gaps from a job description the user is targeting):\n${focusSkills.map((skill) => `- ${skill}`).join("\n")}`
    );
  }

  return `${sections.join("\n\n")}\n`;
};
```

Run: `cd backend && node --test services/roadmap/configs/roadmap-message.test.js`
Expected: PASS, 3 tests.

- [ ] **Step 4: Use it in the agent**

In `backend/services/roadmap/agents/roadmap.agent.js`:

**Edit 1 of 2.** Replace:

```js
import { normaliseRoadmap } from "../configs/roadmap-normalise.js";
```

with:

```js
import { buildRoadmapMessage } from "../configs/roadmap-message.js";
import { normaliseRoadmap } from "../configs/roadmap-normalise.js";
```

**Edit 2 of 2.** Replace:

```js
const roadmapAgent = async (state) => {
  const resume = state.useResume
    ? {
        skills: state.resume?.skills,
        missingSkills: state.resume?.missingSkills,
        projects: state.resume?.projects,
        experience: state.resume?.experience,
        score: state.resume?.score,
        suggestedRole: state.resume?.suggestedRole,
        recommendations: state.resume?.recommendations,
      }
    : null;

  const roadmap = await llm.invokeJson(
    [
      { role: "system", content: roadmapPrompt },
      {
        role: "user",
        content: `Target Role:\n${state.role}\n\nTarget Package:\n${state.targetPackage}\n\nResume:\n${JSON.stringify(resume, null, 2)}\n`,
      },
    ],
```

with:

```js
const roadmapAgent = async (state) => {
  const roadmap = await llm.invokeJson(
    [
      { role: "system", content: roadmapPrompt },
      { role: "user", content: buildRoadmapMessage(state) },
    ],
```

- [ ] **Step 5: Tell the model what to do with them**

In `backend/services/roadmap/configs/roadmap.prompt.js`:

**Edit 1 of 1.** Replace:

```js
18. Do NOT include any text before or after the JSON.
```

with:

```js
18. Do NOT include any text before or after the JSON.
19. If Focus Skills are provided, cover every one of them, in modules placed early in the roadmap.
```

In `backend/services/roadmap/graph/roadmap.state.js`:

**Edit 1 of 1.** Replace:

```js
  resume: Annotation,
```

with:

```js
  resume: Annotation,

  focusSkills: Annotation,
```

- [ ] **Step 6: Read them from the request**

In `backend/services/roadmap/controllers/roadmap.controller.js`:

**Edit 1 of 2.** Replace:

```js
import { clampText, hasResumeContent, sanitizeResume } from "../../../shared/prompt-input.js";
```

with:

```js
import { clampText, hasResumeContent, sanitizeResume } from "../../../shared/prompt-input.js";
import { readFocusSkills } from "../configs/roadmap-message.js";
```

**Edit 2 of 2.** Replace:

```js
      const result = await graph.invoke({ role, targetPackage, useResume, resume });
```

with:

```js
      const result = await graph.invoke({
        role,
        targetPackage,
        useResume,
        resume,
        focusSkills: readFocusSkills(req.body?.focusSkills),
      });
```

- [ ] **Step 7: Checkpoint**

Run: `cd backend && node --check services/roadmap/agents/roadmap.agent.js && node --check services/roadmap/controllers/roadmap.controller.js && npm run test:unit`
Expected: no syntax errors; every unit test passes.

---

### Task 5: End-to-end coverage

**Files:**
- Modify: `backend/tests/e2e.mjs`

These edits:
- extend the existing JD match test with reuse, history, ownership and delete checks;
- pass `bob` to `runCareerTests`;
- add focus areas to the customised interview test and a focus skill to the roadmap test.

No new model calls are added.

- [ ] **Step 1: Apply the edits**

In `backend/tests/e2e.mjs`:

**Edit 1 of 9.** Replace:

```js
const runCareerTests = async (alice, hasLlm) => {
```

with:

```js
const runCareerTests = async (alice, bob, hasLlm) => {
```

**Edit 2 of 9.** Replace:

```js
  await runCareerTests(alice, hasLlm);
```

with:

```js
  await runCareerTests(alice, bob, hasLlm);
```

**Edit 3 of 9.** Replace:

```js
  // runPersonalisationTests seeded alice's distinctive Elixir resume.
  await test("a JD match scores the stored resume, charges 10 coins and is saved", async () => {
```

with:

```js
  // Set by the first match below; the reuse and history tests build on it.
  let matchId = null;

  // runPersonalisationTests seeded alice's distinctive Elixir resume.
  await test("a JD match scores the stored resume, charges 10 coins and is saved", async () => {
```

**Edit 4 of 9.** Replace:

```js
    const match = response.body.data;

    assert(match.matchScore >= 0 && match.matchScore <= 100, `score out of range: ${match.matchScore}`);
```

with:

```js
    const match = response.body.data;

    matchId = match._id;

    assert(match.matchScore >= 0 && match.matchScore <= 100, `score out of range: ${match.matchScore}`);
```

**Edit 5 of 9.** Replace:

```js
  await test("the writing assistant drafts a summary from resume context and charges 5 coins", async () => {
```

with:

```js
  await test("the same match again returns the saved report without charging", async () => {
    assert(matchId, "no match was created");

    const before = await balanceOf(alice.userId);

    const response = await post(
      "/api/resume/jd-match",
      { jobDescription: ELIXIR_JOB_DESCRIPTION, jobTitle: "Senior Backend Engineer", company: "Acme Pay" },
      { cookie: alice.cookie }
    );

    assertStatus(response, 200);
    assertEqual(response.body.reused, true, "reused flag");
    assertEqual(response.body.data._id, matchId, "the saved report");
    assertEqual(await balanceOf(alice.userId), before, "balance unchanged");
  });

  await test("history lists summaries, and a report opens in full with its description", async () => {
    assert(matchId, "no match was created");

    const list = await get("/api/resume/jd-match", { cookie: alice.cookie });

    assertStatus(list, 200);
    assertEqual(typeof list.body.hasMore, "boolean", "hasMore flag");

    const entry = list.body.data.find((item) => item._id === matchId);

    assert(entry, "the match should be listed");
    assert(entry.requirements === undefined && entry.jobDescription === undefined, "the list must carry summaries only");

    const full = await get(`/api/resume/jd-match/${matchId}`, { cookie: alice.cookie });

    assertStatus(full, 200);
    assert(full.body.data.jobDescription.includes("Elixir"), "the full report carries its job description");
    assert(Array.isArray(full.body.data.requirements), "the full report carries its checklist");
    assert(full.body.data.inputHash === undefined, "the reuse fingerprint stays server-side");
  });

  await test("another user cannot open or delete a match, and a malformed id is a 400", async () => {
    assert(matchId, "no match was created");

    assertStatus(await get(`/api/resume/jd-match/${matchId}`, { cookie: bob.cookie }), 404);
    assertStatus(await request("DELETE", `/api/resume/jd-match/${matchId}`, { cookie: bob.cookie }), 404);

    const malformed = await get("/api/resume/jd-match/not-an-id", { cookie: alice.cookie });

    assertStatus(malformed, 400);
    assertEqual(malformed.body.code, "INVALID_MATCH_ID", "error code");
  });

  await test("a match can be deleted", async () => {
    assert(matchId, "no match was created");

    assertStatus(await request("DELETE", `/api/resume/jd-match/${matchId}`, { cookie: alice.cookie }), 200);
    assertStatus(await get(`/api/resume/jd-match/${matchId}`, { cookie: alice.cookie }), 404);
  });

  await test("the writing assistant drafts a summary from resume context and charges 5 coins", async () => {
```

**Edit 6 of 9.** Replace:

```js
        difficulty: "easy",
        company: "Zoho",
      },
```

with:

```js
        difficulty: "easy",
        company: "Zoho",
        // The server drops the duplicate and the blank entry.
        focusAreas: ["Caching with Redis", "caching WITH redis", ""],
      },
```

**Edit 7 of 9.** Replace:

```js
    assertEqual(stored.body.interview.company, "Zoho", "stored company");
```

with:

```js
    assertEqual(stored.body.interview.company, "Zoho", "stored company");
    assertEqual(
      JSON.stringify(stored.body.interview.focusAreas),
      JSON.stringify(["Caching with Redis"]),
      "stored focus areas"
    );
```

**Edit 8 of 9.** Replace:

```js
      { role: "Backend Developer", targetPackage: "20 LPA", useResume: false },
```

with:

```js
      { role: "Backend Developer", targetPackage: "20 LPA", useResume: false, focusSkills: ["Apache Kafka"] },
```

**Edit 9 of 9.** Replace:

```js
      "every module needs a valid difficulty"
    );
  });
```

with:

```js
      "every module needs a valid difficulty"
    );

    const moduleText = roadmap.modules.map((module) => `${module.title} ${module.description}`).join(" ").toLowerCase();

    assert(moduleText.includes("kafka"), `the focus skill was ignored. Modules were: ${moduleText.slice(0, 300)}`);
  });
```

- [ ] **Step 2: Run the suites**

Announce the run to the other sessions, and make sure no other e2e or UI run is in progress.

Run: `cd backend && node --check tests/e2e.mjs && npm run test:smoke`
Expected: `0 failed`.

Run: `cd backend && npm test`
Expected: `0 failed`. The career suite shows the four new tests passing, and the interview and roadmap tests pass with focus areas and focus skills.

---

### Task 6: Report actions

**Files:**
- Modify: `frontend/src/apis/career.api.js` (whole file)
- Create: `frontend/src/components/jdMatch/reportActions.js`
- Test: `frontend/src/components/jdMatch/reportActions.test.js`
- Create: `frontend/src/components/jdMatch/ReportActions.jsx`

- [ ] **Step 1: Update the API helpers**

Replace the whole of `frontend/src/apis/career.api.js` with:

```js
import api from "../utils/axios";

/**
 * Score a library resume against a pasted job description. Paid, except when
 * the same resume was already matched against the same job: then the saved
 * report comes back with `reused: true` and nothing is charged. `force` runs it
 * again anyway.
 */
export const matchJobDescription = async ({ resumeId, jobDescription, jobTitle, company, force = false }) => {
  const response = await api.post("/api/resume/jd-match", { resumeId, jobDescription, jobTitle, company, force });
  return response.data;
};

/** Free keyword check of a resume against a job description. No model call. */
export const previewJobMatch = async ({ resumeId, jobDescription }) => {
  const response = await api.post("/api/resume/jd-match/preview", { resumeId, jobDescription });
  return response.data;
};

/** The ten most recent analyses, as summaries; pass the last `createdAt` shown as `before` for older ones. */
export const getJobMatches = async ({ before } = {}) => {
  const response = await api.get("/api/resume/jd-match", { params: before ? { before } : undefined });
  return response.data;
};

/** One saved analysis in full, including its job description. */
export const getJobMatch = async (id) => {
  const response = await api.get(`/api/resume/jd-match/${encodeURIComponent(id)}`);
  return response.data;
};

export const deleteJobMatch = async (id) => {
  const response = await api.delete(`/api/resume/jd-match/${encodeURIComponent(id)}`);
  return response.data;
};

/** Ask for a better version of one resume section. Paid; returns the new balance. */
export const assistResumeSection = async ({ section, text, targetRole, context }) => {
  const response = await api.post("/api/resume/assist", { section, text, targetRole, context });
  return response.data;
};
```

- [ ] **Step 2: Write the failing test**

Create `frontend/src/components/jdMatch/reportActions.test.js`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";

import { builderSuggestionsFor, focusAreasFor, focusSkillsFor, reportToText } from "./reportActions.js";

const report = {
  schemaVersion: 2,
  jobTitle: "Backend Developer",
  company: "Acme Pay",
  resumeLabel: "priya-backend",
  matchScore: 62,
  applyAdvice: "upskill-first",
  upskillWeeks: 6,
  verdict: "Solid Node.js experience, but API security is missing.",
  scoreBreakdown: { mustHave: 22, experience: 18, eligibility: 15, keywords: 7 },
  requirements: [
    { requirement: "Node.js with Express.js", importance: "must", status: "met", evidence: "Skills: Node.js, Express", howToClose: "" },
    { requirement: "API security with JWT", importance: "must", status: "missing", evidence: "", howToClose: "Add JWT to a project." },
    { requirement: "GraphQL", importance: "nice", status: "missing", evidence: "", howToClose: "Try GraphQL." },
  ],
  keywordGaps: [
    { keyword: "Git", priority: "medium", whereToAdd: "Skills" },
    { keyword: "JWT", priority: "high", whereToAdd: "Learn first" },
  ],
  missingKeywords: ["Git", "JWT"],
  bulletRewrites: [
    { original: "Built payment integrations.", rewritten: "Engineered payment integrations in Node.js.", keywordsAdded: ["Node.js"] },
  ],
  tailoredBullets: ["Engineered payment integrations in Node.js."],
  tailoredSummary: "Backend developer building Node.js REST APIs.",
  projectIdeas: [{ title: "JWT-protected API", stack: "Node.js, JWT", whyItHelps: "Shows API security." }],
  interviewTopics: ["REST API design", "api security with jwt"],
  strengths: ["Production Node.js experience"],
  recommendations: ["Add a JWT project."],
};

test("interview focus areas take the topics first, then unmet must-haves, without repeats", () => {
  assert.deepEqual(focusAreasFor(report), ["REST API design", "api security with jwt"]);
  assert.deepEqual(focusAreasFor({ gaps: ["No Docker", "no docker"] }), ["No Docker"]);
});

test("roadmap focus skills list the high-priority keywords first", () => {
  assert.deepEqual(focusSkillsFor(report), ["JWT", "Git"]);
  assert.deepEqual(focusSkillsFor({ missingKeywords: ["Docker", "AWS"] }), ["Docker", "AWS"]);
});

test("the builder gets the summary and the rewritten bullets, from either report version", () => {
  assert.deepEqual(builderSuggestionsFor(report), {
    jobLabel: "Backend Developer · Acme Pay",
    summary: "Backend developer building Node.js REST APIs.",
    bullets: ["Engineered payment integrations in Node.js."],
  });
  assert.deepEqual(builderSuggestionsFor({ tailoredBullets: ["Built a CLI."] }).bullets, ["Built a CLI."]);
});

test("the copied report reads as plain text with every section", () => {
  const text = reportToText(report);

  for (const expected of [
    "Backend Developer · Acme Pay",
    "Match score: 62/100 (Partial match) · Upskill first · about 6 weeks",
    "Matched against: priya-backend",
    "- Must-have requirements: 22/40",
    "- [Met] Node.js with Express.js (must have)",
    '  From your resume: "Skills: Node.js, Express"',
    "  To close: Add JWT to a project.",
    "- JWT (high priority): Learn first",
    "  After: Engineered payment integrations in Node.js.",
    "Summary for this job",
    "- JWT-protected API (Node.js, JWT): Shows API security.",
    "1. Add a JWT project.",
  ]) {
    assert.ok(text.includes(expected), `missing: ${expected}`);
  }

  assert.ok(!text.includes("Gaps to close"), "a version 2 report lists gaps in its requirements instead");
  assert.equal(reportToText(null), "");
});

test("a version 1 report copies its flat lists", () => {
  const text = reportToText({
    matchScore: 8,
    verdict: "Weak.",
    missingKeywords: ["Node.js"],
    gaps: ["No backend work"],
    tailoredBullets: ["Did X."],
  });

  assert.ok(text.includes("Match score: 8/100 (Weak match)"));
  assert.ok(text.includes("Missing keywords\n- Node.js"));
  assert.ok(text.includes("Gaps to close\n- No backend work"));
  assert.ok(text.includes("Bullet points\n- Did X."));
});
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `cd frontend && node --test src/components/jdMatch/reportActions.test.js`
Expected: FAIL with `Cannot find module ... reportActions.js`.

- [ ] **Step 4: Write the rules**

Create `frontend/src/components/jdMatch/reportActions.js`:

```js
/**
 * What a JD match report hands to the rest of FresherAI, and the report as
 * plain text. Pure (no React, no window), so it runs under `node --test`.
 * Version 1 reports work too, from their flat fields.
 */

import { STATUS_LABELS, adviceLabel, breakdownRows, scoreBandLabel } from "./reportFormat.js";

/** Mirrors MAX_FOCUS_AREAS in the interview service. */
const MAX_FOCUS_AREAS = 8;

/** Mirrors MAX_FOCUS_SKILLS in the roadmap service. */
const MAX_FOCUS_SKILLS = 12;

const MAX_BULLETS = 6;

const uniqueTexts = (items, max) => {
  const seen = new Set();
  const result = [];

  for (const item of items) {
    const value = typeof item === "string" ? item.replace(/\s+/g, " ").trim() : "";
    const key = value.toLowerCase();

    if (!value || seen.has(key)) continue;

    seen.add(key);
    result.push(value);

    if (result.length === max) break;
  }

  return result;
};

/** For the interview setup: the likely topics first, then the must-have requirements not met yet. */
export const focusAreasFor = (match) =>
  uniqueTexts(
    [
      ...(match?.interviewTopics ?? []),
      ...(match?.requirements ?? [])
        .filter((item) => item.status !== "met" && item.importance !== "nice")
        .map((item) => item.requirement),
      ...(match?.gaps ?? []),
    ],
    MAX_FOCUS_AREAS
  );

/** For the roadmap: the missing keywords, most important first. */
export const focusSkillsFor = (match) =>
  uniqueTexts(
    [
      ...["high", "medium", "low"].flatMap((priority) =>
        (match?.keywordGaps ?? []).filter((gap) => gap.priority === priority).map((gap) => gap.keyword)
      ),
      ...(match?.missingKeywords ?? []),
    ],
    MAX_FOCUS_SKILLS
  );

/** For the Resume Builder: the tailored summary and the rewritten bullet points. */
export const builderSuggestionsFor = (match) => ({
  jobLabel: [match?.jobTitle, match?.company].filter(Boolean).join(" · "),
  summary: typeof match?.tailoredSummary === "string" ? match.tailoredSummary.trim() : "",
  bullets: uniqueTexts(
    match?.bulletRewrites?.length ? match.bulletRewrites.map((item) => item.rewritten) : match?.tailoredBullets ?? [],
    MAX_BULLETS
  ),
});

const section = (title, lines) => (lines.length ? [title, ...lines, ""] : []);

/** The whole report as plain text, for "Copy report". */
export const reportToText = (match) => {
  if (!match) return "";

  const heading = [match.jobTitle, match.company].filter(Boolean).join(" · ") || "Job description match";
  const advice = adviceLabel(match.applyAdvice, match.upskillWeeks);
  const isRich = Boolean(match.requirements?.length);

  return [
    heading,
    [`Match score: ${match.matchScore}/100 (${scoreBandLabel(match.matchScore)})`, advice].filter(Boolean).join(" · "),
    ...(match.resumeLabel ? [`Matched against: ${match.resumeLabel}`] : []),
    "",
    ...(match.verdict ? [match.verdict, ""] : []),
    ...section(
      "Score breakdown",
      match.scoreBreakdown ? breakdownRows(match.scoreBreakdown).map((row) => `- ${row.label}: ${row.value}/${row.max}`) : []
    ),
    ...section(
      "Requirements",
      (match.requirements ?? []).flatMap((item) => [
        `- [${STATUS_LABELS[item.status] ?? STATUS_LABELS.missing}] ${item.requirement} (${item.importance === "nice" ? "nice to have" : "must have"})`,
        ...(item.evidence ? [`  From your resume: "${item.evidence}"`] : []),
        ...(item.howToClose ? [`  To close: ${item.howToClose}`] : []),
      ])
    ),
    ...section(
      "Missing keywords",
      match.keywordGaps?.length
        ? match.keywordGaps.map((gap) => `- ${gap.keyword} (${gap.priority} priority)${gap.whereToAdd ? `: ${gap.whereToAdd}` : ""}`)
        : (match.missingKeywords ?? []).map((keyword) => `- ${keyword}`)
    ),
    ...section(
      "Bullet points",
      match.bulletRewrites?.length
        ? match.bulletRewrites.flatMap((item) => [`- Before: ${item.original}`, `  After: ${item.rewritten}`])
        : (match.tailoredBullets ?? []).map((bullet) => `- ${bullet}`)
    ),
    ...section("Summary for this job", match.tailoredSummary ? [match.tailoredSummary] : []),
    ...section(
      "Project ideas",
      (match.projectIdeas ?? []).map(
        (idea) => `- ${idea.title}${idea.stack ? ` (${idea.stack})` : ""}${idea.whyItHelps ? `: ${idea.whyItHelps}` : ""}`
      )
    ),
    ...section("Likely interview topics", match.interviewTopics?.length ? [match.interviewTopics.join(", ")] : []),
    ...section("Why you fit", (match.strengths ?? []).map((item) => `- ${item}`)),
    ...section("Gaps to close", isRich ? [] : (match.gaps ?? []).map((item) => `- ${item}`)),
    ...section("Before you apply", (match.recommendations ?? []).map((item, index) => `${index + 1}. ${item}`)),
  ]
    .join("\n")
    .trim();
};
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `cd frontend && node --test src/components/jdMatch/reportActions.test.js`
Expected: PASS, 5 tests.

- [ ] **Step 6: Create the actions bar**

Create `frontend/src/components/jdMatch/ReportActions.jsx`:

```jsx
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useReactToPrint } from 'react-to-print'
import { FiBookOpen, FiCheck, FiCopy, FiDownload, FiEdit3, FiMic } from 'react-icons/fi'
import { builderSuggestionsFor, focusAreasFor, focusSkillsFor, reportToText } from './reportActions'

const ACTION = 'inline-flex items-center gap-1.5 rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-[11px] font-medium text-black/70 transition hover:border-black/40 hover:text-[#0A0A0A] disabled:cursor-not-allowed disabled:opacity-40'

/** Keep the dark report cards dark on paper. */
const PRINT_STYLE = '@page { margin: 12mm } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }'

/** Next steps from a report: practise for the job, learn the gaps, edit the resume, or keep a copy. */
function ReportActions({ match, reportRef }) {
    const navigate = useNavigate()
    const [copied, setCopied] = useState(false)
    const [printing, setPrinting] = useState(false)

    const role = match.jobTitle || ""

    const print = useReactToPrint({
        contentRef: reportRef,
        documentTitle: `JD match - ${[match.jobTitle, match.company].filter(Boolean).join(" - ") || "report"}`,
        pageStyle: PRINT_STYLE,
        onAfterPrint: () => setPrinting(false),
        onPrintError: () => setPrinting(false),
    })

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(reportToText(match))
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
        } catch {
            // Clipboard access can be blocked; "Download PDF" still works.
        }
    }

    return (
        <div role="group" aria-label="Next steps for this job" className='flex flex-wrap gap-2'>
            <button type="button" className={ACTION}
                onClick={() => navigate("/interview", { state: { fromJdMatch: { role, company: match.company || "", focusAreas: focusAreasFor(match) } } })}>
                <FiMic aria-hidden="true" /> Practice an interview for this job
            </button>
            <button type="button" className={ACTION}
                onClick={() => navigate("/roadmap", { state: { fromJdMatch: { role, focusSkills: focusSkillsFor(match) } } })}>
                <FiBookOpen aria-hidden="true" /> Roadmap for these gaps
            </button>
            <button type="button" className={ACTION}
                onClick={() => navigate("/resume", { state: { fromJdMatch: builderSuggestionsFor(match) } })}>
                <FiEdit3 aria-hidden="true" /> Use in Resume Builder
            </button>
            <button type="button" className={ACTION} onClick={copy}>
                {copied ? <FiCheck aria-hidden="true" /> : <FiCopy aria-hidden="true" />} {copied ? "Copied" : "Copy report"}
            </button>
            <button type="button" className={ACTION} disabled={printing}
                onClick={() => {
                    setPrinting(true)
                    print()
                }}>
                <FiDownload aria-hidden="true" /> {printing ? "Preparing…" : "Download PDF"}
            </button>
        </div>
    )
}

export default ReportActions
```

- [ ] **Step 7: Checkpoint**

Run: `cd frontend && npm run test:unit && npm run lint`
Expected: every unit test passes; no lint problems.

---

### Task 7: JD Match page: history, reuse notice and actions

**Files:**
- Modify: `frontend/src/pages/JdMatch.jsx` (whole file)

The page is the Phase 2 page with these changes:
- The actions bar sits above the report, and the report is wrapped for printing.
- A notice appears when a saved report was reused, with "Run it again".
- History shows summaries. Opening an entry fetches the full report. Each entry gets "match another resume against this job" and "delete" buttons, and "Show older reports" pages back.

- [ ] **Step 1: Replace the page**

Replace the whole of `frontend/src/pages/JdMatch.jsx` with:

```jsx
import { useEffect, useId, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FiAlertTriangle, FiCheckCircle, FiInfo, FiRotateCcw, FiTarget, FiTrash2 } from 'react-icons/fi'
import MatchResult from '../components/jdMatch/MatchResult'
import ReportActions from '../components/jdMatch/ReportActions'
import ReportSkeleton from '../components/jdMatch/ReportSkeleton'
import ResumePicker from '../components/resumeLibrary/ResumePicker'
import { describeFit, selectedResumeId } from '../components/resumeLibrary/libraryFormat'
import { useResumeLibrary } from '../components/resumeLibrary/useResumeLibrary'
import { deleteJobMatch, getJobMatch, getJobMatches, matchJobDescription, previewJobMatch } from '../apis/career.api'
import { costLabel, usePricing } from '../hooks/usePricing'
import { errorMessage, isInsufficientCoins } from '../utils/axios'

/** Mirrors the resume service's validation. */
const MIN_CHARS = 200
const MAX_CHARS = 15000

/** How long typing must pause before the free keyword check runs. */
const PREVIEW_DELAY_MS = 800

const FIELD = 'w-full rounded-xl border-2 border-black/15 bg-white px-3 py-2 text-sm text-[#0A0A0A] outline-none transition focus:border-black/50 placeholder-black/30'

const HISTORY_ICON_BUTTON = 'shrink-0 rounded-lg border border-black/10 px-2.5 text-black/45 transition hover:border-black/30 hover:text-[#0A0A0A] disabled:opacity-40'

const FIT_STYLES = {
    warning: { box: "border-amber-300 bg-amber-50 text-amber-900", Icon: FiAlertTriangle },
    caution: { box: "border-black/10 bg-[#F8F9FA] text-black/70", Icon: FiInfo },
    ok: { box: "border-green-200 bg-green-50 text-green-800", Icon: FiCheckCircle },
}

const formatDate = (value) => new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short" })

function FitNotice({ fit }) {
    const { box, Icon } = FIT_STYLES[fit.tone]

    return (
        <div className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${box}`}>
            <Icon className='mt-0.5 shrink-0' aria-hidden="true" />
            <div>
                <p className='font-semibold'>{fit.title}</p>
                <p className='mt-0.5 leading-5'>{fit.detail}</p>
            </div>
        </div>
    )
}

function JdMatch({ setUser }) {
    const navigate = useNavigate()
    const pricing = usePricing()
    const library = useResumeLibrary()

    const descriptionId = useId()
    const titleId = useId()
    const companyId = useId()
    const formRef = useRef(null)
    const resultRef = useRef(null)
    const reportRef = useRef(null)

    const [chosenId, setChosenId] = useState(null)
    const [uploading, setUploading] = useState(false)
    const [uploadError, setUploadError] = useState(null)
    const [jobDescription, setJobDescription] = useState("")
    const [jobTitle, setJobTitle] = useState("")
    const [company, setCompany] = useState("")
    const [preview, setPreview] = useState({ key: null, data: null })
    const [askingKey, setAskingKey] = useState(null)
    const [confirmedKey, setConfirmedKey] = useState(null)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState(null)
    const [status, setStatus] = useState("")
    const [match, setMatch] = useState(null)
    const [reused, setReused] = useState(false)
    const [history, setHistory] = useState([])
    const [hasMoreHistory, setHasMoreHistory] = useState(false)
    const [loadingMore, setLoadingMore] = useState(false)
    const [openingId, setOpeningId] = useState(null)

    useEffect(() => {
        let cancelled = false

        getJobMatches()
            .then((response) => {
                if (cancelled) return
                setHistory(response?.data ?? [])
                setHasMoreHistory(Boolean(response?.hasMore))
            })
            .catch(() => { if (!cancelled) setHistory([]) })

        return () => { cancelled = true }
    }, [])

    const selectedId = selectedResumeId(library.items, chosenId)
    const selectedResume = library.items.find((item) => item._id === selectedId) ?? null
    const trimmed = jobDescription.trim()
    const length = trimmed.length
    const lengthOk = length >= MIN_CHARS && length <= MAX_CHARS

    // A preview or a confirmation belongs to one (resume, description) pair, so
    // changing either makes it stale on the next render, without an effect to reset it.
    const previewKey = selectedId && lengthOk ? `${selectedId}:${trimmed}` : null

    useEffect(() => {
        if (!previewKey) return undefined

        let cancelled = false

        const timer = setTimeout(() => {
            previewJobMatch({ resumeId: selectedId, jobDescription: trimmed })
                .then((response) => { if (!cancelled) setPreview({ key: previewKey, data: response?.data ?? null }) })
                // The check is a convenience: when it fails, the page simply shows no notice.
                .catch(() => { if (!cancelled) setPreview({ key: previewKey, data: null }) })
        }, PREVIEW_DELAY_MS)

        return () => {
            cancelled = true
            clearTimeout(timer)
        }
    }, [previewKey, selectedId, trimmed])

    const fit = preview.key === previewKey ? describeFit(preview.data) : null
    const asking = askingKey !== null && askingKey === previewKey
    const canAnalyse = Boolean(selectedId) && lengthOk && !loading && !uploading
    const matchCost = costLabel(pricing["jd-match"]?.coins)

    const upload = async (file) => {
        setUploading(true)
        setUploadError(null)

        try {
            const created = await library.add(file)
            if (created?._id) setChosenId(created._id)
        } catch (uploadFailure) {
            setUploadError(errorMessage(uploadFailure, "That PDF could not be added. Please try again."))
        } finally {
            setUploading(false)
        }
    }

    /** On narrow screens the report renders below the form, out of sight. */
    const showResult = () => {
        requestAnimationFrame(() => {
            const node = resultRef.current

            if (!node) return

            node.focus({ preventScroll: true })

            if (window.matchMedia("(max-width: 1023px)").matches) {
                node.scrollIntoView({ behavior: "smooth", block: "start" })
            }
        })
    }

    const runAnalysis = async ({ force = false } = {}) => {
        setLoading(true)
        setError(null)
        setStatus("")

        try {
            const response = await matchJobDescription({ resumeId: selectedId, jobDescription, jobTitle, company, force })

            if (typeof response?.interviewCoin === "number") {
                setUser((prev) => ({ ...prev, interviewCoin: response.interviewCoin }))
            }

            const saved = response.data

            setMatch(saved)
            setReused(response?.reused === true)
            setHistory((previous) => [saved, ...previous.filter((item) => item._id !== saved._id)])
            setStatus(
                response?.reused
                    ? `Showing your earlier report for this job: ${saved.matchScore} out of 100.`
                    : `Match report ready: ${saved.matchScore} out of 100.`
            )
            showResult()
        } catch (analyseError) {
            setError({
                message: errorMessage(analyseError, "Could not analyse this job description. Please try again."),
                needsCoins: isInsufficientCoins(analyseError),
            })
        } finally {
            setLoading(false)
        }
    }

    const analyse = () => {
        if (!canAnalyse) return

        // An unrelated resume costs a confirmation before it costs coins.
        if (fit?.tone === "warning" && confirmedKey !== previewKey) {
            setAskingKey(previewKey)
            return
        }

        runAnalysis()
    }

    const matchAnyway = () => {
        setConfirmedKey(previewKey)
        setAskingKey(null)
        runAnalysis()
    }

    /** Open a saved report. With `refill`, also put its job back in the form, ready for another resume. */
    const openFromHistory = async (item, { refill = false } = {}) => {
        setOpeningId(item._id)
        setError(null)

        try {
            const response = await getJobMatch(item._id)
            const saved = response?.data

            if (!saved) return

            setMatch(saved)
            setReused(false)

            if (refill) {
                setJobDescription(saved.jobDescription ?? "")
                setJobTitle(saved.jobTitle ?? "")
                setCompany(saved.company ?? "")
                formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
            } else {
                showResult()
            }
        } catch (openError) {
            setError({ message: errorMessage(openError, "Could not open that report. Please try again.") })
        } finally {
            setOpeningId(null)
        }
    }

    const deleteFromHistory = async (item) => {
        if (!window.confirm("Delete this report? This cannot be undone.")) return

        try {
            await deleteJobMatch(item._id)
            setHistory((previous) => previous.filter((entry) => entry._id !== item._id))
            if (match?._id === item._id) setMatch(null)
        } catch (deleteError) {
            setError({ message: errorMessage(deleteError, "Could not delete that report. Please try again.") })
        }
    }

    const loadOlderReports = async () => {
        const last = history[history.length - 1]

        if (!last) return

        setLoadingMore(true)

        try {
            const response = await getJobMatches({ before: last.createdAt })
            const older = response?.data ?? []

            setHistory((previous) => [...previous, ...older.filter((item) => !previous.some((entry) => entry._id === item._id))])
            setHasMoreHistory(Boolean(response?.hasMore))
        } catch (loadError) {
            setError({ message: errorMessage(loadError, "Could not load older reports. Please try again.") })
        } finally {
            setLoadingMore(false)
        }
    }

    return (
        <div className='min-h-screen bg-white text-[#0A0A0A]'>
            <nav className='sticky top-0 z-20 border-b border-black/8 bg-white/80 backdrop-blur-xl'>
                <div className='mx-auto flex h-12 max-w-7xl items-center px-3 sm:px-5'>
                    <button type="button" onClick={() => navigate("/dashboard")} className='flex items-center gap-1.5'>
                        <span className='text-sm font-extrabold sm:text-base'>FresherAI</span>
                        <span className='hidden rounded bg-black/5 px-1.5 py-0.5 text-[10px] text-black/50 sm:block'>JD Match</span>
                    </button>
                </div>
            </nav>

            <main className='mx-auto grid max-w-6xl gap-5 px-3 py-6 sm:px-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]'>
                <section ref={formRef} className='space-y-4'>
                    <div>
                        <p className='text-[10px] font-semibold uppercase tracking-widest text-black/40'>JD Match</p>
                        <h1 className='mt-1 flex items-center gap-2 text-xl font-bold sm:text-2xl'>
                            <FiTarget aria-hidden="true" /> Match your resume to a job
                        </h1>
                        <p className='mt-1 text-xs leading-5 text-black/50'>
                            Pick one of your resumes and paste a job description to see how well it fits, which keywords
                            are missing, and bullet points rewritten in the job's language.
                        </p>
                    </div>

                    <ResumePicker
                        items={library.items}
                        loaded={library.loaded}
                        selectedId={selectedId}
                        onSelect={setChosenId}
                        onUpload={upload}
                        uploading={uploading}
                        uploadError={uploadError}
                    />

                    {library.loadError && (
                        <p role="alert" className='rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700'>
                            {errorMessage(library.loadError, "Could not load your resumes. Please reload the page.")}
                        </p>
                    )}

                    <div className='grid gap-3 sm:grid-cols-2'>
                        <div className='flex flex-col gap-1'>
                            <label htmlFor={titleId} className='text-[10px] font-semibold uppercase tracking-wider text-black/70'>Job title <span className='font-normal normal-case text-black/40'>(optional)</span></label>
                            <input id={titleId} value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} maxLength={120} placeholder='Backend Developer' className={FIELD} />
                        </div>
                        <div className='flex flex-col gap-1'>
                            <label htmlFor={companyId} className='text-[10px] font-semibold uppercase tracking-wider text-black/70'>Company <span className='font-normal normal-case text-black/40'>(optional)</span></label>
                            <input id={companyId} value={company} onChange={(e) => setCompany(e.target.value)} maxLength={80} placeholder='Acme Technologies' className={FIELD} />
                        </div>
                    </div>

                    <div className='flex flex-col gap-1'>
                        <label htmlFor={descriptionId} className='text-[10px] font-semibold uppercase tracking-wider text-black/70'>Job description</label>
                        <textarea id={descriptionId} value={jobDescription} onChange={(e) => setJobDescription(e.target.value)}
                            rows={12} maxLength={MAX_CHARS} placeholder='Paste the full job description here...'
                            className={`${FIELD} resize-y leading-5`} />
                        <p className={`text-[10px] ${length > 0 && length < MIN_CHARS ? "text-amber-700" : "text-black/40"}`}>
                            {length.toLocaleString()} / {MAX_CHARS.toLocaleString()} characters
                            {length < MIN_CHARS && ` · at least ${MIN_CHARS} needed`}
                        </p>
                    </div>

                    {fit && <FitNotice fit={fit} />}

                    {error && (
                        <p role="alert" className='rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700'>
                            {error.message}
                            {error.needsCoins && <> <Link to="/billing" className='font-semibold underline'>Buy coins</Link></>}
                        </p>
                    )}

                    {selectedResume && (
                        <p className='text-[11px] text-black/55'>
                            Matching against: <span className='font-semibold text-[#0A0A0A]'>{selectedResume.label}</span>
                        </p>
                    )}

                    {asking ? (
                        <div className='rounded-xl border border-amber-300 bg-amber-50 p-3'>
                            <p role="alert" className='text-xs font-semibold text-amber-900'>Match an unrelated resume anyway?</p>
                            <div className='mt-2 flex flex-wrap gap-2'>
                                <button type="button" onClick={matchAnyway}
                                    className='rounded-lg bg-black px-3 py-1.5 text-xs font-semibold text-white'>
                                    Match anyway{matchCost}
                                </button>
                                <button type="button" onClick={() => setAskingKey(null)}
                                    className='rounded-lg border border-black/15 bg-white px-3 py-1.5 text-xs text-black/70'>
                                    Choose another resume
                                </button>
                            </div>
                        </div>
                    ) : (
                        <button type="button" onClick={analyse} disabled={!canAnalyse}
                            className='h-11 w-full rounded-xl bg-black text-sm font-semibold text-white transition hover:bg-[#1a1a1a] disabled:cursor-not-allowed disabled:opacity-40'>
                            {loading ? "Analyzing…" : `Analyze Match${matchCost}`}
                        </button>
                    )}

                    {history.length > 0 && (
                        <div>
                            <h2 className='mb-2 text-xs font-semibold text-black/60'>Recent analyses</h2>
                            <ul className='space-y-1.5'>
                                {history.map((item) => {
                                    const label = [item.jobTitle, item.company].filter(Boolean).join(" · ") || "Untitled job"
                                    const selected = match?._id === item._id
                                    const opening = openingId === item._id

                                    return (
                                        <li key={item._id} className='flex items-stretch gap-1.5'>
                                            <button type="button" onClick={() => openFromHistory(item)} aria-pressed={selected} disabled={opening}
                                                className={`flex min-w-0 flex-1 items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-xs transition ${selected ? "border-black bg-black/[0.03]" : "border-black/10 hover:border-black/30"}`}>
                                                <span className='min-w-0'>
                                                    <span className='block truncate'>{label}</span>
                                                    {item.resumeLabel && <span className='block truncate text-[10px] text-black/45'>{item.resumeLabel}</span>}
                                                </span>
                                                <span className='shrink-0 text-black/50'>
                                                    {opening ? "Opening…" : `${item.matchScore}/100 · ${formatDate(item.createdAt)}`}
                                                </span>
                                            </button>
                                            <button type="button" onClick={() => openFromHistory(item, { refill: true })} disabled={opening}
                                                aria-label={`Match another resume against: ${label}`} title="Match another resume against this job"
                                                className={HISTORY_ICON_BUTTON}>
                                                <FiRotateCcw size={13} aria-hidden="true" />
                                            </button>
                                            <button type="button" onClick={() => deleteFromHistory(item)}
                                                aria-label={`Delete report: ${label}`} title="Delete this report"
                                                className={HISTORY_ICON_BUTTON}>
                                                <FiTrash2 size={13} aria-hidden="true" />
                                            </button>
                                        </li>
                                    )
                                })}
                            </ul>

                            {hasMoreHistory && (
                                <button type="button" onClick={loadOlderReports} disabled={loadingMore}
                                    className='mt-2 w-full rounded-lg border border-dashed border-black/15 py-2 text-xs text-black/55 transition hover:border-black/35 hover:text-[#0A0A0A] disabled:opacity-40'>
                                    {loadingMore ? "Loading…" : "Show older reports"}
                                </button>
                            )}
                        </div>
                    )}
                </section>

                <section ref={resultRef} tabIndex={-1} aria-label="Match report" className='space-y-3 outline-none'>
                    <p role="status" className='sr-only'>{status}</p>

                    {loading ? (
                        <ReportSkeleton />
                    ) : match ? (
                        <>
                            {reused && (
                                <div className='flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/10 bg-[#F8F9FA] px-3 py-2 text-xs text-black/70'>
                                    <p>You matched this resume against this job before, so this is that report. No coins were used.</p>
                                    <button type="button" onClick={() => runAnalysis({ force: true })} disabled={!canAnalyse}
                                        className='rounded-lg border border-black/15 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0A0A0A] disabled:opacity-40'>
                                        Run it again{matchCost}
                                    </button>
                                </div>
                            )}

                            <ReportActions match={match} reportRef={reportRef} />

                            <div ref={reportRef}>
                                <MatchResult match={match} />
                            </div>
                        </>
                    ) : (
                        <div className='flex h-full min-h-60 flex-col items-center justify-center rounded-2xl border border-dashed border-black/15 bg-[#F8F9FA] p-6 text-center'>
                            <FiTarget size={28} className='text-black/25' aria-hidden="true" />
                            <p className='mt-3 text-sm font-semibold'>Your match report appears here</p>
                            <p className='mt-1 max-w-xs text-xs text-black/45'>
                                Scores, missing keywords and tailored bullet points you can copy straight into your resume.
                            </p>
                        </div>
                    )}
                </section>
            </main>
        </div>
    )
}

export default JdMatch
```

- [ ] **Step 2: Checkpoint**

Run: `cd frontend && npm run lint && npm run build`
Expected: no lint problems; the build succeeds.

---

### Task 8: The pages that receive a report

**Files:**
- Modify: `frontend/src/components/interview/Step1setup.jsx`
- Modify: `frontend/src/pages/Roadmap.jsx`
- Create: `frontend/src/components/resume/jdSuggestions.js`
- Test: `frontend/src/components/resume/jdSuggestions.test.js`
- Create: `frontend/src/components/resume/JdSuggestionsTray.jsx`
- Modify: `frontend/src/pages/ResumeBuilder.jsx` (re-read it first; see Coordination)

- [ ] **Step 1: Prefill the interview setup**

In `frontend/src/components/interview/Step1setup.jsx`:

**Edit 1 of 5.** Replace:

```jsx
import { FiArrowLeft, FiArrowRight, FiBriefcase, FiCheck, FiCheckCircle, FiFileText, FiHome, FiUploadCloud } from 'react-icons/fi'
import { Link, useNavigate } from 'react-router-dom'
```

with:

```jsx
import { FiArrowLeft, FiArrowRight, FiBriefcase, FiCheck, FiCheckCircle, FiFileText, FiHome, FiTarget, FiUploadCloud, FiX } from 'react-icons/fi'
import { Link, useLocation, useNavigate } from 'react-router-dom'
```

**Edit 2 of 5.** Replace:

```jsx
    const { resume } = useSelector((state) => state.resume)
    const [role, setRole] = useState("");
```

with:

```jsx
    const { resume } = useSelector((state) => state.resume)

    // Arriving from a JD Match report: its job, company and focus areas.
    const fromJdMatch = useLocation().state?.fromJdMatch
    const [focusAreas, setFocusAreas] = useState(() => fromJdMatch?.focusAreas ?? [])
    const [role, setRole] = useState(() => fromJdMatch?.role ?? "");
```

**Edit 3 of 5.** Replace:

```jsx
    const [company, setCompany] = useState("")
```

with:

```jsx
    const [company, setCompany] = useState(() => fromJdMatch?.company ?? "")
```

**Edit 4 of 5.** Replace:

```jsx
            const response = await startInterview({ role, type, useResume, resume, difficulty, questionCount, company })
```

with:

```jsx
            const response = await startInterview({ role, type, useResume, resume, difficulty, questionCount, company, focusAreas })
```

**Edit 5 of 5.** Replace:

```jsx
                        <div className='rounded-xl border border-white/10 bg-[#17181E] p-4'>
                            <div className='flex items-center justify-between gap-3'>
                                <div>
                                    <h3 className='text-sm font-medium text-white'>Use Resume</h3>
```

with:

```jsx
                        {focusAreas.length > 0 && (
                            <div className='rounded-xl border border-white/10 bg-[#17181E] p-4'>
                                <h3 className='flex items-center gap-2 text-sm font-medium text-white'>
                                    <FiTarget size={14} aria-hidden="true" /> Focus from your job match
                                </h3>
                                <p className='mt-0.5 text-xs text-zinc-500'>Questions will cover these where they fit.</p>
                                <ul className='mt-3 flex flex-wrap gap-2'>
                                    {focusAreas.map((area) => (
                                        <li key={area} className='inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 py-1 pl-3 pr-1 text-xs text-zinc-200'>
                                            {area}
                                            <button type="button" onClick={() => setFocusAreas((current) => current.filter((item) => item !== area))}
                                                aria-label={`Remove ${area}`} title="Remove"
                                                className='rounded-full p-1 text-zinc-400 hover:bg-white/10 hover:text-white'>
                                                <FiX size={12} aria-hidden="true" />
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        <div className='rounded-xl border border-white/10 bg-[#17181E] p-4'>
                            <div className='flex items-center justify-between gap-3'>
                                <div>
                                    <h3 className='text-sm font-medium text-white'>Use Resume</h3>
```

- [ ] **Step 2: Prefill the roadmap**

If Task 4 was skipped because the roadmap upgrade already takes JD gaps, send `focusSkills` in that API's shape instead of the third edit below.

In `frontend/src/pages/Roadmap.jsx`:

**Edit 1 of 4.** Replace:

```jsx
import { FiCheck, FiChevronDown, FiClock, FiFileText, FiSend, FiX, FiZap } from 'react-icons/fi'
import { Link, useNavigate } from 'react-router-dom'
```

with:

```jsx
import { FiCheck, FiChevronDown, FiClock, FiFileText, FiSend, FiTarget, FiX, FiZap } from 'react-icons/fi'
import { Link, useLocation, useNavigate } from 'react-router-dom'
```

**Edit 2 of 4.** Replace:

```jsx
    const [roadmap, setRoadmap] = useState(null);
    const [role, setRole] = useState("");
```

with:

```jsx
    const [roadmap, setRoadmap] = useState(null);

    // Arriving from a JD Match report: its job and the skills it found missing.
    const fromJdMatch = useLocation().state?.fromJdMatch
    const [focusSkills, setFocusSkills] = useState(() => fromJdMatch?.focusSkills ?? [])
    const [role, setRole] = useState(() => fromJdMatch?.role ?? "");
```

**Edit 3 of 4.** Replace:

```jsx
                useResume: personalise,
                ...(personalise ? { resume } : {}),
            })
```

with:

```jsx
                useResume: personalise,
                ...(personalise ? { resume } : {}),
                ...(focusSkills.length ? { focusSkills } : {}),
            })
```

**Edit 4 of 4.** Replace:

```jsx
                    <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.2 }}
```

with:

```jsx
                    {focusSkills.length > 0 && (
                        <div className='mb-2 flex flex-wrap items-center gap-1.5 rounded-xl border border-black/10 bg-white px-3 py-2 text-[11px] text-black/70'>
                            <FiTarget aria-hidden="true" className='shrink-0' />
                            <span className='font-semibold'>Focusing on gaps from your job match:</span>
                            {focusSkills.map((skill) => (
                                <span key={skill} className='inline-flex items-center gap-1 rounded-full bg-black/5 py-0.5 pl-2 pr-0.5'>
                                    {skill}
                                    <button type="button" onClick={() => setFocusSkills((current) => current.filter((item) => item !== skill))}
                                        aria-label={`Remove ${skill}`} title="Remove"
                                        className='rounded-full p-0.5 text-black/40 hover:bg-black/10 hover:text-black'>
                                        <FiX size={11} aria-hidden="true" />
                                    </button>
                                </span>
                            ))}
                        </div>
                    )}
                    <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.2 }}
```

- [ ] **Step 3: Write the failing test for the builder helpers**

Create `frontend/src/components/resume/jdSuggestions.test.js`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";

import { appendBullet, bulletTargets } from "./jdSuggestions.js";

const draft = {
  experience: [
    { id: "e1", role: "Backend Developer", company: "Acme", description: "• Built APIs" },
    { id: "e2", role: "", company: "", description: "" },
  ],
  projects: [{ id: "p1", name: "URL shortener", description: "" }],
};

test("bullet points can go to any experience or project entry", () => {
  assert.deepEqual(bulletTargets(draft), [
    { value: "experience:e1", label: "Experience: Backend Developer at Acme" },
    { value: "experience:e2", label: "Experience: Untitled experience" },
    { value: "projects:p1", label: "Project: URL shortener" },
  ]);
  assert.deepEqual(bulletTargets({}), []);
});

test("a bullet point is appended as a new line, leaving other entries alone", () => {
  const next = appendBullet(draft, "experience:e1", " Engineered payment integrations. ");

  assert.equal(next.experience[0].description, "• Built APIs\n• Engineered payment integrations.");
  assert.equal(next.experience[1], draft.experience[1]);
  assert.equal(appendBullet(draft, "projects:p1", "Added Redis caching.").projects[0].description, "• Added Redis caching.");
});

test("an unknown target or an empty bullet changes nothing", () => {
  assert.equal(appendBullet(draft, "education:x", "Text"), draft);
  assert.equal(appendBullet(draft, "experience:e1", "   "), draft);
});
```

Run: `cd frontend && node --test src/components/resume/jdSuggestions.test.js`
Expected: FAIL with `Cannot find module ... jdSuggestions.js`.

- [ ] **Step 4: Write the helpers**

Create `frontend/src/components/resume/jdSuggestions.js`:

```js
/**
 * Putting JD Match suggestions into a builder draft. Pure, so it runs under
 * `node --test`; the tray component only wires these to buttons.
 */

const entryLabel = (section, entry) =>
  section === "experience"
    ? [entry.role, entry.company].filter((part) => typeof part === "string" && part.trim()).join(" at ") || "Untitled experience"
    : (typeof entry.name === "string" && entry.name.trim()) || "Untitled project";

/** Every entry a bullet point can go to, as `{ value, label }` options. */
export const bulletTargets = (draft) => [
  ...(draft?.experience ?? []).map((entry) => ({
    value: `experience:${entry.id}`,
    label: `Experience: ${entryLabel("experience", entry)}`,
  })),
  ...(draft?.projects ?? []).map((entry) => ({
    value: `projects:${entry.id}`,
    label: `Project: ${entryLabel("projects", entry)}`,
  })),
];

/**
 * The draft with one bullet point appended to an entry's description, in the
 * same "• " format the AI writing assistant uses. Anything invalid returns the
 * draft unchanged.
 */
export const appendBullet = (draft, target, bullet) => {
  const [section, id] = String(target ?? "").split(":");
  const text = typeof bullet === "string" ? bullet.trim() : "";

  if (!["experience", "projects"].includes(section) || !id || !text) return draft;

  return {
    ...draft,
    [section]: (draft?.[section] ?? []).map((entry) => {
      if (entry.id !== id) return entry;

      const current = (entry.description ?? "").trimEnd();

      return { ...entry, description: current ? `${current}\n• ${text}` : `• ${text}` };
    }),
  };
};
```

Run: `cd frontend && node --test src/components/resume/jdSuggestions.test.js`
Expected: PASS, 3 tests.

- [ ] **Step 5: Create the suggestions tray**

Create `frontend/src/components/resume/JdSuggestionsTray.jsx`:

```jsx
import { useId, useState } from 'react'
import { FiCheck, FiCopy, FiTarget, FiX } from 'react-icons/fi'
import { appendBullet, bulletTargets } from './jdSuggestions'

const SMALL = 'inline-flex items-center gap-1 rounded-md border border-black/15 bg-white px-2 py-1 text-[11px] text-black/70 transition hover:border-black/40 hover:text-[#0A0A0A] disabled:cursor-not-allowed disabled:opacity-40'

/** One suggested bullet point: copy it, or add it to an experience or project entry. */
function SuggestedBullet({ bullet, targets, onAdd }) {
    const selectId = useId()
    const [target, setTarget] = useState("")
    const [added, setAdded] = useState(false)
    const [copied, setCopied] = useState(false)

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(bullet)
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
        } catch {
            // The text is still on screen to select by hand.
        }
    }

    return (
        <li className='rounded-lg border border-black/10 bg-white p-2.5'>
            <p className='text-xs leading-5 text-[#0A0A0A]'>{bullet}</p>
            <div className='mt-2 flex flex-wrap items-center gap-2'>
                <button type="button" onClick={copy} className={SMALL}>
                    {copied ? <FiCheck aria-hidden="true" /> : <FiCopy aria-hidden="true" />} {copied ? "Copied" : "Copy"}
                </button>
                {targets.length > 0 && (
                    <>
                        <label htmlFor={selectId} className='sr-only'>Add this bullet point to</label>
                        <select id={selectId} value={target}
                            onChange={(event) => {
                                setTarget(event.target.value)
                                setAdded(false)
                            }}
                            className='rounded-md border border-black/15 bg-white px-1.5 py-1 text-[11px] text-black/70'>
                            <option value="">Add to…</option>
                            {targets.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                        </select>
                        <button type="button" disabled={!target || added} className={SMALL}
                            onClick={() => {
                                onAdd(target, bullet)
                                setAdded(true)
                            }}>
                            {added ? "Added" : "Add"}
                        </button>
                    </>
                )}
            </div>
        </li>
    )
}

/**
 * Suggestions carried over from a JD Match report. Nothing in the draft
 * changes until the user chooses "Use as my summary" or adds a bullet point.
 */
function JdSuggestionsTray({ suggestions, data, setData, onClose }) {
    const headingId = useId()
    const [summaryApplied, setSummaryApplied] = useState(false)
    const targets = bulletTargets(data)

    const applySummary = () => {
        if (data.summary.trim() && !window.confirm("Replace your current summary with the one from your job match?")) return

        setData((previous) => ({ ...previous, summary: suggestions.summary }))
        setSummaryApplied(true)
    }

    const addBullet = (target, bullet) => setData((previous) => appendBullet(previous, target, bullet))

    return (
        <section aria-labelledby={headingId} className='mb-5 rounded-xl border border-violet-200 bg-violet-50/60 p-3'>
            <div className='flex items-start justify-between gap-3'>
                <div>
                    <h3 id={headingId} className='flex items-center gap-1.5 text-xs font-semibold text-violet-800'>
                        <FiTarget aria-hidden="true" /> From your job match{suggestions.jobLabel ? `: ${suggestions.jobLabel}` : ""}
                    </h3>
                    <p className='mt-0.5 text-[11px] text-black/55'>Use only what is true for you. Nothing changes until you choose.</p>
                </div>
                <button type="button" onClick={onClose} aria-label="Close job match suggestions" title="Close"
                    className='rounded-md p-1 text-black/40 hover:bg-black/5 hover:text-[#0A0A0A]'>
                    <FiX size={14} aria-hidden="true" />
                </button>
            </div>

            {suggestions.summary && (
                <div className='mt-3'>
                    <p className='text-[10px] font-semibold uppercase tracking-wider text-black/50'>Summary</p>
                    <p className='mt-1 text-xs leading-5 text-[#0A0A0A]'>{suggestions.summary}</p>
                    <button type="button" onClick={applySummary} disabled={summaryApplied} className={`mt-2 ${SMALL}`}>
                        {summaryApplied ? "Summary updated" : "Use as my summary"}
                    </button>
                </div>
            )}

            {suggestions.bullets?.length > 0 && (
                <div className='mt-3'>
                    <p className='text-[10px] font-semibold uppercase tracking-wider text-black/50'>Bullet points</p>
                    {targets.length === 0 && (
                        <p className='mt-1 text-[11px] text-black/50'>Add an experience or project entry to place these, or copy them.</p>
                    )}
                    <ul className='mt-1.5 space-y-2'>
                        {suggestions.bullets.map((bullet) => (
                            <SuggestedBullet key={bullet} bullet={bullet} targets={targets} onAdd={addBullet} />
                        ))}
                    </ul>
                </div>
            )}
        </section>
    )
}

export default JdSuggestionsTray
```

- [ ] **Step 6: Show the tray in the builder**

In `frontend/src/pages/ResumeBuilder.jsx`:

**Edit 1 of 4.** Replace:

```jsx
import { useNavigate } from 'react-router-dom'
```

with:

```jsx
import { useLocation, useNavigate } from 'react-router-dom'
```

**Edit 2 of 4.** Replace:

```jsx
import PreviewResume from '../components/resume/PreviewResume'
```

with:

```jsx
import PreviewResume from '../components/resume/PreviewResume'
import JdSuggestionsTray from '../components/resume/JdSuggestionsTray'
```

**Edit 3 of 4.** Replace:

```jsx
  const [showPreview, setShowPreview] = useState(false)
```

with:

```jsx
  const [showPreview, setShowPreview] = useState(false)

  // Arriving from a JD Match report: its tailored summary and bullet points.
  const jdSuggestions = useLocation().state?.fromJdMatch
  const [showSuggestions, setShowSuggestions] = useState(Boolean(jdSuggestions))
```

**Edit 4 of 4.** Replace:

```jsx
          <div className='border-t border-black/8 mb-4' />

          <ResumeForm
```

with:

```jsx
          <div className='border-t border-black/8 mb-4' />

          {showSuggestions && jdSuggestions && (
            <JdSuggestionsTray suggestions={jdSuggestions} data={data} setData={setData} onClose={() => setShowSuggestions(false)} />
          )}

          <ResumeForm
```

- [ ] **Step 7: Checkpoint**

Run: `cd frontend && npm run test:unit && npm run lint && npm run build`
Expected: every unit test passes; no lint problems; the build succeeds.

---

### Task 9: Browser tests for the report and its next steps

**Files:**
- Modify: `frontend/tests/ui.e2e.mjs`

- [ ] **Step 1: Replace the report test**

In `frontend/tests/ui.e2e.mjs`, replace the `SAMPLE_REPORT` constant and the whole `runJdReportTests` function (both added in Phase 2) with:

```js
/** A stored version 2 report, served through mocked history requests, so the report and its next steps are tested without a paid match. */
const SAMPLE_REPORT = {
  _id: "64b7f9c2f1a2b3c4d5e6f7a9",
  schemaVersion: 2,
  jobTitle: "Backend Developer",
  company: "Acme Pay",
  resumeId: "64b7f9c2f1a2b3c4d5e6f7a8",
  resumeLabel: "priya-backend",
  matchScore: 62,
  scoreBreakdown: { mustHave: 22, experience: 18, eligibility: 15, keywords: 7 },
  verdict: "Solid Node.js experience, but API security, AWS and testing are missing.",
  applyAdvice: "upskill-first",
  upskillWeeks: 6,
  relevance: "related",
  keywordCoverage: { matched: ["Node.js", "MongoDB", "Redis"], missing: ["JWT", "AWS"], coverage: 0.36 },
  requirements: [
    { requirement: "Node.js with Express.js", importance: "must", status: "met", evidence: "Skills: Node.js, Express", howToClose: "" },
    {
      requirement: "API security with JWT and OAuth",
      importance: "must",
      status: "missing",
      evidence: "",
      howToClose: "Add JWT authentication to a project.",
    },
  ],
  keywordGaps: [
    { keyword: "JWT", priority: "high", whereToAdd: "Learn first" },
    { keyword: "Git", priority: "medium", whereToAdd: "Skills" },
  ],
  bulletRewrites: [
    {
      original: "Built payment integrations and a microservice gateway in production.",
      rewritten: "Engineered payment integrations and a production microservice gateway in Node.js.",
      keywordsAdded: ["Node.js"],
    },
  ],
  tailoredSummary: "Backend developer building Node.js REST APIs with MongoDB and Redis.",
  projectIdeas: [{ title: "JWT-protected REST API", stack: "Node.js, Express, JWT", whyItHelps: "Shows API security." }],
  interviewTopics: ["REST API design", "JWT authentication"],
  recommendations: ["Add a JWT project to your resume."],
  matchedSkills: ["Node.js", "MongoDB", "Redis"],
  missingKeywords: ["JWT", "Git"],
  gaps: ["API security with JWT and OAuth"],
  tailoredBullets: ["Engineered payment integrations and a production microservice gateway in Node.js."],
  createdAt: "2026-09-13T08:00:00.000Z",
};

const runJdReportTests = async (page) => {
  suite("JD match report");

  resetDiagnostics();

  const listPath = "/api/resume/jd-match";
  const itemPath = `${listPath}/${SAMPLE_REPORT._id}`;
  const summary = Object.fromEntries(
    ["_id", "jobTitle", "company", "resumeId", "resumeLabel", "matchScore", "schemaVersion", "applyAdvice", "relevance", "createdAt"].map(
      (key) => [key, SAMPLE_REPORT[key]]
    )
  );

  // Keep the real response's headers (CORS included) and swap in the stored report.
  const serveStored = async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const method = request.method();

    if (method === "GET" && pathname === listPath) {
      return route.fulfill({ response: await route.fetch(), json: { success: true, data: [summary], hasMore: false } });
    }

    if (method === "GET" && pathname === itemPath) {
      return route.fulfill({
        response: await route.fetch(),
        status: 200,
        json: { success: true, data: { ...SAMPLE_REPORT, jobDescription: BACKEND_JOB } },
      });
    }

    if (method === "DELETE" && pathname === itemPath) {
      return route.fulfill({ response: await route.fetch(), status: 200, json: { success: true, message: "Match deleted" } });
    }

    return route.fallback();
  };

  const isJdMatchRequest = (url) => url.href.startsWith(`${API}${listPath}`);

  const openStoredReport = async () => {
    await page.goto(`${APP}/jd-match`, { waitUntil: "networkidle" });
    await page.locator("button:has-text('Backend Developer · Acme Pay')").click();
    await page.waitForSelector("text=How the score adds up", { timeout: 10000 });
  };

  await page.route(isJdMatchRequest, serveStored);

  try {
    await test("a stored report opens from history with every section", async () => {
      await openStoredReport();

      for (const text of [
        "1 of 2 must-have requirements met",
        "From your resume:",
        "Upskill first · about 6 weeks",
        "Missing · High priority",
        "Bullet points in the job's language",
        "Summary for this job",
        "Projects that would close the gaps",
        "Likely interview topics",
      ]) {
        await page.waitForSelector(`text=${text}`, { timeout: 10000 });
      }
    });

    await shot(page, "jd-match-report");

    await test("practising an interview carries the job and its focus areas", async () => {
      await page.locator("button:has-text('Practice an interview for this job')").click();
      await page.waitForURL(/\/interview$/, { timeout: 10000 });
      await page.waitForSelector("text=Focus from your job match", { timeout: 10000 });

      const role = await page.locator("input[placeholder='Backend Developer']").inputValue();

      assert(role === "Backend Developer", `the role was not filled in: "${role}"`);
      assert(await page.locator("text=REST API design").first().isVisible(), "the focus areas are missing");
    });

    await test("a roadmap for the gaps carries the job and its missing skills", async () => {
      await openStoredReport();
      await page.locator("button:has-text('Roadmap for these gaps')").click();
      await page.waitForURL(/\/roadmap$/, { timeout: 10000 });
      await page.waitForSelector("text=Focusing on gaps from your job match", { timeout: 10000 });

      const role = await page.locator("input[placeholder='Backend Developer']").inputValue();

      assert(role === "Backend Developer", `the role was not filled in: "${role}"`);
    });

    await test("the Resume Builder offers the tailored summary and bullet points", async () => {
      await openStoredReport();
      await page.locator("button:has-text('Use in Resume Builder')").click();
      await page.waitForURL(/\/resume$/, { timeout: 10000 });
      await page.waitForSelector("text=/From your job match/", { timeout: 10000 });
      await page.waitForSelector("button:has-text('Use as my summary')", { timeout: 5000 });
    });

    await test("matching another resume refills the form with the saved job", async () => {
      await page.goto(`${APP}/jd-match`, { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Match another resume against: Backend Developer · Acme Pay" }).click();
      await page.waitForFunction((expected) => document.querySelector("textarea")?.value === expected, BACKEND_JOB, {
        timeout: 10000,
      });
    });

    await test("a report can be deleted from history", async () => {
      page.once("dialog", (dialog) => dialog.accept());
      await page.getByRole("button", { name: "Delete report: Backend Developer · Acme Pay" }).click();
      await page.waitForSelector("button:has-text('Backend Developer · Acme Pay')", { state: "detached", timeout: 10000 });
    });

    await test("JD match report logs no errors", async () => {
      assertClean("jd match report");
    });
  } finally {
    await page.unroute(isJdMatchRequest, serveStored);
  }
};
```

The call `await runJdReportTests(page);` added to `main` in Phase 2 stays as it is.

- [ ] **Step 2: Run the browser suite**

Announce the run to the other sessions, and make sure no other e2e or UI run is in progress. Start the stack as described at the top of `frontend/tests/ui.e2e.mjs`, then:

Run: `cd frontend && npm run test:ui`
Expected: `0 failed`. The "JD match report" suite shows 7 PASS lines, and the later interview test still sees 450 coins (nothing here spends any).

---

### Task 10: Documentation and final verification

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Describe the next steps**

In `README.md`, at the end of the "Fifth pass: JD Match resume library" section, append:

~~~markdown
### From report to next step

- **Practice an interview for this job** opens the interview setup with the job's role,
  company and focus areas (`focusAreas`, up to 8, on `POST /api/interview/start`).
- **Roadmap for these gaps** opens the roadmap generator with the missing skills
  (`focusSkills`, up to 12, on `POST /api/roadmap/generate`).
- **Use in Resume Builder** offers the tailored summary and bullet points in a tray.
  Nothing in the draft changes until the user chooses.
- **Copy report** and **Download PDF** keep a copy.

Matching the same resume against the same job again, within 30 days, returns the saved
report without charging (`reused: true`); `force: true` runs it again. History is a list
of summaries, paged with `GET /api/resume/jd-match?before=<createdAt>`, and
`GET` and `DELETE /api/resume/jd-match/:id` open or remove one report.
~~~

- [ ] **Step 2: Full verification**

Run each, one at a time, announcing the e2e and UI runs to the other sessions:

1. `cd backend && npm run test:unit`, expecting every test to pass (the Phase 2 total plus 10).
2. `cd backend && npm test`, expecting `0 failed`.
3. `cd frontend && npm run test:unit && npm run lint && npm run build`, expecting every unit test to pass (the Phase 2 total plus 8), no lint problems and a successful build.
4. The browser suite from Task 9, expecting `0 failed`.

- [ ] **Step 3: Acceptance check with the user**

1. From a report, "Practice an interview for this job" opens the setup with the role and the focus chips. Starting it (paid) produces questions that touch those areas.
2. "Roadmap for these gaps" shows the chips, and the generated roadmap covers them.
3. In the builder, "Use as my summary" replaces the summary after confirming, and "Add" appends the bullet to the chosen entry.
4. Running the same match twice charges once and shows the "earlier report" notice; "Run it again" charges.
5. Deleting a report removes it; "Show older reports" appears once there are more than 10.
