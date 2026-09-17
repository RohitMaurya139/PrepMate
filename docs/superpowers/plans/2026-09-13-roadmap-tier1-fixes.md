# Roadmap Builder Tier 1 (Defect Fixes) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove the visibly broken parts of generated roadmaps. That means dead documentation links, YouTube quota burn, durations and levels the model invents, unbounded module lists, a saved record that forgets the request, no way to delete, and salary bands that start above what most freshers target.

**Architecture:**
- **Generation** stays a single LLM call. Everything that can be computed (module weeks, total duration, starting level) is now derived in `roadmap-normalise.js` instead of trusted.
- **Documentation links** pass through a new SSRF-guarded link checker before they are saved.
- **YouTube searches** go through a quota circuit breaker and use a short per-skill search phrase.
- **API and page:** the API stores the request as asked, and the page gains delete, fresher salary bands and keyboard/a11y fixes.

**Tech Stack:** Node 22 ESM services (Express 5, Mongoose 9, LangGraph), `node:test`, Redis via `backend/shared/redis`, React 19 + Vite 8 + Tailwind 4 + `motion`, and the `playwright-core` UI suite.

**Status:** executed on 2026-09-13; all 13 tasks are done.
- Task 8's controller change was applied first, so a stack booted by another session mid-way would still work.
- Verification: backend unit 182/182, frontend unit 95/95, lint and build clean, backend e2e 96/0, UI 57/0.
- The backend e2e run came from the resume-scorer session on the same code, with all 8 new roadmap tests passing. At the user's choice it was not repeated.

**Scope:** Tier 1 of the 2026-09-13 roadmap audit. Tier 2 (rich phased roadmap, streaming, new result page) gets its own plan once this one ships.

**No git:** this project is not a git repository, so each task ends with passing tests instead of a commit.

**Test-run rules:** the backend e2e suite and the UI suite use real MongoDB, real LLM calls and Redis on port 6379. Run them one at a time, only in Task 13, and never from parallel subagents.

---

## Decisions baked into this plan

| Topic | Decision | Why |
|---|---|---|
| Module length | The model returns a numeric `weeks` per module (assuming ~10 h of study a week). The total is their sum, and both labels are computed. | A live run put "12 months" over 36 weeks of modules. |
| Level | No resume gives `Beginner`. A personalised plan takes its level from the first two modules' difficulty. The UI label changes to "Starts at". | A live run said "Advanced" for a from-scratch plan and for a 58/100 fresher. |
| Module cap | At most 15 modules, with text fields clamped. | Every module triggers a video search and a link check. |
| Stored request | `role`, `targetPackage` and `useResume` are saved from the request, never from the model's echo. | History could not tell roadmaps apart. |
| Link check | See the rules list below this table. | A live run found 3 of 22 links returned 404 and 2 bounced to a homepage. The URLs come from prompts built on user input, which is an SSRF risk. |
| YouTube | Search by the model's 2–5 word `videoQuery`. See the pause rules below this table. | A live run saw 12 of 12 searches fail, yet every roadmap still fired all of them. |
| e2e | `YOUTUBE_API_BASE_URL` points the roadmap service at an in-process stub. | Each e2e run spent ~20–30 real searches. |
| Salary bands | 4, 6, 8, 10, 15, 20, 30 and 40 LPA, defaulting to 8 LPA. | The list started at 10 LPA and defaulted to 20. |
| Fixed while in these files | Role input label; Enter submits; Escape or an outside click closes the package list; the logo is a real button; history rows use valid button content; the history list returns summaries (max 50). | Same components, and all were audit suggestions. |

**Link-check rules:**
- Only `https` on port 443 is allowed, with no IP addresses and no credentials in the URL.
- Every address the host resolves to must be public, and the connection is pinned to the checked address.
- Try HEAD first and fall back to GET. Follow at most 3 redirects.
- A deep link that redirects to `/` counts as broken.
- Drop links that return 404 or 410, or whose host does not exist (NXDOMAIN).
- Keep links that return 401, 403, 429 or 5xx, or time out.
- Cache verdicts: ok and unsafe for 7 days, broken for 1 day.

**YouTube pause rules:**
- A daily-quota error (seen live as HTTP 429 `rateLimitExceeded` with "…per day" in the message) pauses searches until midnight Pacific.
- A per-minute 429 pauses them for 60 s.
- A key or configuration error pauses them for 10 min.
- The cache and the breaker are namespaced by the API base URL.

---

## File structure

**Backend — `backend/services/roadmap/`**

| File | Change | Responsibility |
|---|---|---|
| `configs/roadmap-normalise.js` | Rewrite | Coerce the reply; derive weeks, total duration and level; cap and clamp |
| `configs/roadmap-normalise.test.js` | Rewrite | Unit tests |
| `configs/roadmap-input.js` | Create | The user message, with every sanitised resume field |
| `configs/roadmap-input.test.js` | Create | Unit tests, plus a prompt/normaliser JSON contract test |
| `configs/roadmap.prompt.js` | Rewrite | Ask for `weeks` and `videoQuery`; stop asking for duration and level |
| `agents/roadmap.agent.js` | Modify | Use `buildRoadmapMessage` |
| `configs/link-safety.js` | Create | Pure guards: public-address check, URL rules, pinned safe DNS lookup, verdict helpers |
| `configs/link-safety.test.js` | Create | Unit tests |
| `configs/link-check.js` | Create | HEAD/GET check with redirects; bounded-concurrency batch with a verdict cache |
| `configs/link-check.test.js` | Create | Unit tests with a fake transport |
| `configs/youtube-quota.js` | Create | Pure: recognise quota errors and compute the pause length |
| `configs/youtube-quota.test.js` | Create | Unit tests |
| `configs/video-pick.js` | Modify | `topicCacheKey(topic, namespace)` |
| `configs/video-pick.test.js` | Modify | Namespace test |
| `configs/youtube.js` | Rewrite | Base URL override, namespaced cache, quota breaker |
| `agents/resource.agent.js` | Rewrite | Search by `videoQuery`, verify docs links, stricter docs prompt |
| `models/roadmap.model.js` | Modify | `role`, `useResume`, `totalWeeks`, module `weeks` |
| `controllers/roadmap.controller.js` | Modify | Save request fields; list projection and limit |

**Other files**

| File | Change |
|---|---|
| `backend/tests/e2e.mjs` | YouTube stub; assertions for the stored request, derived fields, delete and the list |
| `frontend/src/pages/Roadmap.jsx` | Bands, form/Enter, label, Escape/outside click, delete with confirm, role and badge in history |
| `frontend/src/components/roadmap/RoadmapResult.jsx` | "Starts at", role line, personalised badge, study-hours note |
| `frontend/tests/ui.e2e.mjs` | Fixture-backed tests for generate, delete, label, bands and Escape |
| `README.md` | Architecture row, config table, "Fourth pass" notes |

Run each backend unit test file below with `node --test <file>` from `backend/`. `npm run test:unit` already includes `services/roadmap/configs/*.test.js`.

---

### Task 1: Derive weeks, total duration and level in the normaliser

**Files:**
- Rewrite: `backend/services/roadmap/configs/roadmap-normalise.test.js`
- Rewrite: `backend/services/roadmap/configs/roadmap-normalise.js`

- [ ] **Step 1: Replace the test file with the new tests**

```js
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  MAX_MODULES,
  deriveLevel,
  formatTotalDuration,
  formatWeeks,
  normaliseRoadmap,
  parseWeeks,
} from "./roadmap-normalise.js";

const state = { role: "Backend Developer", targetPackage: "20 LPA", useResume: false };

test("the overall duration is the sum of the module weeks, not the model's own figure", () => {
  const roadmap = normaliseRoadmap(
    {
      duration: "12 months",
      modules: [
        { title: "APIs", weeks: 4 },
        { title: "SQL", weeks: "3 weeks" },
        { title: "Caching", duration: "2-3 weeks" },
      ],
    },
    state
  );

  assert.deepEqual(
    roadmap.modules.map((module) => [module.weeks, module.duration]),
    [
      [4, "4 weeks"],
      [3, "3 weeks"],
      [2.5, "2.5 weeks"],
    ]
  );
  assert.equal(roadmap.totalWeeks, 9.5);
  assert.equal(roadmap.duration, "9.5 weeks (~2 months)");
});

test("module lengths in days, months or nonsense become half-week values in range", () => {
  const roadmap = normaliseRoadmap(
    {
      modules: [
        { title: "A", weeks: "10 days" },
        { title: "B", weeks: "1 month" },
        { title: "C", weeks: "soon" },
        { title: "D", weeks: 40 },
        { title: "E", weeks: 0.1 },
      ],
    },
    state
  );

  assert.deepEqual(roadmap.modules.map((module) => module.weeks), [1.5, 4.5, 1, 12, 0.5]);
});

test("parseWeeks reads numbers and the common phrasings, and rejects the rest", () => {
  assert.equal(parseWeeks(2), 2);
  assert.equal(parseWeeks("2 weeks"), 2);
  assert.equal(parseWeeks("2 to 4 weeks"), 3);
  assert.equal(parseWeeks("14 days"), 2);
  assert.equal(parseWeeks(0), null);
  assert.equal(parseWeeks(Number.NaN), null);
  assert.equal(parseWeeks("a while"), null);
  assert.equal(parseWeeks(undefined), null);
});

test("a roadmap built without a resume starts at Beginner, whatever the model claims", () => {
  const roadmap = normaliseRoadmap(
    { level: "Advanced", modules: [{ title: "Distributed Systems", difficulty: "hard" }] },
    state
  );

  assert.equal(roadmap.level, "Beginner");
});

test("a personalised roadmap's level follows its opening modules", () => {
  const personalised = { useResume: true };
  const withDifficulties = (...difficulties) => difficulties.map((difficulty) => ({ difficulty }));

  assert.equal(deriveLevel(withDifficulties("Easy", "Easy", "Hard"), personalised), "Beginner");
  assert.equal(deriveLevel(withDifficulties("Easy", "Medium"), personalised), "Beginner");
  assert.equal(deriveLevel(withDifficulties("Medium", "Medium", "Easy"), personalised), "Intermediate");
  assert.equal(deriveLevel(withDifficulties("Hard", "Medium"), personalised), "Advanced");
  assert.equal(deriveLevel([], personalised), "Beginner");
});

test("difficulty is coerced to the schema's enum and a missing description is filled in", () => {
  const roadmap = normaliseRoadmap(
    {
      modules: [
        { title: "Caching", difficulty: "hard", description: "   " },
        { title: "Queues", difficulty: "insane" },
      ],
    },
    state
  );

  assert.equal(roadmap.modules[0].difficulty, "Hard");
  assert.equal(roadmap.modules[1].difficulty, "Medium");
  assert.match(roadmap.modules[0].description, /Caching/);
});

test("modules without a title are dropped and at most MAX_MODULES are kept", () => {
  const many = Array.from({ length: MAX_MODULES + 5 }, (_, index) => ({ title: `Module ${index + 1}` }));
  const roadmap = normaliseRoadmap({ modules: [{ description: "no title" }, null, ...many] }, state);

  assert.equal(MAX_MODULES, 15);
  assert.equal(roadmap.modules.length, MAX_MODULES);
  assert.equal(roadmap.modules[0].title, "Module 1");
});

test("long text is clamped, and the video search phrase falls back to the title", () => {
  const roadmap = normaliseRoadmap(
    {
      modules: [
        { title: "T".repeat(200), description: "D".repeat(1000) },
        { title: "SQL", videoQuery: "  sql joins  " },
      ],
    },
    state
  );

  assert.equal(roadmap.modules[0].title.length, 90);
  assert.equal(roadmap.modules[0].description.length, 500);
  assert.equal(roadmap.modules[0].videoQuery, roadmap.modules[0].title);
  assert.equal(roadmap.modules[1].videoQuery, "sql joins");
});

test("an unusable reply yields no modules and a title built from the role", () => {
  const roadmap = normaliseRoadmap(null, state);

  assert.deepEqual(roadmap.modules, []);
  assert.equal(roadmap.title, "Backend Developer Roadmap");
});

test("durations read naturally", () => {
  assert.equal(formatWeeks(1), "1 week");
  assert.equal(formatWeeks(0.5), "0.5 weeks");
  assert.equal(formatTotalDuration(6), "6 weeks");
  assert.equal(formatTotalDuration(36), "36 weeks (~8 months)");
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd backend && node --test services/roadmap/configs/roadmap-normalise.test.js`
Expected: FAIL with `SyntaxError: The requested module './roadmap-normalise.js' does not provide an export named 'MAX_MODULES'`

- [ ] **Step 3: Replace the implementation**

```js
/**
 * Coerce the model's roadmap reply into the Roadmap schema's shape.
 *
 * The schema has required fields and strict enums, so a lowercase "medium", a
 * missing duration or a module without a description used to fail the whole
 * save after the model had already been paid for. Kept free of the LLM client
 * so it can be unit tested.
 *
 * Anything that can be computed is no longer taken from the model. Left to
 * itself it labelled a from-scratch plan "Advanced" and put "12 months" over
 * modules that added up to 36 weeks.
 */

const DIFFICULTIES = new Set(["Easy", "Medium", "Hard"]);
const DIFFICULTY_SCORE = { Easy: 0, Medium: 1, Hard: 2 };

/** Each module costs a video search and a link check, so the count is capped. */
export const MAX_MODULES = 15;

const MIN_WEEKS = 0.5;
const MAX_WEEKS = 12;
const WEEKS_PER_MONTH = 4.345;

const LIMITS = { title: 120, moduleTitle: 90, description: 500, videoQuery: 60 };

const capitalize = (value = "") =>
  String(value).charAt(0).toUpperCase() + String(value).slice(1).toLowerCase();

const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max).trim() : "");

/**
 * A module's length in weeks, from a number or from text such as "2 weeks",
 * "2-3 weeks", "10 days" or "1 month". Null when there is nothing usable.
 */
export const parseWeeks = (value) => {
  if (typeof value === "number") return Number.isFinite(value) && value > 0 ? value : null;

  const match = /(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?))?\s*(day|week|month)?/i.exec(
    String(value ?? "")
  );

  if (!match) return null;

  const low = Number(match[1]);
  const high = match[2] ? Number(match[2]) : low;
  const average = (low + high) / 2;

  if (!(average > 0)) return null;

  const unit = match[3]?.toLowerCase();

  if (unit === "day") return average / 7;
  if (unit === "month") return average * WEEKS_PER_MONTH;

  return average;
};

/** Clamped to a sensible range and rounded to the nearest half week. */
const roundWeeks = (weeks) => Math.min(MAX_WEEKS, Math.max(MIN_WEEKS, Math.round(weeks * 2) / 2));

export const formatWeeks = (weeks) => `${weeks} ${weeks === 1 ? "week" : "weeks"}`;

/** "6 weeks", or "36 weeks (~8 months)" once months read more naturally. */
export const formatTotalDuration = (weeks) =>
  weeks >= 8 ? `${formatWeeks(weeks)} (~${Math.round(weeks / WEEKS_PER_MONTH)} months)` : formatWeeks(weeks);

/**
 * Where the plan starts. Without a resume the prompt asks for a roadmap from
 * the beginning; a personalised one starts wherever its opening modules do.
 */
export const deriveLevel = (modules, { useResume } = {}) => {
  if (!useResume) return "Beginner";

  const opening = modules.slice(0, 2).map((module) => DIFFICULTY_SCORE[module.difficulty] ?? 1);

  if (!opening.length) return "Beginner";

  const average = opening.reduce((sum, score) => sum + score, 0) / opening.length;

  if (average <= 0.5) return "Beginner";
  if (average < 1.5) return "Intermediate";
  return "Advanced";
};

export const normaliseRoadmap = (parsed, state) => {
  const modules = (Array.isArray(parsed?.modules) ? parsed.modules : [])
    .filter((module) => text(module?.title, LIMITS.moduleTitle))
    .slice(0, MAX_MODULES)
    .map((module) => {
      const title = text(module.title, LIMITS.moduleTitle);
      const difficulty = capitalize(module.difficulty);
      const weeks = roundWeeks(parseWeeks(module.weeks) ?? parseWeeks(module.duration) ?? 1);

      return {
        title,
        weeks,
        duration: formatWeeks(weeks),
        difficulty: DIFFICULTIES.has(difficulty) ? difficulty : "Medium",
        // Required by the schema, which rejects an empty string.
        description:
          text(module.description, LIMITS.description) || `Study ${title} and practise it in a small project.`,
        // Not stored: the phrase the tutorial search uses.
        videoQuery: text(module.videoQuery, LIMITS.videoQuery) || title,
      };
    });

  const totalWeeks = modules.reduce((sum, module) => sum + module.weeks, 0);

  return {
    title: text(parsed?.title, LIMITS.title) || `${state.role} Roadmap`,
    totalWeeks,
    duration: formatTotalDuration(totalWeeks),
    level: deriveLevel(modules, state),
    modules,
  };
};
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd backend && node --test services/roadmap/configs/roadmap-normalise.test.js`
Expected: `# pass 10` and `# fail 0`

---

### Task 2: Send the whole sanitised resume and ask the model for weeks and a search phrase

**Files:**
- Create: `backend/services/roadmap/configs/roadmap-input.test.js`
- Create: `backend/services/roadmap/configs/roadmap-input.js`
- Rewrite: `backend/services/roadmap/configs/roadmap.prompt.js`
- Rewrite: `backend/services/roadmap/agents/roadmap.agent.js`

- [ ] **Step 1: Write the failing tests**

```js
import { test } from "node:test";
import assert from "node:assert/strict";

import { sanitizeResume } from "../../../shared/prompt-input.js";
import roadmapPrompt from "./roadmap.prompt.js";
import { RESUME_FIELDS, buildRoadmapMessage, resumeContext } from "./roadmap-input.js";

const resume = sanitizeResume({
  name: "Priya Sharma",
  email: "priya@example.com",
  summary: "Final-year B.Tech student looking for a full stack role.",
  skills: ["HTML", "CSS", "React"],
  education: ["B.Tech Computer Science, 2026, CGPA 7.4"],
  strengths: ["Frontend fundamentals"],
  weaknesses: ["No testing", "Limited DSA practice"],
  missingSkills: ["Node.js", "Testing"],
  score: 58,
});

test("a personalised request carries the weaknesses and education along with the skills", () => {
  const message = buildRoadmapMessage({
    role: "Full Stack Developer",
    targetPackage: "8 LPA",
    useResume: true,
    resume,
  });

  for (const expected of [
    "Full Stack Developer",
    "8 LPA",
    "No testing",
    "Limited DSA practice",
    "B.Tech Computer Science",
    "Frontend fundamentals",
    "Node.js",
  ]) {
    assert.ok(message.includes(expected), `the prompt is missing "${expected}"`);
  }
});

test("only the prompt's own fields are forwarded", () => {
  const context = resumeContext({
    useResume: true,
    resume: { ...resume, email: "priya@example.com", extractedText: "raw pdf text" },
  });

  assert.deepEqual(Object.keys(context).sort(), [...RESUME_FIELDS].sort());
});

test("a roadmap without personalisation sends no resume", () => {
  const message = buildRoadmapMessage({ role: "Backend Developer", targetPackage: "20 LPA", useResume: false, resume });

  assert.match(message, /Resume:\nnull$/);
  assert.ok(!message.includes("No testing"));
});

test("the prompt's JSON example asks for exactly the fields the normaliser reads", () => {
  const example = roadmapPrompt.slice(roadmapPrompt.indexOf("{"), roadmapPrompt.lastIndexOf("}") + 1);
  const parsed = JSON.parse(example);

  assert.deepEqual(Object.keys(parsed), ["title", "modules"]);
  assert.deepEqual(Object.keys(parsed.modules[0]), ["title", "weeks", "difficulty", "description", "videoQuery"]);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd backend && node --test services/roadmap/configs/roadmap-input.test.js`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `roadmap-input.js`

- [ ] **Step 3: Create `roadmap-input.js`**

```js
/**
 * The user message for roadmap generation, kept apart from the agent so it can
 * be tested without the LLM client.
 *
 * The agent used to forward seven resume fields, so the weaknesses ("No
 * testing", "Limited DSA practice") and the education that sanitizeResume keeps
 * never reached the model.
 */

export const RESUME_FIELDS = Object.freeze([
  "summary",
  "suggestedRole",
  "score",
  "education",
  "experience",
  "projects",
  "skills",
  "strengths",
  "weaknesses",
  "missingSkills",
  "recommendations",
]);

/** The resume fields the prompt uses, or null for a roadmap that is not personalised. */
export const resumeContext = (state) =>
  state.useResume && state.resume
    ? Object.fromEntries(RESUME_FIELDS.map((field) => [field, state.resume[field]]))
    : null;

export const buildRoadmapMessage = (state) =>
  [
    `Target Role:\n${state.role}`,
    `Target Package:\n${state.targetPackage}`,
    `Resume:\n${JSON.stringify(resumeContext(state), null, 2)}`,
  ].join("\n\n");
```

- [ ] **Step 4: Replace `roadmap.prompt.js`**

The prompt must contain no `{` or `}` outside the JSON example, because the contract test slices the example out by brace position.

```js
const roadmapPrompt = `
You are an Expert Career Mentor, Senior Software Engineer and Learning Roadmap Generator.

Your task is to generate a highly personalized roadmap that helps a user achieve their target role and salary.

You will receive:

- Target Role
- Target Package
- Resume (optional): summary, suggested role, score, education, experience, projects, skills, strengths, weaknesses, missing skills and recommendations

Instructions:

1. Carefully analyze the resume if provided.
2. If a resume is provided:
   - Do NOT include topics the user already knows well.
   - Focus primarily on the missing skills, the weaknesses and the recommendations.
   - Use the education and experience to judge where the user is starting from.
   - Build upon the user's existing knowledge.
3. If no resume is provided:
   - Generate a complete roadmap from beginner to job-ready.
4. Arrange modules in the correct learning order.
5. Include only the skills, tools and technologies required for the target role and package.
6. Use the latest industry trends while planning the roadmap.
7. Each module should depend naturally on previous modules.
8. Generate between 8 and 15 modules.
9. Set "weeks" to a realistic length for each module in whole or half weeks, assuming about 10 hours of study a week.
10. Keep each description concise (2-3 lines).
11. Set "videoQuery" to 2-5 words naming the module's core skill, for example "react hooks" or "sql joins".
12. Do NOT generate YouTube links.
13. Do NOT generate documentation links.
14. Another AI agent will attach learning resources later.
15. Return ONLY valid JSON.
16. Do NOT use markdown.
17. Do NOT explain anything.
18. Do NOT include any text before or after the JSON.

Return this exact JSON format:

{
  "title": "",
  "modules": [
    {
      "title": "",
      "weeks": 0,
      "difficulty": "",
      "description": "",
      "videoQuery": ""
    }
  ]
}

Difficulty must be EXACTLY one of:

Easy
Medium
Hard

Never return lowercase values.
`;

export default roadmapPrompt;
```

- [ ] **Step 5: Replace `agents/roadmap.agent.js`**

```js
import llm from "../configs/llm.js";
import roadmapPrompt from "../configs/roadmap.prompt.js";
import { buildRoadmapMessage } from "../configs/roadmap-input.js";
import { normaliseRoadmap } from "../configs/roadmap-normalise.js";

/** Fewer modules than this is not a roadmap worth charging for. */
const MIN_MODULES = 3;

const roadmapAgent = async (state) => {
  const roadmap = await llm.invokeJson(
    [
      { role: "system", content: roadmapPrompt },
      { role: "user", content: buildRoadmapMessage(state) },
    ],
    {
      label: "roadmap generation",
      // The resource lookups and link checks that follow need the rest of the
      // gateway's 120s.
      deadlineMs: 70_000,
      parse: (parsed) => {
        const normalised = normaliseRoadmap(parsed, state);

        if (normalised.modules.length < MIN_MODULES) {
          throw new Error(`only ${normalised.modules.length} usable modules in the reply`);
        }

        return normalised;
      },
    }
  );

  return { ...state, roadmap };
};

export default roadmapAgent;
```

- [ ] **Step 6: Run both test files to verify they pass**

Run: `cd backend && node --test services/roadmap/configs/roadmap-input.test.js services/roadmap/configs/roadmap-normalise.test.js`
Expected: `# pass 14` and `# fail 0`

---

### Task 3: SSRF guards for fetching model-written links

**Files:**
- Create: `backend/services/roadmap/configs/link-safety.test.js`
- Create: `backend/services/roadmap/configs/link-safety.js`

These guards were checked live on Node 22.20 before writing this plan:
- `net.BlockList` matches `::ffff:10.0.0.1` against IPv4 rules, and does not treat plain `8.8.8.8` as inside `::/96`.
- `https.request` calls a custom `lookup` with `{ all: true }`.
- A guarded HEAD returned MDN 200, the GitHub Actions page 404, and `material.io/design` 301 → `https://m3.material.io/`.
- `localtest.me`, which resolves to 127.0.0.1, was refused.

- [ ] **Step 1: Write the failing tests**

```js
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  createSafeLookup,
  isHomepageBounce,
  isPublicAddress,
  unsafeReason,
  verdictForStatus,
} from "./link-safety.js";

test("public addresses pass and every private, loopback or reserved range is refused", () => {
  for (const address of ["8.8.8.8", "151.101.1.69", "2606:4700:4700::1111", "::ffff:8.8.8.8"]) {
    assert.equal(isPublicAddress(address), true, address);
  }

  for (const address of [
    "10.1.2.3",
    "172.16.5.4",
    "192.168.1.1",
    "127.0.0.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "::1",
    "::",
    "fd12::1",
    "fe80::1",
    "::ffff:10.0.0.1",
    "::ffff:169.254.169.254",
    "64:ff9b::a00:1",
    "not-an-ip",
  ]) {
    assert.equal(isPublicAddress(address), false, address);
  }
});

test("only plain https links to public host names may be fetched", () => {
  assert.equal(unsafeReason("https://developer.mozilla.org/en-US/docs/Web/JavaScript"), null);
  assert.equal(unsafeReason("https://example.com:443/docs"), null);

  const refused = {
    "http://example.com/docs": "not https",
    "javascript:alert(1)": "not https",
    "https://example.com:8443/docs": "non-standard port",
    "https://user:secret@example.com/": "embedded credentials",
    "https://127.0.0.1/admin": "raw IP address",
    "https://[::1]/": "raw IP address",
    "https://2130706433/": "raw IP address",
    "https://localhost/": "not a public host name",
    "https://intranet/": "not a public host name",
    "https://printer.local/": "not a public host name",
    "": "not a usable URL",
    [`https://example.com/${"a".repeat(600)}`]: "not a usable URL",
  };

  for (const [url, reason] of Object.entries(refused)) {
    assert.equal(unsafeReason(url), reason, url);
  }
});

const resolverReturning = (addresses) => (hostname, options, callback) => callback(null, addresses);

const lookup = (resolver, hostname, options) =>
  new Promise((resolve) => {
    createSafeLookup(resolver)(hostname, options, (error, address, family) => resolve({ error, address, family }));
  });

test("the safe lookup hands public addresses to the connection", async () => {
  const resolver = resolverReturning([
    { address: "93.184.216.34", family: 4 },
    { address: "2606:2800:220:1::248", family: 6 },
  ]);

  const single = await lookup(resolver, "example.com", {});
  assert.equal(single.error, null);
  assert.equal(single.address, "93.184.216.34");
  assert.equal(single.family, 4);

  const all = await lookup(resolver, "example.com", { all: true });
  assert.equal(all.error, null);
  assert.equal(all.address.length, 2);
});

test("the safe lookup refuses a host that resolves to any internal address", async () => {
  const rebinding = resolverReturning([
    { address: "93.184.216.34", family: 4 },
    { address: "10.0.0.5", family: 4 },
  ]);

  assert.equal((await lookup(rebinding, "evil.example", {})).error.code, "EUNSAFEADDRESS");

  const missing = (hostname, options, callback) =>
    callback(Object.assign(new Error("getaddrinfo ENOTFOUND"), { code: "ENOTFOUND" }));

  assert.equal((await lookup(missing, "nope.example", {})).error.code, "ENOTFOUND");
});

test("status codes map to verdicts, and a deep link bounced to the homepage counts as missing", () => {
  assert.equal(verdictForStatus(200), "ok");
  assert.equal(verdictForStatus(204), "ok");
  assert.equal(verdictForStatus(404), "broken");
  assert.equal(verdictForStatus(410), "broken");
  assert.equal(verdictForStatus(403), "inconclusive");
  assert.equal(verdictForStatus(429), "inconclusive");
  assert.equal(verdictForStatus(503), "inconclusive");

  assert.equal(isHomepageBounce("https://material.io/design", "https://m3.material.io/"), true);
  assert.equal(isHomepageBounce("https://reactjs.org/docs/getting-started.html", "https://react.dev/learn"), false);
  assert.equal(isHomepageBounce("https://expressjs.com/", "https://expressjs.com/"), false);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd backend && node --test services/roadmap/configs/link-safety.test.js`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `link-safety.js`

- [ ] **Step 3: Create `link-safety.js`**

```js
/**
 * Guards for fetching links a model wrote.
 *
 * Documentation links are checked before a roadmap is saved, which means
 * requesting URLs that came out of a prompt built from user input (the role and
 * the resume). A model can be talked into writing any URL, so a check must never
 * reach an internal address: https on the default port only, no raw IPs or
 * credentials, and every address a host resolves to must be public. Pure apart
 * from the injectable DNS resolver, so it is unit tested offline.
 */

import dns from "node:dns";
import net from "node:net";

const MAX_URL_LENGTH = 500;

// IPv4-mapped IPv6 addresses (::ffff:10.0.0.1) are matched against these too.
const PRIVATE_IPV4 = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];

const PRIVATE_IPV6 = [
  ["::", 96],
  ["64:ff9b::", 96],
  ["100::", 64],
  ["2001:db8::", 32],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
];

const blocked = new net.BlockList();

for (const [network, prefix] of PRIVATE_IPV4) blocked.addSubnet(network, prefix, "ipv4");
for (const [network, prefix] of PRIVATE_IPV6) blocked.addSubnet(network, prefix, "ipv6");

/** True for an address anyone on the internet could reach as well. */
export const isPublicAddress = (address) => {
  const family = net.isIP(String(address ?? ""));

  if (!family) return false;

  return !blocked.check(address, family === 6 ? "ipv6" : "ipv4");
};

/** Why a URL may not be fetched, or null when it may. */
export const unsafeReason = (value) => {
  if (typeof value !== "string" || !value || value.length > MAX_URL_LENGTH) return "not a usable URL";

  let url;

  try {
    url = new URL(value);
  } catch {
    return "not a usable URL";
  }

  if (url.protocol !== "https:") return "not https";
  if (url.port && url.port !== "443") return "non-standard port";
  if (url.username || url.password) return "embedded credentials";

  const host = url.hostname.replace(/^\[|\]$/g, "");

  if (net.isIP(host)) return "raw IP address";

  if (!host.includes(".") || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    return "not a public host name";
  }

  return null;
};

/**
 * A dns.lookup replacement for https.request that refuses non-public
 * addresses. The connection uses exactly the addresses checked here, so a DNS
 * answer that changes between the check and the connect cannot slip past.
 */
export const createSafeLookup =
  (resolve = dns.lookup) =>
  (hostname, options, callback) => {
    const done = typeof options === "function" ? options : callback;
    const settings = typeof options === "function" ? {} : (options ?? {});

    resolve(hostname, { all: true, verbatim: true }, (error, addresses) => {
      if (error) return done(error);

      const list = Array.isArray(addresses) ? addresses : [];

      if (!list.length || list.some((entry) => !isPublicAddress(entry.address))) {
        const refused = new Error(`Refusing to connect to a non-public address for ${hostname}`);
        refused.code = "EUNSAFEADDRESS";
        return done(refused);
      }

      if (settings.all) return done(null, list);

      const preferred = list.find((entry) => !settings.family || entry.family === settings.family) ?? list[0];

      return done(null, preferred.address, preferred.family);
    });
  };

/** What a final HTTP status says about a link. */
export const verdictForStatus = (status) => {
  if (status >= 200 && status < 300) return "ok";
  if (status === 404 || status === 410) return "broken";

  // 401/403/429 are usually bot protection and 5xx may be transient: the page
  // may well exist, so these links are kept, just not confirmed.
  return "inconclusive";
};

/** A deep link that redirects to the site's front page is a missing page in disguise. */
export const isHomepageBounce = (originalUrl, finalUrl) => {
  const from = new URL(originalUrl);
  const to = new URL(finalUrl);

  return from.pathname.split("/").some(Boolean) && (to.pathname === "/" || to.pathname === "");
};
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd backend && node --test services/roadmap/configs/link-safety.test.js`
Expected: `# pass 5` and `# fail 0`

---

### Task 4: Check links over HTTPS and verify batches with a verdict cache

**Files:**
- Create: `backend/services/roadmap/configs/link-check.test.js`
- Create: `backend/services/roadmap/configs/link-check.js`

`link-check.js` must not import `shared/redis`. Importing it opens a Redis connection that keeps `node --test` from exiting, so the cache is passed in by the caller.

- [ ] **Step 1: Write the failing tests**

```js
import { test } from "node:test";
import assert from "node:assert/strict";

import { checkLink, isUsable, verifyLinks } from "./link-check.js";

/** A fake transport: answers from a table keyed by "METHOD url" or url, and records every call. */
const fakeTransport = (table) => {
  const calls = [];

  const request = async (url, { method }) => {
    calls.push(`${method} ${url}`);
    const answer = table[`${method} ${url}`] ?? table[url];

    if (answer instanceof Error) throw answer;
    if (!answer) throw new Error(`unexpected request: ${method} ${url}`);

    return answer;
  };

  return { request, calls };
};

test("a page that answers 200 is ok", async () => {
  const { request } = fakeTransport({ "https://docs.example.com/guide": { status: 200 } });

  assert.equal((await checkLink("https://docs.example.com/guide", { request })).verdict, "ok");
});

test("404 and 410 are broken, and bot protection or a server error is inconclusive", async () => {
  const { request } = fakeTransport({
    "https://docs.example.com/gone": { status: 404 },
    "https://docs.example.com/removed": { status: 410 },
    "https://docs.example.com/blocked": { status: 429 },
    "https://docs.example.com/down": { status: 503 },
  });

  assert.equal((await checkLink("https://docs.example.com/gone", { request })).verdict, "broken");
  assert.equal((await checkLink("https://docs.example.com/removed", { request })).verdict, "broken");
  assert.equal((await checkLink("https://docs.example.com/blocked", { request })).verdict, "inconclusive");
  assert.equal((await checkLink("https://docs.example.com/down", { request })).verdict, "inconclusive");
});

test("a server that refuses HEAD is asked again with GET", async () => {
  const { request, calls } = fakeTransport({
    "HEAD https://docs.example.com/guide": { status: 405 },
    "GET https://docs.example.com/guide": { status: 200 },
  });

  assert.equal((await checkLink("https://docs.example.com/guide", { request })).verdict, "ok");
  assert.deepEqual(calls, ["HEAD https://docs.example.com/guide", "GET https://docs.example.com/guide"]);
});

test("redirects are followed, and a deep link that lands on the homepage is broken", async () => {
  const moved = fakeTransport({
    "https://reactjs.org/docs/getting-started.html": { status: 301, location: "https://react.dev/learn" },
    "https://react.dev/learn": { status: 200 },
  });

  const followed = await checkLink("https://reactjs.org/docs/getting-started.html", { request: moved.request });
  assert.equal(followed.verdict, "ok");
  assert.equal(followed.url, "https://react.dev/learn");

  const bounced = fakeTransport({
    "https://material.io/design": { status: 301, location: "https://m3.material.io/" },
  });

  assert.equal((await checkLink("https://material.io/design", { request: bounced.request })).verdict, "broken");
  assert.equal(bounced.calls.length, 1);
});

test("a redirect towards an internal address is refused without requesting it", async () => {
  const { request, calls } = fakeTransport({
    "https://docs.example.com/guide": { status: 302, location: "https://127.0.0.1/admin" },
  });

  assert.equal((await checkLink("https://docs.example.com/guide", { request })).verdict, "unsafe");
  assert.deepEqual(calls, ["HEAD https://docs.example.com/guide"]);
});

test("an unsafe link is never requested at all", async () => {
  const { request, calls } = fakeTransport({});

  assert.equal((await checkLink("http://docs.example.com/guide", { request })).verdict, "unsafe");
  assert.equal(calls.length, 0);
});

test("more than three redirects is inconclusive", async () => {
  const table = {};

  for (let hop = 0; hop < 10; hop += 1) {
    table[`https://docs.example.com/${hop}`] = { status: 302, location: `/${hop + 1}` };
  }

  const { request, calls } = fakeTransport(table);

  assert.equal((await checkLink("https://docs.example.com/0", { request })).verdict, "inconclusive");
  assert.equal(calls.length, 4);
});

test("an unknown host is broken, but a timeout keeps the link", async () => {
  const { request } = fakeTransport({
    "https://no-such-site.example/guide": Object.assign(new Error("getaddrinfo ENOTFOUND"), { code: "ENOTFOUND" }),
    "https://slow.example.com/guide": Object.assign(new Error("The operation was aborted"), { name: "TimeoutError" }),
  });

  assert.equal((await checkLink("https://no-such-site.example/guide", { request })).verdict, "broken");
  assert.equal((await checkLink("https://slow.example.com/guide", { request })).verdict, "inconclusive");
});

test("isUsable keeps ok and inconclusive links and drops the rest", () => {
  assert.equal(isUsable("ok"), true);
  assert.equal(isUsable("inconclusive"), true);
  assert.equal(isUsable("broken"), false);
  assert.equal(isUsable("unsafe"), false);
  assert.equal(isUsable(undefined), false);
});

test("verifyLinks checks each distinct link once and caches only definite answers", async () => {
  const verdicts = {
    "https://a.example/x": "ok",
    "https://b.example/x": "broken",
    "https://c.example/x": "inconclusive",
  };

  const checked = [];
  const check = async (url) => {
    checked.push(url);
    return { verdict: verdicts[url] };
  };

  const store = new Map();
  const cache = {
    get: async (key) => store.get(key) ?? null,
    set: async (key, value) => {
      store.set(key, value);
    },
  };

  const urls = ["https://a.example/x", "https://a.example/x", "https://b.example/x", "https://c.example/x", ""];

  assert.deepEqual(Object.fromEntries(await verifyLinks(urls, { check, cache })), verdicts);
  assert.equal(checked.length, 3);
  assert.equal(store.size, 2);

  assert.deepEqual(Object.fromEntries(await verifyLinks(urls, { check, cache })), verdicts);
  assert.deepEqual(checked.slice(3), ["https://c.example/x"]);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd backend && node --test services/roadmap/configs/link-check.test.js`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `link-check.js`

- [ ] **Step 3: Create `link-check.js`**

```js
/**
 * Check documentation links before they are saved.
 *
 * The docs lookup asks a model to recall URLs from memory; in a live audit 3 of
 * 22 returned 404 and 2 more redirected to a homepage. Each link is requested
 * (HEAD, then GET if the server refuses HEAD) through the guards in
 * link-safety.js, following at most three redirects, and dropped only when it
 * is definitely broken or unsafe. A link that fails for reasons that say
 * nothing about the page (bot protection, a timeout, a server error) is kept.
 *
 * No Redis import here: callers pass the cache in, which keeps this testable.
 */

import { createHash } from "node:crypto";
import https from "node:https";

import { createSafeLookup, isHomepageBounce, unsafeReason, verdictForStatus } from "./link-safety.js";

const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 5_000;
const USER_AGENT = "Mozilla/5.0 (compatible; FresherAI link check)";

const DAY_SECONDS = 24 * 60 * 60;
const CACHE_TTL_SECONDS = { ok: 7 * DAY_SECONDS, unsafe: 7 * DAY_SECONDS, broken: DAY_SECONDS };

const safeLookup = createSafeLookup();

/** One HTTPS request that reads the status line and headers, never the body. */
export const requestHeaders = (url, { method, signal }) =>
  new Promise((resolve, reject) => {
    const request = https.request(
      url,
      {
        method,
        lookup: safeLookup,
        signal,
        headers: { "user-agent": USER_AGENT, accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8" },
      },
      (response) => {
        response.on("error", () => {});
        resolve({ status: response.statusCode ?? 0, location: response.headers.location });
        response.destroy();
      }
    );

    request.on("error", reject);
    request.end();
  });

/** A host that does not exist can never work; other network failures may be transient. */
const verdictForError = (error) => {
  if (error?.code === "EUNSAFEADDRESS") return "unsafe";
  if (error?.code === "ENOTFOUND") return "broken";
  return "inconclusive";
};

/**
 * Follow a link to its final response.
 * Resolves { verdict: "ok" | "broken" | "unsafe" | "inconclusive", url, status?, reason? }.
 */
export const checkLink = async (url, { request = requestHeaders, timeoutMs = TIMEOUT_MS } = {}) => {
  const signal = AbortSignal.timeout(timeoutMs);
  let current = url;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const reason = unsafeReason(current);

    if (reason) return { verdict: "unsafe", url: current, reason };

    let response;

    try {
      response = await request(current, { method: "HEAD", signal });

      // Some servers refuse HEAD but answer GET normally.
      if ([403, 405, 501].includes(response.status)) {
        response = await request(current, { method: "GET", signal });
      }
    } catch (error) {
      return { verdict: verdictForError(error), url: current, reason: error?.code ?? error?.name };
    }

    const { status, location } = response;

    if (status >= 300 && status < 400 && location) {
      let next;

      try {
        next = new URL(location, current).toString();
      } catch {
        return { verdict: "broken", url: current, reason: "invalid redirect" };
      }

      if (isHomepageBounce(url, next)) {
        return { verdict: "broken", url: next, reason: "redirects to the homepage" };
      }

      current = next;
      continue;
    }

    return { verdict: verdictForStatus(status), url: current, status };
  }

  return { verdict: "inconclusive", url: current, reason: "too many redirects" };
};

/** Whether a verdict means the link should still be shown. */
export const isUsable = (verdict) => verdict === "ok" || verdict === "inconclusive";

const cacheKey = (url) => `linkcheck:v1:${createHash("sha256").update(url).digest("hex").slice(0, 40)}`;

const verdictFor = async (url, { check, cache }) => {
  const key = cacheKey(url);
  const cached = await cache?.get(key);

  if (cached?.verdict) return cached.verdict;

  let verdict;

  try {
    ({ verdict } = await check(url));
  } catch {
    verdict = "inconclusive";
  }

  // Inconclusive results are not remembered, so the next roadmap tries again.
  if (CACHE_TTL_SECONDS[verdict]) await cache?.set(key, { verdict }, CACHE_TTL_SECONDS[verdict]);

  return verdict;
};

/**
 * Check several links, each distinct URL once, a few at a time.
 * `cache` is { get(key), set(key, value, ttlSeconds) }. Resolves Map<url, verdict>.
 */
export const verifyLinks = async (urls, { check = checkLink, cache, concurrency = 8 } = {}) => {
  const unique = [...new Set(urls.filter(Boolean))];
  const verdicts = new Map();
  let next = 0;

  const worker = async () => {
    while (next < unique.length) {
      const url = unique[next];
      next += 1;
      verdicts.set(url, await verdictFor(url, { check, cache }));
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, unique.length) }, worker));

  return verdicts;
};
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd backend && node --test services/roadmap/configs/link-check.test.js services/roadmap/configs/link-safety.test.js`
Expected: `# pass 15` and `# fail 0`

---

### Task 5: Recognise YouTube quota errors

**Files:**
- Create: `backend/services/roadmap/configs/youtube-quota.test.js`
- Create: `backend/services/roadmap/configs/youtube-quota.js`

The error shape below was captured live on 2026-09-13 from the project's exhausted key: HTTP 429, `status: RESOURCE_EXHAUSTED`, `errors[0].reason: rateLimitExceeded`, and a message naming `'Search Queries per day'`. It was not the documented 403 `quotaExceeded`, so both forms must be recognised.

- [ ] **Step 1: Write the failing tests**

```js
import { test } from "node:test";
import assert from "node:assert/strict";

import { quotaBlockSeconds, secondsUntilPacificMidnight } from "./youtube-quota.js";

const apiError = (status, error) => ({ response: { status, data: { error } } });

test("the pause lasts until midnight Pacific time, when Google resets daily quotas", () => {
  // 07:00 UTC is midnight PDT in September.
  assert.equal(secondsUntilPacificMidnight(new Date("2026-09-13T07:00:00Z")), 86_400);
  // 06:59 UTC the next day is 23:59 PDT.
  assert.equal(secondsUntilPacificMidnight(new Date("2026-09-14T06:59:00Z")), 60);
  // 08:00 UTC is midnight PST in January.
  assert.equal(secondsUntilPacificMidnight(new Date("2026-01-15T08:00:00Z")), 86_400);
});

test("the daily search quota error seen live pauses searching until the reset", () => {
  const live = apiError(429, {
    code: 429,
    status: "RESOURCE_EXHAUSTED",
    message:
      "Quota exceeded for quota metric 'Search Queries' and limit 'Search Queries per day' of service " +
      "'youtube.googleapis.com' for consumer 'project_number:123'.",
    errors: [{ reason: "rateLimitExceeded", domain: "global" }],
  });

  // 23:00 PDT: one hour left.
  assert.equal(quotaBlockSeconds(live, new Date("2026-09-14T06:00:00Z")), 3_600);
  // 23:59 PDT: never less than five minutes.
  assert.equal(quotaBlockSeconds(live, new Date("2026-09-14T06:59:00Z")), 300);
});

test("the documented quotaExceeded form is also a daily pause", () => {
  const documented = apiError(403, {
    code: 403,
    message: "The request cannot be completed because you have exceeded your quota.",
    errors: [{ reason: "quotaExceeded", domain: "youtube.quota" }],
  });

  assert.equal(quotaBlockSeconds(documented, new Date("2026-09-14T06:00:00Z")), 3_600);
});

test("a short rate limit pauses for a minute and a bad key for ten", () => {
  const perMinute = apiError(429, {
    message: "Quota exceeded for quota metric 'Queries' and limit 'Queries per minute'.",
    errors: [{ reason: "rateLimitExceeded" }],
  });

  const badKey = apiError(400, {
    message: "API key not valid. Please pass a valid API key.",
    errors: [{ reason: "keyInvalid" }],
  });

  assert.equal(quotaBlockSeconds(perMinute), 60);
  assert.equal(quotaBlockSeconds(badKey), 600);
});

test("errors unrelated to quota or the key do not pause searching", () => {
  assert.equal(quotaBlockSeconds(apiError(500, { message: "Backend Error" })), 0);
  assert.equal(quotaBlockSeconds(new Error("socket hang up")), 0);
  assert.equal(quotaBlockSeconds(undefined), 0);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd backend && node --test services/roadmap/configs/youtube-quota.test.js`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `youtube-quota.js`

- [ ] **Step 3: Create `youtube-quota.js`**

```js
/**
 * Recognise YouTube API errors that make every further search fail, and say
 * how long to stop searching.
 *
 * Once the daily search quota is gone every search fails until Google resets
 * it at midnight Pacific time, and the old lookup still fired one doomed
 * request per module for every roadmap. Pure, so it can be unit tested.
 */

const DAY_SECONDS = 24 * 60 * 60;
const MIN_DAILY_PAUSE_SECONDS = 5 * 60;
const RATE_LIMIT_PAUSE_SECONDS = 60;
const CONFIG_PAUSE_SECONDS = 10 * 60;

/** Seconds until the next midnight in America/Los_Angeles. */
export const secondsUntilPacificMidnight = (now = new Date()) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles",
      hourCycle: "h23",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(now)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)])
  );

  return DAY_SECONDS - (parts.hour * 3600 + parts.minute * 60 + parts.second);
};

/**
 * How long to stop calling the search API after this error, in seconds, or 0
 * when the next search may be tried straight away.
 *
 * Seen live on 2026-09-13: HTTP 429, status RESOURCE_EXHAUSTED, reason
 * rateLimitExceeded, message "... limit 'Search Queries per day' ...". The
 * documented form is HTTP 403 with reason quotaExceeded or dailyLimitExceeded.
 */
export const quotaBlockSeconds = (error, now = new Date()) => {
  const status = error?.response?.status;
  const body = error?.response?.data?.error ?? {};
  const reasons = (Array.isArray(body.errors) ? body.errors : []).map((item) => String(item?.reason ?? ""));
  const message = String(body.message ?? "");

  const daily =
    reasons.some((reason) => /^(quotaExceeded|dailyLimitExceeded)$/i.test(reason)) || /per day/i.test(message);

  if ((status === 403 || status === 429) && daily) {
    return Math.max(MIN_DAILY_PAUSE_SECONDS, secondsUntilPacificMidnight(now));
  }

  if (status === 429 || reasons.some((reason) => /rateLimitExceeded/i.test(reason))) {
    return RATE_LIMIT_PAUSE_SECONDS;
  }

  if (reasons.some((reason) => /^(keyInvalid|keyExpired|accessNotConfigured|ipRefererBlocked|forbidden)$/i.test(reason))) {
    return CONFIG_PAUSE_SECONDS;
  }

  return 0;
};
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd backend && node --test services/roadmap/configs/youtube-quota.test.js`
Expected: `# pass 5` and `# fail 0`

---

### Task 6: Pause YouTube searches on quota errors and namespace the cache

**Files:**
- Modify: `backend/services/roadmap/configs/video-pick.test.js` (append one test)
- Modify: `backend/services/roadmap/configs/video-pick.js:30-45`
- Rewrite: `backend/services/roadmap/configs/youtube.js`

- [ ] **Step 1: Append the failing test to `video-pick.test.js`**

```js
test("a namespace keeps a stub API's results apart from real ones", () => {
  assert.equal(topicCacheKey("React Hooks", "ab12cd34:"), "yt:v2:ab12cd34:react hooks");
  assert.notEqual(topicCacheKey("React Hooks", "ab12cd34:"), topicCacheKey("React Hooks"));
});
```

- [ ] **Step 2: Run the tests to verify the new one fails**

Run: `cd backend && node --test services/roadmap/configs/video-pick.test.js`
Expected: 1 failure. The new test gets `'yt:v2:react hooks'`, but expected `'yt:v2:ab12cd34:react hooks'`.

- [ ] **Step 3: Replace `topicCacheKey` in `video-pick.js`** (the doc comment and function at the end of the file)

```js
/**
 * Normalised so "Docker & Kubernetes" and "docker kubernetes" share one cache
 * entry, while the symbols that name different languages survive as words:
 * stripping them filed C++, C# and C tutorials under the same key. The
 * namespace keeps results from a stub API apart from real ones.
 */
export const topicCacheKey = (topic, namespace = "") => {
  const words = String(topic ?? "")
    .toLowerCase()
    .replace(/\+/g, " plus ")
    .replace(/#/g, " sharp ")
    .replace(/\./g, " dot ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

  return `yt:v2:${namespace}${words}`;
};
```

- [ ] **Step 4: Replace `youtube.js`**

```js
import { createHash } from "node:crypto";
import axios from "axios";
import { env } from "../../../shared/env.js";
import { cacheGet, cacheSet } from "../../../shared/redis/redis.js";
import { pickVideo, topicCacheKey } from "./video-pick.js";
import { quotaBlockSeconds } from "./youtube-quota.js";

const DEFAULT_BASE_URL = "https://www.googleapis.com";

const HIT_TTL_SECONDS = 7 * 24 * 60 * 60;
const MISS_TTL_SECONDS = 24 * 60 * 60;

/**
 * YOUTUBE_API_BASE_URL exists for the e2e suite, which points the service at a
 * stub instead of spending the real search quota. Cache and pause keys are
 * namespaced by it, so stub results never mix with real ones.
 */
const apiBase = () => env("YOUTUBE_API_BASE_URL", DEFAULT_BASE_URL).replace(/\/+$/, "");

const namespaceFor = (base) =>
  base === DEFAULT_BASE_URL ? "" : `${createHash("sha256").update(base).digest("hex").slice(0, 8)}:`;

const pauseKey = (namespace) => `yt:paused:${namespace}`;

/** Also held in memory, so a pause holds while Redis is unreachable. */
let pausedUntil = 0;

const isPaused = async (namespace) => Date.now() < pausedUntil || Boolean(await cacheGet(pauseKey(namespace)));

/**
 * Find a tutorial video for a roadmap module.
 *
 * Each search costs 100 units of the default 10,000-unit daily YouTube quota,
 * so it is one search per topic, cached for a week (a topic with no video for
 * a day), with the Virtual Code channel preferred within those results. After
 * an error every further search would repeat (the daily quota, a bad key),
 * searching pauses instead of failing once per module for every roadmap.
 *
 * Returns null rather than throwing: the roadmap is still useful without a
 * video. Failed lookups are not cached, so they are retried next time.
 */
const searchVideo = async (topic) => {
  const apiKey = env("YOUTUBE_API_KEY");

  if (!apiKey || !topic) return null;

  const base = apiBase();
  const namespace = namespaceFor(base);
  const key = topicCacheKey(topic, namespace);
  const cached = await cacheGet(key);

  if (cached) return cached.video ?? null;

  if (await isPaused(namespace)) return null;

  try {
    const { data } = await axios.get(`${base}/youtube/v3/search`, {
      params: {
        key: apiKey,
        part: "snippet",
        q: `${topic} tutorial`,
        maxResults: 5,
        type: "video",
      },
      timeout: 8000,
    });

    const video = pickVideo(data?.items);

    await cacheSet(key, { video }, video ? HIT_TTL_SECONDS : MISS_TTL_SECONDS);

    return video;
  } catch (error) {
    const reason = error.response?.data?.error?.message ?? error.message;
    const pauseSeconds = quotaBlockSeconds(error);

    if (!pauseSeconds) {
      console.warn(`[roadmap] youtube lookup failed for "${topic}": ${reason}`);
      return null;
    }

    // Every search in flight fails the same way, so pause and log only once.
    if (Date.now() >= pausedUntil) {
      pausedUntil = Date.now() + pauseSeconds * 1000;
      console.warn(`[roadmap] pausing YouTube searches for ${Math.ceil(pauseSeconds / 60)} min: ${reason}`);
      await cacheSet(pauseKey(namespace), { reason }, pauseSeconds);
    }

    return null;
  }
};

export default searchVideo;
```

- [ ] **Step 5: Run the tests and a syntax check**

Run: `cd backend && node --test services/roadmap/configs/video-pick.test.js services/roadmap/configs/youtube-quota.test.js && node --check services/roadmap/configs/youtube.js`
Expected: `# pass 11` and `# fail 0`, and no output from `node --check`. `youtube.js` imports Redis, so the e2e stub in Task 10 exercises its behaviour.

---

### Task 7: Search by the module's skill phrase and verify documentation links

**Files:**
- Rewrite: `backend/services/roadmap/agents/resource.agent.js`

- [ ] **Step 1: Replace `resource.agent.js`**

```js
import llm from "../configs/llm.js";
import searchVideo from "../configs/youtube.js";
import { isUsable, verifyLinks } from "../configs/link-check.js";
import { envBool } from "../../../shared/env.js";
import { cacheGet, cacheSet } from "../../../shared/redis/redis.js";

const DOCS_PROMPT = `
You are an expert software engineer.

For every module below return the best page to learn it from.

Rules:

1. Prefer official documentation.
2. If official documentation does not exist, return the best learning article.
3. Link to the specific page that teaches the module's topic, not a site's homepage or documentation index.
4. Only return a URL you are confident exists. If you are not sure, return an empty string.
5. Return ONLY valid JSON.
6. Do not explain anything.
7. Keep the same title.
8. Every article must be a full https:// URL.

Return format:

[
  {
    "title":"",
    "article":""
  }
]
`;

/** Titles are matched loosely: the model often changes punctuation or case. */
const titleKey = (title) => String(title).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const linkCache = { get: cacheGet, set: cacheSet };

/**
 * Attach a video and an article to every module.
 *
 * Both lookups are best-effort: a roadmap without links is still useful, so a
 * YouTube quota error or an unusable docs reply must not fail the request. They
 * are independent, so they run side by side to stay inside the gateway's 120s
 * LLM timeout after the roadmap itself has been generated. Documentation links
 * are checked before they are attached.
 */
const resourceAgent = async (state) => {
  const roadmap = state.roadmap;

  if (!roadmap?.modules?.length) return state;

  const [docsMap, videos] = await Promise.all([
    fetchDocs(roadmap.modules).then(dropBrokenLinks),
    Promise.all(roadmap.modules.map((module) => findVideo(module.videoQuery || module.title))),
  ]);

  const modules = roadmap.modules.map((module, index) => ({
    ...module,
    youtube: videos[index]?.url ?? "",
    article: docsMap.get(titleKey(module.title)) ?? "",
  }));

  // Return a new object rather than mutating state.roadmap in place, so the
  // graph state stays immutable between nodes.
  return { ...state, roadmap: { ...roadmap, modules } };
};

const findVideo = async (topic) => {
  try {
    return await searchVideo(topic);
  } catch (error) {
    console.warn(`[roadmap] video lookup failed for "${topic}": ${error.message}`);
    return null;
  }
};

const fetchDocs = async (modules) => {
  const docsMap = new Map();

  try {
    const docs = await llm.invokeJson(
      [
        { role: "system", content: DOCS_PROMPT },
        { role: "user", content: `Modules:\n${modules.map((module) => module.title).join("\n")}` },
      ],
      {
        label: "documentation lookup",
        deadlineMs: 25_000,
        parse: (parsed) => {
          const items = Array.isArray(parsed) ? parsed : parsed?.modules ?? parsed?.resources;

          if (!Array.isArray(items)) throw new Error("expected an array of documentation links");

          return items;
        },
      }
    );

    for (const item of docs) {
      // Only real web links: these render as <a href>, so never trust a scheme
      // like javascript: that a model could be talked into producing.
      if (typeof item?.title === "string" && /^https?:\/\//i.test(item?.article ?? "")) {
        docsMap.set(titleKey(item.title), item.article);
      }
    }
  } catch (error) {
    console.warn(`[roadmap] documentation lookup failed: ${error.message}`);
  }

  return docsMap;
};

/**
 * Drop documentation links that are definitely broken or unsafe to request.
 * ROADMAP_VERIFY_LINKS=false skips the check, for example when working offline.
 */
const dropBrokenLinks = async (docsMap) => {
  if (!docsMap.size || !envBool("ROADMAP_VERIFY_LINKS", true)) return docsMap;

  try {
    const verdicts = await verifyLinks([...docsMap.values()], { cache: linkCache });
    const kept = new Map([...docsMap].filter(([, url]) => isUsable(verdicts.get(url))));

    if (kept.size < docsMap.size) {
      console.warn(
        `[roadmap] dropped ${docsMap.size - kept.size} of ${docsMap.size} documentation links that failed the link check`
      );
    }

    return kept;
  } catch (error) {
    console.warn(`[roadmap] link check failed, keeping the links unverified: ${error.message}`);
    return docsMap;
  }
};

export default resourceAgent;
```

- [ ] **Step 2: Syntax-check the agent**

Run: `cd backend && node --check services/roadmap/agents/resource.agent.js`
Expected: no output (exit 0). Task 13 checks its behaviour end to end with a live run and the e2e suite.

---

### Task 8: Store the request and derived lengths; return summaries from the list

**Files:**
- Create: `backend/services/roadmap/configs/roadmap-document.test.js`
- Rewrite: `backend/services/roadmap/models/roadmap.model.js`
- Modify: `backend/services/roadmap/controllers/roadmap.controller.js`

The test lives in `configs/` so the existing `test:unit` glob picks it up. Leave `backend/package.json` alone: another session is editing its `test:unit` glob. `validateSync()` needs no database connection.

- [ ] **Step 1: Write the failing tests**

```js
import { test } from "node:test";
import assert from "node:assert/strict";

import Roadmap from "../models/roadmap.model.js";
import { normaliseRoadmap } from "./roadmap-normalise.js";

const USER_ID = "64b7f9c2f1a2b3c4d5e6f7a8";
const request = { role: "Full Stack Developer", targetPackage: "8 LPA", useResume: true };

test("a normalised roadmap saves with the request fields and the computed lengths", () => {
  const roadmap = normaliseRoadmap(
    {
      title: "Full Stack Roadmap",
      modules: [{ title: "Node.js", weeks: 2, difficulty: "Medium", videoQuery: "node js" }],
    },
    request
  );

  const document = new Roadmap({ ...roadmap, userId: USER_ID, ...request });

  assert.equal(document.validateSync(), undefined);
  assert.equal(document.role, "Full Stack Developer");
  assert.equal(document.useResume, true);
  assert.equal(document.totalWeeks, 2);
  assert.equal(document.modules[0].weeks, 2);
  // The search phrase is only for the video lookup and is never stored.
  assert.equal(document.modules[0].videoQuery, undefined);
});

test("a roadmap saved before these fields existed still validates", () => {
  const legacy = new Roadmap({
    userId: USER_ID,
    title: "Backend Developer Roadmap",
    targetPackage: "20 LPA",
    duration: "12 weeks",
    level: "Intermediate",
    modules: [{ title: "APIs", duration: "1 week", difficulty: "Medium", description: "REST APIs." }],
  });

  assert.equal(legacy.validateSync(), undefined);
  assert.equal(legacy.role, "");
  assert.equal(legacy.useResume, false);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd backend && node --test services/roadmap/configs/roadmap-document.test.js`
Expected: FAIL. Strict mode drops unknown paths, so `document.role` is `undefined` instead of `'Full Stack Developer'`.

- [ ] **Step 3: Replace `models/roadmap.model.js`**

```js
import mongoose from "mongoose";

const moduleSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true,
    },

    // Computed by the normaliser. Absent on roadmaps saved before that.
    weeks: {
        type: Number,
        min: 0.5,
        max: 12,
    },

    duration: {
        type: String,
        required: true,
    },

    difficulty: {
        type: String,
        enum: ["Easy", "Medium", "Hard"],
        required: true,
    },

    description: {
        type: String,
        required: true,
    },

    youtube: {
        type: String,
        default: "",
    },

    article: {
        type: String,
        default: "",
    },
},
    {
        _id: false,
    })

const roadmapSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true,
    },

    // The request as sent, never the model's echo of it.
    role: {
        type: String,
        default: "",
    },

    useResume: {
        type: Boolean,
        default: false,
    },

    title: {
        type: String,
        required: true,
    },

    targetPackage: {
        type: String,
        required: true,
    },

    duration: {
        type: String,
        required: true,
    },

    // The sum of the module weeks. Absent on roadmaps saved before that.
    totalWeeks: {
        type: Number,
    },

    level: {
        type: String,
        enum: ["Beginner", "Intermediate", "Advanced"],
        required: true,
    },

    modules: {
        type: [moduleSchema],
        default: [],
    },

}, { timestamps: true })


const Roadmap = mongoose.model("Roadmap",roadmapSchema)

export default Roadmap
```

- [ ] **Step 4: Save the request fields in `generateRoadmap`**

In `controllers/roadmap.controller.js`, replace:

```js
      return Roadmap.create({ userId, ...result.roadmap });
```

with:

```js
      // The validated request wins over anything with the same name in the
      // model's reply: history has to show what the user actually asked for.
      return Roadmap.create({ ...result.roadmap, userId, role, targetPackage, useResume });
```

- [ ] **Step 5: Return summaries from the list**

In the same file, replace:

```js
const CACHE_TTL_SECONDS = 60 * 60;
```

with:

```js
const CACHE_TTL_SECONDS = 60 * 60;

/** The history drawer shows a summary per roadmap, never the modules. */
const LIST_FIELDS = "title role targetPackage duration totalWeeks level useResume createdAt";
const LIST_LIMIT = 50;
```

and replace:

```js
  const roadmaps = await Roadmap.find({ userId }).sort({ createdAt: -1 }).lean();
```

with:

```js
  const roadmaps = await Roadmap.find({ userId })
    .select(LIST_FIELDS)
    .sort({ createdAt: -1 })
    .limit(LIST_LIMIT)
    .lean();
```

- [ ] **Step 6: Run the tests and a syntax check**

Run: `cd backend && node --test services/roadmap/configs/roadmap-document.test.js && node --check services/roadmap/controllers/roadmap.controller.js`
Expected: `# pass 2` and `# fail 0`, and no output from `node --check`.

---

### Task 9: Roadmap page — salary bands, Enter to generate, labels, delete; result card labels

**Files:**
- Rewrite: `frontend/src/pages/Roadmap.jsx`
- Rewrite: `frontend/src/components/roadmap/RoadmapResult.jsx`

The UI suite in Task 11 covers these behaviours. Lint and build verify this task.

- [ ] **Step 1: Replace `frontend/src/pages/Roadmap.jsx`**

The full component follows. It matches the current file except for these changes:
- Salary bands and their default.
- The input bar is a `<form>` with a visually hidden label.
- Every non-submit button has `type="button"`.
- The package toggle has an `aria-label`, and Escape or an outside click closes its list.
- The logo is a real `<button>`.
- History rows show role and personalisation, use valid button content (spans, not headings), and have delete with an inline confirmation.

```jsx
import { AnimatePresence, motion } from "motion/react"
import { FiCheck, FiChevronDown, FiClock, FiFileText, FiSend, FiTrash2, FiX, FiZap } from 'react-icons/fi'
import { Link, useNavigate } from 'react-router-dom'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { BsRocketTakeoff } from "react-icons/bs";
import api, { errorMessage, isInsufficientCoins } from '../utils/axios'
import { costLabel, usePricing } from '../hooks/usePricing'
import { useSelector } from 'react-redux'
import RoadmapResult from '../components/roadmap/RoadmapResult'

// Most freshers target the lower bands; the list used to start at 10 LPA and default to 20.
const PACKAGE_OPTIONS = ["4 LPA", "6 LPA", "8 LPA", "10 LPA", "15 LPA", "20 LPA", "30 LPA", "40 LPA"];
const DEFAULT_PACKAGE = "8 LPA";

function Roadmap({ setUser }) {
    const navigate = useNavigate()
    const pricing = usePricing()
    const roleInputId = useId()
    const packageMenuRef = useRef(null)
    const [historyOpen, setHistoryOpen] = useState(false);
    const [roadmap, setRoadmap] = useState(null);
    const [role, setRole] = useState("");
    const [targetPackage, setTargetPackage] = useState(DEFAULT_PACKAGE);
    const [packageOpen, setPackageOpen] = useState(false);
    const [useResume, setUseResume] = useState(false);
    const [loading, setLoading] = useState(false);
    const [historyLoading, setHistoryLoading] = useState(true);
    const [history, setHistory] = useState([]);
    const [error, setError] = useState("");
    const [needsCoins, setNeedsCoins] = useState(false);
    // The roadmap waiting for a delete confirmation, and the one being deleted.
    const [pendingDelete, setPendingDelete] = useState(null);
    const [deleting, setDeleting] = useState(null);

    const { resume } = useSelector((state) => state.resume)

    // Personalising needs an analysed resume. Without one the toggle used to
    // switch on anyway, and generating then failed with a confusing 400.
    const hasResume = Boolean(resume)
    const personalise = useResume && hasResume


    /** Load the history once on mount. Mirrors the pattern used on Dashboard. */
    useEffect(() => {
        let cancelled = false

        const load = async () => {
            try {
                const response = await api.get("/api/roadmap/all")
                if (!cancelled) setHistory(response.data?.data ?? [])
            } catch (historyError) {
                console.error(historyError)
                if (!cancelled) setHistory([])
            } finally {
                if (!cancelled) setHistoryLoading(false)
            }
        }

        load()

        return () => { cancelled = true }
    }, [])

    /** Escape, or a click anywhere outside it, closes the package list. */
    useEffect(() => {
        if (!packageOpen) return

        const onKeyDown = (event) => {
            if (event.key === "Escape") setPackageOpen(false)
        }

        const onPointerDown = (event) => {
            if (!packageMenuRef.current?.contains(event.target)) setPackageOpen(false)
        }

        document.addEventListener("keydown", onKeyDown)
        document.addEventListener("mousedown", onPointerDown)

        return () => {
            document.removeEventListener("keydown", onKeyDown)
            document.removeEventListener("mousedown", onPointerDown)
        }
    }, [packageOpen])

    /** Re-read the history after generating a new roadmap. */
    const refreshRoadmaps = useCallback(async () => {
        setHistoryLoading(true)

        try {
            const response = await api.get("/api/roadmap/all")
            setHistory(response.data?.data ?? [])
        } catch (historyError) {
            console.error(historyError)
        } finally {
            setHistoryLoading(false)
        }
    }, [])

    const getRoadmapById = async (id) => {
        try {
            const response = await api.get(`/api/roadmap/${id}`)
            setRoadmap(response.data?.data ?? null)
        } catch (loadError) {
            setError(errorMessage(loadError, "Could not open that roadmap."))
        }
    }


    const handleGenerate = async () => {
        if (!role.trim() || loading) return;

        setLoading(true);
        setError("");
        setNeedsCoins(false);

        // The roadmap service charges the coins itself, refunds them if
        // generation fails, and returns the new balance.
        try {
            const response = await api.post("/api/roadmap/generate", {
                role: role.trim(),
                targetPackage,
                useResume: personalise,
                ...(personalise ? { resume } : {}),
            })

            if (typeof response.data?.interviewCoin === "number") {
                setUser((prev) => ({ ...prev, interviewCoin: response.data.interviewCoin }))
            }

            setRoadmap(response.data.data)
            refreshRoadmaps()
        } catch (generateError) {
            setError(errorMessage(generateError, "Could not generate your roadmap. Please try again."));
            setNeedsCoins(isInsufficientCoins(generateError));
        } finally {
            setLoading(false)
        }
    }

    /** The input bar is a form, so Enter in the role field generates too. */
    const handleSubmit = (event) => {
        event.preventDefault()
        handleGenerate()
    }

    const deleteRoadmap = async (id) => {
        setDeleting(id)
        setError("")

        try {
            await api.delete(`/api/roadmap/${id}`)
            setHistory((previous) => previous.filter((item) => item._id !== id))
            setRoadmap((current) => (current?._id === id ? null : current))
        } catch (deleteError) {
            setError(errorMessage(deleteError, "Could not delete that roadmap."))
        } finally {
            setDeleting(null)
            setPendingDelete(null)
        }
    }

    return (
        <div className='min-h-screen bg-white text-[#0A0A0A] flex flex-col'>
            <motion.nav
                initial={{ y: -60, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.5, ease: "easeOut" }}
                className='sticky top-0 z-20 border-b border-black/8 bg-white/80 backdrop-blur-xl'>
                <div className='mx-auto flex h-12 max-w-7xl items-center justify-between px-3 sm:px-5'>
                    <button type="button" onClick={() => navigate("/dashboard")}
                        className='flex items-center gap-1.5'>
                        <span className='text-sm font-extrabold sm:text-base text-[#0A0A0A]'>FresherAI</span>
                        <span className='hidden rounded bg-black/5 px-1.5 py-0.5 text-[10px] text-black/50 sm:block'>Roadmap Builder</span>
                    </button>

                    <button type="button" onClick={() => setHistoryOpen(!historyOpen)} className='flex h-8 items-center justify-center gap-1  rounded-lg border border-black/15 text-black/60 transition px-2 hover:border-[#0A0A0A] hover:text-[#0A0A0A] text-[10px]'>
                        <FiClock aria-hidden="true" />
                        <span className="sr-only sm:not-sr-only">History</span>
                    </button>

                </div>

            </motion.nav>

            <main className='flex-1 overflow-y-auto pb-28 sm:pb-32 pt-16 sm:pt-20'>
                <div className='max-w-3xl mx-auto px-3 sm:px-4 pt-5 sm:pt-6'>
                    <AnimatePresence mode='wait'>
                        {!roadmap ? (
                            <motion.div
                                initial={{ opacity: 0, scale: 0.97 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 0.97 }}
                                transition={{ duration: 0.4 }}
                                className='flex flex-col items-center justify-center min-h-[60vh] text-center px-2 sm:px-4'>
                                <div className='text-4xl sm:text-5xl mb-4 sm:mb-5'>
                                    <BsRocketTakeoff className='text-gray-700' aria-hidden="true" />
                                </div>

                                <h3 className='text-xl sm:text-2xl font-bold text-[#0A0A0A] mb-2'>AI Roadmap Generator</h3>

                                <p className='text-black/45 text-sm max-w-xs sm:max-w-md mb-1'> Generate a personalised roadmap for your dream job.</p>

                                <p className='text-black/35 text-xs sm:text-sm max-w-xs sm:max-w-md'>
                                    Choose a role and let AI build a complete learning path.
                                </p>


                                <div className='mt-6 sm:mt-8 grid grid-cols-3 gap-2 sm:gap-3 w-full max-w-xs sm:max-w-sm'>
                                    {
                                        ["Frontend Dev", "Backend Eng", "ML Engineer"].map((r) => (
                                            <motion.button
                                                key={r}
                                                type="button"
                                                onClick={() => setRole(r)}
                                                whileHover={{ y: -2 }}
                                                whileTap={{ scale: 0.97 }}
                                                className='relative overflow-hidden text-xs py-2 sm:py-2.5 px-2 sm:px-3 rounded-xl bg-[#000000]/90 backdrop-blur-2xl border border-white/10 text-white/55 hover:text-white hover:border-white/25 shadow-[0_4px_14px_rgba(0,0,0,0.18)] transition-all'>
                                                <span className='absolute inset-0 bg-gradient-to-br from-white/[0.07] via-transparent to-transparent pointer-events-none' />
                                                <span className='relative'>{r}</span>

                                            </motion.button>
                                        ))
                                    }
                                </div>

                            </motion.div>
                        ) : (
                            <RoadmapResult
                                roadmap={roadmap}
                                onClear={() => setRoadmap(null)}
                            />
                        )}


                    </AnimatePresence>
                </div>

            </main>

            <div className='fixed bottom-0 left-0 right-0 z-30 pb-3 sm:pb-4 pt-3 px-3 sm:px-4 bg-gradient-to-t from-white via-white/95 to-transparent'>
                <div className='max-w-3xl mx-auto'>
                    {/* Above the input whether or not a roadmap is on screen: it used to
                        live inside the empty state, so a failed regeneration was silent. */}
                    {error && (
                        <p role="alert" className='mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700'>
                            {error}
                            {needsCoins && (
                                <> <Link to="/billing" className='font-semibold underline underline-offset-2'>Buy coins</Link></>
                            )}
                        </p>
                    )}
                    <motion.form
                        onSubmit={handleSubmit}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.2 }}
                        className='relative overflow-visible flex items-center gap-1.5 sm:gap-2 p-1.5 sm:p-2 rounded-xl sm:rounded-2xl bg-[#000000]/90 backdrop-blur-2xl border border-white/10 shadow-[0_8px_32px_rgba(0,0,0,0.25)]'>

                        <label htmlFor={roleInputId} className='sr-only'>Target role</label>
                        <input
                            id={roleInputId}
                            type='text'
                            placeholder='Backend Developer'
                            onChange={(e) => setRole(e.target.value)}
                            value={role}
                            maxLength={120}
                            enterKeyHint='go'
                            className='relative flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-white placeholder-white/30 outline-none px-2 py-1.5' />

                        <div ref={packageMenuRef} className='relative'>
                            <motion.button
                                type='button'
                                whileHover={{ scale: 1.02 }}
                                whileTap={{ scale: 0.97 }}
                                onClick={() => setPackageOpen(!packageOpen)}
                                aria-expanded={packageOpen}
                                aria-haspopup="true"
                                aria-label={`Target package: ${targetPackage}`}
                                className='relative flex items-center gap-1 text-xs px-2.5 py-2 rounded-xl border border-white/10 text-white/60 hover:text-white/90 hover:border-white/20 transition-all whitespace-nowrap bg-white/5'>
                                {targetPackage}
                                <FiChevronDown size={11} aria-hidden="true" className={`transition-transform ${packageOpen ? "rotate-180" : ""}`} />


                            </motion.button>

                            <AnimatePresence>
                                {packageOpen && (
                                    <motion.div
                                        initial={{ opacity: 0, y: 6, scale: 0.97 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 6, scale: 0.97 }}
                                        transition={{ duration: 0.15 }}
                                        className='absolute bottom-full mb-4 right-0 w-28 rounded-xl overflow-hidden border border-white/10 bg-[#0A0A0A] shadow-[0_8px_24px_rgba(0,0,0,0.35)] z-10 '>
                                        {
                                            PACKAGE_OPTIONS.map((pkg) => (
                                                <button key={pkg}
                                                    type="button"
                                                    aria-pressed={pkg === targetPackage}
                                                    onClick={() => {
                                                        setTargetPackage(pkg);
                                                        setPackageOpen(false)
                                                    }}
                                                    className={`w-full text-left text-xs px-3 py-2 transition-colors ${pkg === targetPackage
                                                        ? "bg-white/10 text-white"
                                                        : "text-white/55 hover:bg-white/5 hover:text-white/90"
                                                        }`}>
                                                    {pkg}

                                                </button>
                                            ))
                                        }

                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>

                        <motion.button
                            whileHover={hasResume ? { scale: 1.03 } : undefined}
                            whileTap={hasResume ? { scale: 0.97 } : undefined}
                            type='button'
                            disabled={!hasResume}
                            aria-pressed={personalise}
                            title={hasResume ? "Tailor the roadmap to your analysed resume" : "Analyse your resume in the Resume Scorer first"}
                            onClick={() => setUseResume(!useResume)}
                            className={`flex items-center text-xs gap-1 px-2 py-2 rounded-xl disabled:cursor-not-allowed disabled:opacity-40 ${personalise
                                ? "bg-emerald-500/10 text-emerald-400"
                                : "bg-white/5 text-white/60"
                                }`}>
                            {personalise ? (
                                <>
                                    <FiCheck size={12} aria-hidden="true" />
                                    Added
                                </>
                            ) : (
                                <>
                                    <FiFileText size={12} aria-hidden="true" />
                                    Resume
                                </>
                            )}

                        </motion.button>

                        <motion.button
                            type='submit'
                            whileHover={{ scale: 1.03 }}
                            whileTap={{ scale: 0.97 }}
                            disabled={loading || !role.trim()}
                            className='relative flex items-center gap-1.5 text-xs px-3 sm:px-4 py-2 rounded-xl font-semibold text-[#0A0A0A] bg-white hover:bg-white/90 shadow-[0_2px_10px_rgba(255,255,255,0.12)] transition-all disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap'>
                            {loading ? (
                                <>
                                    <motion.span
                                        animate={{ rotate: 360 }}
                                        transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
                                        className="inline-block"
                                    >
                                        <FiZap size={12} aria-hidden="true" />
                                    </motion.span>
                                    <span className="hidden sm:inline">Generating…</span>
                                </>
                            ) : (
                                <>
                                    <FiSend size={12} aria-hidden="true" />
                                    <span className="sr-only sm:not-sr-only">Generate{costLabel(pricing["roadmap-generate"]?.coins)}</span>
                                </>
                            )}

                        </motion.button>


                    </motion.form>

                </div>
            </div>

            <AnimatePresence>
                {
                    historyOpen && (
                        <>
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                onClick={() => setHistoryOpen(false)}
                                className='fixed inset-0 z-40 bg-black/20 backdrop-blur-sm' />

                            <motion.aside
                                initial={{ x: 320 }}
                                animate={{ x: 0 }}
                                exit={{ x: 320 }}
                                transition={{ type: "spring", stiffness: 320, damping: 32 }}
                                className='fixed right-0 top-0 bottom-0 z-50 w-[280px] sm:w-[300px] max-w-[85vw] bg-white border-l border-black/8 flex flex-col overflow-y-auto shadow-[0_0_40px_rgba(0,0,0,0.1)]'>
                                <div className='flex items-center justify-between px-4 py-3 sm:py-4 border-b border-black/8 sticky top-0 bg-white/90 backdrop-blur-xl'>
                                    <span className='text-sm font-semibold text-[#0A0A0A]'>Previous Roadmaps</span>
                                    <button type="button" onClick={() => setHistoryOpen(false)} aria-label="Close history" title="Close" className='text-black/35 hover:text-[#0A0A0A] transition-colors'><FiX size={16} aria-hidden="true" /></button>
                                </div>

                                <div className='p-3'>
                                    {historyLoading ? (
                                        <p className="text-xs text-black/35 text-center py-6">Loading…</p>
                                    ) : history.length === 0 ? (
                                        <p className="text-xs text-black/35 text-center py-6">No roadmaps yet.</p>
                                    ) : (
                                        <ul className='flex flex-col gap-2'>
                                            {history.map((h) => (
                                                <li key={h._id} className='relative overflow-hidden rounded-xl bg-[#000]/90 border border-white/10'>
                                                    <button type="button" onClick={() => {
                                                        getRoadmapById(h._id);
                                                        setHistoryOpen(false)
                                                    }} className='block w-full text-left p-4 pr-12'>
                                                        <span className='block text-white font-semibold'>{h.title}</span>
                                                        {h.role && (
                                                            <span className='mt-0.5 block text-xs text-white/50'>
                                                                {h.role}{h.useResume ? " · Personalised" : ""}
                                                            </span>
                                                        )}
                                                        <span className='flex justify-between items-center my-1'>
                                                            <span className='text-violet-400 text-xs'>{h.targetPackage}</span>
                                                            <span className='text-xs text-white/40'>{h.duration}</span>
                                                        </span>
                                                        <span className='block text-xs text-white/30 mt-1'>
                                                            {new Date(h.createdAt).toLocaleDateString()}
                                                        </span>
                                                    </button>

                                                    {pendingDelete === h._id ? (
                                                        <div className='flex items-center gap-2 border-t border-white/10 px-4 py-2'>
                                                            <span className='mr-auto text-xs text-white/60'>Delete this roadmap?</span>
                                                            <button type="button" onClick={() => setPendingDelete(null)}
                                                                className='text-xs text-white/60 hover:text-white'>
                                                                Cancel
                                                            </button>
                                                            <button type="button" onClick={() => deleteRoadmap(h._id)}
                                                                disabled={deleting === h._id}
                                                                className='rounded-md bg-red-500/90 px-2 py-1 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50'>
                                                                {deleting === h._id ? "Deleting…" : "Delete"}
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <button type="button" onClick={() => setPendingDelete(h._id)}
                                                            aria-label={`Delete roadmap: ${h.title}`} title="Delete"
                                                            className='absolute right-3 top-3 rounded-md p-1.5 text-white/40 transition-colors hover:bg-white/10 hover:text-red-300'>
                                                            <FiTrash2 size={14} aria-hidden="true" />
                                                        </button>
                                                    )}
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>


                            </motion.aside>

                        </>
                    )
                }
            </AnimatePresence>




        </div>
    )
}

export default Roadmap
```

- [ ] **Step 2: Replace `frontend/src/components/roadmap/RoadmapResult.jsx`**

```jsx
import { motion } from "motion/react";
import { FiCheckCircle, FiClock, FiMap, FiTarget, FiX } from 'react-icons/fi';
import ModuleCard from './ModuleCard';

function RoadmapResult({ roadmap, onClear }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className='relative overflow-hidden bg-[#000000]/90 backdrop-blur-2xl border border-white/10 rounded-2xl p-5 mb-5 shadow-[0_8px_32px_rgba(0,0,0,0.22)]'>
        <div className='absolute inset-0 bg-gradient-to-br from-white/[0.08] via-transparent to-transparent pointer-events-none' />

        <div className='relative flex items-start justify-between mb-4'>
          <div>
            <p className='text-xs text-white/35 tracking-widest uppercase mb-1'>Your Roadmap</p>
            <h2 className='text-xl font-bold text-white'>{roadmap.title}</h2>
            <p className='text-sm text-white/45 mt-0.5'>
              {roadmap.role && <>{roadmap.role} · </>}
              Target: <span className="text-violet-400 font-medium">{roadmap.targetPackage}</span>
              {roadmap.useResume && (
                <span className='ml-2 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300'>Personalised</span>
              )}
            </p>
          </div>
          <button type="button" onClick={onClear} aria-label="Clear roadmap" title="Clear" className='text-white/30 hover:text-white/70 transition-colors mt-0.5'>
            <FiX size={16} aria-hidden="true" />
          </button>
        </div>

        <div className='relative grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3'>
          {[
            // The level says where the plan starts; the server derives it rather than trusting the model.
            { icon: FiTarget, label: "Starts at", value: roadmap.level },
            { icon: FiClock, label: "Duration", value: roadmap.duration },
            { icon: FiCheckCircle, label: "Modules", value: `${roadmap.modules.length} topics` },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className='rounded-xl p-3 bg-white/5 border border-white/8'>
              <div className='flex items-center gap-1.5 mb-1'>
                <Icon size={11} className="text-white/30" aria-hidden="true" />
                <span className='text-xs text-white/30'>{label}</span>
              </div>
              <p className='text-sm font-semibold text-white'>{value}</p>
            </div>
          ))}
        </div>

        {/* Only roadmaps with computed lengths were sized to this assumption. */}
        {Number.isFinite(roadmap.totalWeeks) && (
          <p className='relative mt-3 text-[11px] text-white/35'>Durations assume about 10 hours of study a week.</p>
        )}
      </motion.div>

      <div className='mb-4'>
        <p className='text-xs text-black/40 font-semibold uppercase tracking-widest mb-3 flex items-center gap-2'>
          <FiMap size={12} aria-hidden="true" /> Learning Modules
        </p>
        <div className='flex flex-col gap-2'>
          {roadmap.modules.map((m, i) => (
            <ModuleCard key={`${i}-${m.title}`} mod={m} index={i} />
          ))}
        </div>
      </div>

    </motion.div>
  )
}

export default RoadmapResult
```

- [ ] **Step 3: Lint and build**

Run: `cd frontend && npm run lint && npm run build`
Expected: ESLint prints no problems, and Vite ends with `✓ built in …`.

---

### Task 10: Backend e2e — stub YouTube, assert stored and derived fields, delete, list summaries

**Files:**
- Modify: `backend/tests/e2e.mjs`

**Coordination:** another Claude session (the resume scorer work) is editing this file at the same time. Its edits are one import line near the top, the body of `runResumeTests`, and one line in `main()`'s cleanup block. Re-read the file immediately before every replacement below. Use only exact-match replacements, never a whole-file write. If a replacement's text is not found, re-read the file and find the new location instead of forcing it.

- [ ] **Step 1: Import `node:http`**

Replace:

```js
import crypto from "node:crypto";
```

with:

```js
import crypto from "node:crypto";
import http from "node:http";
```

- [ ] **Step 2: Add a DELETE helper**

Replace:

```js
const post = (path, body, options) => request("POST", path, { ...options, body });
```

with:

```js
const post = (path, body, options) => request("POST", path, { ...options, body });
const del = (path, options) => request("DELETE", path, options);
```

- [ ] **Step 3: Add the YouTube stub after `balanceOf`**

Replace:

```js
const balanceOf = async (userId) =>
  (await TestUser.findById(userId).select("interviewCoin").lean())?.interviewCoin;
```

with:

```js
const balanceOf = async (userId) =>
  (await TestUser.findById(userId).select("interviewCoin").lean())?.interviewCoin;

/**
 * A stand-in for the YouTube Data API search endpoint.
 *
 * Every roadmap makes one real search per module, and this suite generates two
 * roadmaps per run, so running it used up the daily search quota real users
 * depend on (on 2026-09-13 every lookup failed). The roadmap service is pointed
 * here through YOUTUBE_API_BASE_URL. The random path segment gives each run its
 * own cache namespace, so a result cached by an earlier run can never stand in
 * for a search this run should have made.
 */
const startYoutubeStub = async () => {
  const queries = [];

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://stub.invalid");

    if (!url.pathname.endsWith("/youtube/v3/search")) {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: { code: 404, message: `unknown path ${url.pathname}` } }));
      return;
    }

    const query = url.searchParams.get("q") ?? "";
    queries.push(query);

    const slug = query.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        items: [
          {
            id: { kind: "youtube#video", videoId: `e2e-${slug}` },
            snippet: { title: `Stub tutorial: ${query}`, channelTitle: "E2E Stub" },
          },
        ],
      })
    );
  });

  const port = await findFreePort();
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));

  return {
    baseUrl: `http://127.0.0.1:${port}/run-${crypto.randomUUID().slice(0, 8)}`,
    queries,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
};
```

- [ ] **Step 4: Start the stub before the stack**

Replace:

```js
  console.log("\nStarting stack...");
```

with:

```js
  // Started before the stack so the roadmap service inherits the stub's
  // address; dotenv in a service never overrides a variable that is already set.
  const youtube = await startYoutubeStub();
  cleanup.push(() => youtube.close());
  process.env.YOUTUBE_API_BASE_URL = youtube.baseUrl;
  process.env.YOUTUBE_API_KEY = "e2e-stub-key";

  console.log("\nStarting stack...");
```

Cleanup runs in reverse order, so the stack stops before the stub closes.

- [ ] **Step 5: Pass the stub to the roadmap suite**

Replace:

```js
  await runRoadmapTests(alice, bob, hasLlm);
```

with:

```js
  await runRoadmapTests(alice, bob, hasLlm, youtube);
```

- [ ] **Step 6: Replace the whole `runRoadmapTests` function**

Replace everything from `const runRoadmapTests = async (alice, bob, hasLlm) => {` down to its closing `};`, just above the `/** The resume-personalised variants …` comment, with:

```js
const runRoadmapTests = async (alice, bob, hasLlm, youtube) => {
  suite("Roadmap builder");

  if (!hasLlm) {
    skip("roadmap generation and ownership", llmSkipReason());
    return;
  }

  let roadmapId = null;
  let generated = null;
  let searchesDuringGeneration = 0;

  await test("a roadmap is generated with ordered modules and charged 20 coins", async () => {
    const before = await balanceOf(alice.userId);
    const searchesBefore = youtube.queries.length;

    const response = await llmPost(
      "/api/roadmap/generate",
      { role: "Backend Developer", targetPackage: "20 LPA", useResume: false },
      { cookie: alice.cookie }
    );

    assertStatus(response, 201);
    assertEqual(await balanceOf(alice.userId), before - 20, "stored balance after generation");

    generated = response.body.data;
    roadmapId = generated._id;
    searchesDuringGeneration = youtube.queries.length - searchesBefore;

    assert(
      generated.modules.length >= 3 && generated.modules.length <= 15,
      `expected 3-15 modules, got ${generated.modules.length}`
    );
    assert(
      generated.modules.every((module) => ["Easy", "Medium", "Hard"].includes(module.difficulty)),
      "every module needs a valid difficulty"
    );
  });

  await test("the request is stored as sent, and duration and level are derived", async () => {
    assert(generated, "no roadmap was generated");

    assertEqual(generated.role, "Backend Developer", "stored role");
    assertEqual(generated.targetPackage, "20 LPA", "stored target package");
    assertEqual(generated.useResume, false, "stored personalisation flag");

    // Without a resume the plan starts from the beginning, whatever the model says.
    assertEqual(generated.level, "Beginner", "level of a roadmap built without a resume");

    assert(generated.modules.every((module) => Number.isFinite(module.weeks)), "every module needs numeric weeks");

    const sum = generated.modules.reduce((total, module) => total + module.weeks, 0);

    assertEqual(generated.totalWeeks, sum, "total weeks");
    assert(
      generated.duration.startsWith(`${sum} week`),
      `the duration "${generated.duration}" does not match the ${sum} weeks of its modules`
    );
  });

  await test("tutorial videos come from one search per module, through the YouTube stub", async () => {
    assert(generated, "no roadmap was generated");

    assert(searchesDuringGeneration > 0, "the roadmap service never called the YouTube stub");
    assert(
      searchesDuringGeneration <= generated.modules.length,
      `expected at most one search per module, saw ${searchesDuringGeneration} for ${generated.modules.length} modules`
    );
    assert(
      generated.modules.some((module) => module.youtube.startsWith("https://www.youtube.com/watch?v=e2e-")),
      "no module carries the stubbed video"
    );
  });

  await test("the owner can read their roadmap back", async () => {
    assert(roadmapId, "no roadmap was generated, so ownership cannot be checked");

    const response = await get(`/api/roadmap/${roadmapId}`, { cookie: alice.cookie });

    assertStatus(response, 200);
    assertEqual(response.body.data._id, roadmapId, "roadmap id");
  });

  await test("another user cannot read it, even straight after it was cached", async () => {
    assert(roadmapId, "no roadmap was generated, so the IDOR check cannot run");

    // This is the regression test for the cache-before-ownership IDOR: the
    // previous code served roadmap:<id> from Redis before checking the owner.
    const response = await get(`/api/roadmap/${roadmapId}`, { cookie: bob.cookie });

    assertStatus(response, 404);
  });

  await test("the roadmap list is scoped to the requesting user and carries summaries only", async () => {
    const mine = await get("/api/roadmap/all", { cookie: alice.cookie });
    const theirs = await get("/api/roadmap/all", { cookie: bob.cookie });

    assertStatus(mine, 200);
    assertStatus(theirs, 200);

    const listed = mine.body.data.find((item) => item._id === roadmapId);

    assert(listed, "alice should see her roadmap");
    assert(
      !theirs.body.data.some((item) => item._id === roadmapId),
      "bob must not see alice's roadmap"
    );

    assertEqual(listed.role, "Backend Developer", "listed role");
    assert(listed.modules === undefined, "the list should carry summaries, not every module");
  });

  await test("another user cannot delete it", async () => {
    assert(roadmapId, "no roadmap was generated, so deletion cannot be checked");

    assertStatus(await del(`/api/roadmap/${roadmapId}`, { cookie: bob.cookie }), 404);
    assertStatus(await get(`/api/roadmap/${roadmapId}`, { cookie: alice.cookie }), 200);
  });

  await test("the owner can delete it, and it is gone from the cache and the list", async () => {
    assert(roadmapId, "no roadmap was generated, so deletion cannot be checked");

    assertStatus(await del(`/api/roadmap/${roadmapId}`, { cookie: alice.cookie }), 200);

    // Read straight after deleting: a stale cache entry would still answer 200.
    assertStatus(await get(`/api/roadmap/${roadmapId}`, { cookie: alice.cookie }), 404);

    const list = await get("/api/roadmap/all", { cookie: alice.cookie });

    assertStatus(list, 200);
    assert(!list.body.data.some((item) => item._id === roadmapId), "the deleted roadmap is still listed");
  });
};
```

- [ ] **Step 7: Check the personalised roadmap is stored as personalised**

In `runPersonalisationTests`, replace:

```js
    assertStatus(response, 201);

    const roadmap = response.body.data;

    assert(roadmap.modules.length >= 3, `expected several modules, got ${roadmap.modules.length}`);
```

with:

```js
    assertStatus(response, 201);

    const roadmap = response.body.data;

    assertEqual(roadmap.useResume, true, "stored personalisation flag");
    assert(roadmap.modules.length >= 3, `expected several modules, got ${roadmap.modules.length}`);
```

- [ ] **Step 8: Syntax check**

Run: `cd backend && node --check tests/e2e.mjs`
Expected: no output. The suite itself runs in Task 13.

---

### Task 11: UI suite — label, salary bands, Escape, Enter-to-generate and delete, all fixture-backed

**Files:**
- Modify: `frontend/tests/ui.e2e.mjs`

**Why fixtures:** the interview suite later asserts the exact balance (500 → 450), so a real roadmap generation here would break it. Generation, the history list and delete are served through `page.route`. Fulfilled cross-origin responses still pass the browser's CORS checks, so `fulfillJson` sends the CORS headers and answers preflights too.

- [ ] **Step 1: Add the fixture helpers directly above `const runRoadmapTests = async (page) => {`**

```js
/**
 * A roadmap as the API returns one, served through page.route so these tests
 * never generate (or pay for) a real roadmap: the interview suite later
 * asserts the exact coin balance.
 */
const ROADMAP_FIXTURE = {
  _id: "64b7f9c2f1a2b3c4d5e6f7a9",
  title: "Frontend Developer Roadmap",
  role: "Frontend Developer",
  targetPackage: "8 LPA",
  useResume: false,
  level: "Beginner",
  totalWeeks: 9,
  duration: "9 weeks (~2 months)",
  createdAt: "2026-09-13T10:00:00.000Z",
  modules: [
    {
      title: "HTML and CSS Foundations",
      weeks: 3,
      duration: "3 weeks",
      difficulty: "Easy",
      description: "Semantic HTML, Flexbox and Grid.",
      youtube: "",
      article: "https://developer.mozilla.org/en-US/docs/Learn_web_development",
    },
    {
      title: "Modern JavaScript",
      weeks: 4,
      duration: "4 weeks",
      difficulty: "Medium",
      description: "Modules, async/await and the DOM.",
      youtube: "",
      article: "",
    },
    {
      title: "React Fundamentals",
      weeks: 2,
      duration: "2 weeks",
      difficulty: "Medium",
      description: "Components, props, state and hooks.",
      youtube: "",
      article: "",
    },
  ],
};

/** A fulfilled cross-origin API response still has to pass the browser's CORS checks. */
const fulfillJson = (route, status, body) => {
  const cors = {
    "Access-Control-Allow-Origin": APP,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  };

  if (route.request().method() === "OPTIONS") {
    return route.fulfill({ status: 204, headers: cors });
  }

  return route.fulfill({
    status,
    headers: { ...cors, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
};
```

- [ ] **Step 2: Replace the whole `runRoadmapTests` function**

Replace everything from `const runRoadmapTests = async (page) => {` down to its closing `};`, just above `const runBillingTests`, with:

```js
const runRoadmapTests = async (page) => {
  suite("Roadmap builder");

  resetDiagnostics();
  await page.goto(`${APP}/roadmap`, { waitUntil: "networkidle" });

  await test("roadmap page renders", async () => {
    await page.waitForSelector("text=/Roadmap Builder/i", { timeout: 10000 });
  });

  await test("the generate button is disabled without a role", async () => {
    const button = page.locator("button:has-text('Generate')").first();
    assert(await button.isDisabled(), "the button should start disabled");
  });

  await test("the role input has an accessible label", async () => {
    assert((await page.getByLabel("Target role").count()) === 1, 'no input is labelled "Target role"');
  });

  await test("the salary list starts at fresher bands and defaults to 8 LPA", async () => {
    await page.getByRole("button", { name: "Target package: 8 LPA" }).click();
    await page.waitForTimeout(300);

    assert(await page.getByRole("button", { name: "4 LPA", exact: true }).isVisible(), "the 4 LPA option is missing");

    await page.getByRole("button", { name: "30 LPA", exact: true }).click();
    await page.waitForTimeout(300);

    assert(
      (await page.getByRole("button", { name: "Target package: 30 LPA" }).count()) === 1,
      "the package selection did not update"
    );
  });

  await test("Escape closes the salary list", async () => {
    await page.getByRole("button", { name: "Target package: 30 LPA" }).click();
    await page.waitForTimeout(300);

    assert(await page.getByRole("button", { name: "4 LPA", exact: true }).isVisible(), "the list did not open");

    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);

    assert(
      (await page.getByRole("button", { name: "4 LPA", exact: true }).count()) === 0,
      "Escape did not close the salary list"
    );
  });

  await test("Enter generates, and the result shows the derived duration and starting level", async () => {
    let posted = null;

    await page.route("**/api/roadmap/generate", (route) => {
      if (route.request().method() === "POST") posted = route.request().postDataJSON();
      return fulfillJson(route, 201, { success: true, data: ROADMAP_FIXTURE, interviewCoin: 500 });
    });

    try {
      const input = page.getByLabel("Target role");
      await input.fill("Frontend Developer");
      await input.press("Enter");

      await page.waitForSelector("text=Frontend Developer Roadmap", { timeout: 10000 });

      assert(posted?.role === "Frontend Developer", `the typed role was not sent: ${JSON.stringify(posted)}`);
      assert(posted?.targetPackage === "30 LPA", `the chosen package was not sent: ${JSON.stringify(posted)}`);

      const body = await page.locator("body").innerText();

      assert(body.includes("Starts at"), 'the level tile is not labelled "Starts at"');
      assert(body.includes("9 weeks (~2 months)"), "the derived duration is missing");
      assert(body.includes("3 topics"), "the module count is missing");
      assert(body.includes("about 10 hours of study a week"), "the study-hours note is missing");
    } finally {
      await page.unroute("**/api/roadmap/generate");
    }
  });

  await shot(page, "roadmap-result");

  await test("the history drawer opens", async () => {
    await page.locator("button:has-text('History')").first().click();
    await page.waitForTimeout(600);
    assertClean("roadmap history");
  });

  await test("a roadmap can be deleted from the history drawer after confirming", async () => {
    const summary = {
      _id: ROADMAP_FIXTURE._id,
      title: ROADMAP_FIXTURE.title,
      role: ROADMAP_FIXTURE.role,
      targetPackage: ROADMAP_FIXTURE.targetPackage,
      duration: ROADMAP_FIXTURE.duration,
      totalWeeks: ROADMAP_FIXTURE.totalWeeks,
      level: ROADMAP_FIXTURE.level,
      useResume: ROADMAP_FIXTURE.useResume,
      createdAt: ROADMAP_FIXTURE.createdAt,
    };

    let deleteRequests = 0;

    await page.route("**/api/roadmap/all", (route) => fulfillJson(route, 200, { success: true, data: [summary] }));
    await page.route(`**/api/roadmap/${ROADMAP_FIXTURE._id}`, (route) => {
      if (route.request().method() === "DELETE") deleteRequests += 1;
      return fulfillJson(route, 200, { success: true, message: "Roadmap deleted" });
    });

    try {
      await page.reload({ waitUntil: "networkidle" });

      await page.locator("button:has-text('History')").first().click();
      await page.getByRole("button", { name: `Delete roadmap: ${ROADMAP_FIXTURE.title}` }).click();
      await page.getByRole("button", { name: "Delete", exact: true }).click();

      await page.waitForSelector("text=No roadmaps yet.", { timeout: 10000 });
      assert(deleteRequests === 1, `expected one DELETE request, saw ${deleteRequests}`);
    } finally {
      await page.unroute("**/api/roadmap/all");
      await page.unroute(`**/api/roadmap/${ROADMAP_FIXTURE._id}`);
    }
  });

  await test("roadmap page logs no errors", async () => {
    assertClean("roadmap");
  });

  await shot(page, "roadmap");
};
```

- [ ] **Step 3: Syntax check**

Run: `cd frontend && node --check tests/ui.e2e.mjs`
Expected: no output. The suite itself runs in Task 13.

---

### Task 12: README

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Update the roadmap row of the architecture table**

Replace:

```markdown
| `roadmap` | LangGraph pipeline: roadmap generation, then resource lookup (YouTube results cached) |
```

with:

```markdown
| `roadmap` | LangGraph pipeline: roadmap generation, then resource lookup (YouTube results cached, searches paused when the quota runs out, documentation links checked before saving) |
```

- [ ] **Step 2: Describe the new unit tests and the one stand-in in the e2e suite**

Replace:

```markdown
npm run test:unit     # fast unit tests: LLM router, Gemini client, coins, pricing, prompts, sessions, errors, env
```

with:

```markdown
npm run test:unit     # fast unit tests: LLM router, Gemini client, coins, pricing, prompts, sessions, errors, env, roadmap normalising, link safety, YouTube quota
```

Then replace:

```markdown
through the gateway, exactly as the browser does. Nothing is mocked: real
Express, real proxying, real MongoDB, real Redis, real Groq and Gemini calls.
```

with:

```markdown
through the gateway, exactly as the browser does. Almost nothing is mocked: real
Express, real proxying, real MongoDB, real Redis, real Groq and Gemini calls. The
one stand-in is YouTube search, served by a stub inside the test process, because
every run used to spend the real daily search quota.
```

- [ ] **Step 3: Document the roadmap service's variables**

Replace:

```markdown
| `AUTH_SERVICE_URL` | `http://127.0.0.1:8001` | Where the AI services charge coins |
```

with:

```markdown
| `AUTH_SERVICE_URL` | `http://127.0.0.1:8001` | Where the AI services charge coins |

The roadmap service also reads:

| Variable | Default | Purpose |
|---|---|---|
| `YOUTUBE_API_KEY` | — | Tutorial videos for roadmap modules; without it modules have no video |
| `YOUTUBE_API_BASE_URL` | `https://www.googleapis.com` | Where searches go; the e2e suite points it at a stub |
| `ROADMAP_VERIFY_LINKS` | `true` | Check documentation links before saving them; `false` skips the check (for offline work) |
```

- [ ] **Step 4: Add the "Fourth pass" section directly above `## Third pass: audit fixes`**

```markdown
## Fourth pass: roadmap builder fixes

A live audit of generated roadmaps (four real generations, every returned link
requested) found output problems no test reached. Each fix below ships with a test.

- **No roadmap had a tutorial video.**
  - **Cause:** YouTube's daily search quota was used up, and every roadmap still
    fired one failing search per module.
  - **Pause after quota errors:** a daily-quota error pauses searches until the
    quota resets (midnight Pacific). A short rate limit pauses them for a minute,
    and a key error for ten minutes.
  - **Skill-phrase searches:** each module now searches by a 2–5 word skill
    phrase from the model. Roadmaps share those phrases, and so their cache
    entries, far more often than full module titles.
  - **Tests:** the e2e suite searches a local stub instead of the real API.
- **Documentation links were unchecked.** The model recalls URLs from memory: 3
  of 22 returned 404 and 2 more redirected to a homepage. Links are now requested
  before saving and dropped when broken. Because the URLs come from prompts built
  on user input, the checker only fetches `https` links to public host names. It
  refuses any host that resolves to a private, loopback or link-local address.
- **Durations and levels were invented.** One roadmap said "12 months" over
  modules that added up to 36 weeks. "Advanced" was given to a from-scratch plan
  and to a fresher. Module lengths are now numeric weeks and the total is their
  sum. The level comes from the request (no resume means Beginner) and the plan's
  opening modules.
- **Personalisation ignored half the resume.** Weaknesses, education, strengths
  and the summary were dropped before the prompt. All sanitised fields are now
  sent.
- **The saved roadmap forgot what was asked.** The role and the personalisation
  choice were not stored, and the title and package came from the model. History
  now shows the role and a personalised badge, and the list returns summaries (at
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
```

---

### Task 13: Verify everything

Run these in order, one at a time. The e2e and UI suites share Redis on port 6379 and must never overlap with each other, or with the resume scorer session's runs.

- [ ] **Step 1: Backend unit tests**

Run: `cd backend && npm run test:unit`
Expected: `# fail 0`. The pass count is the previous 98, plus 34 new roadmap tests, plus whatever the scorer session has added.

- [ ] **Step 2: Frontend lint, build and unit tests**

Run: `cd frontend && npm run lint && npm run build && npm run test:unit`
Expected: ESLint reports no problems, Vite prints `✓ built in …`, and the unit tests show `# pass 15` and `# fail 0`.

- [ ] **Step 3: The link checker against the real internet**

Run:

```bash
cd backend && node --input-type=module -e '
import { checkLink } from "./services/roadmap/configs/link-check.js";
for (const url of [
  "https://developer.mozilla.org/en-US/docs/Web/JavaScript",
  "https://docs.github.com/en/actions/learn-about-github-actions/introduction-to-github-actions",
  "https://material.io/design",
  "https://localtest.me/",
]) console.log(url, JSON.stringify(await checkLink(url)));
'
```

Expected: MDN `"verdict":"ok"` with status 200. GitHub `"verdict":"broken"` with status 404. material.io `"verdict":"broken"` with reason `redirects to the homepage`. localtest.me `"verdict":"unsafe"`, because it resolves to 127.0.0.1.

- [ ] **Step 4: One live generation through the real agents**

This spends one LLM call and one docs call, plus YouTube searches if the quota has reset.

Run:

```bash
cd backend/services/roadmap && node --input-type=module -e '
import "dotenv/config";
import roadmapAgent from "./agents/roadmap.agent.js";
import resourceAgent from "./agents/resource.agent.js";
const { roadmap: r } = await resourceAgent(await roadmapAgent({ role: "Frontend Developer", targetPackage: "8 LPA", useResume: false, resume: null }));
console.log(`${r.title} | ${r.duration} | ${r.level} | ${r.totalWeeks} weeks | ${r.modules.length} modules`);
for (const m of r.modules) console.log(`- ${m.title} [${m.duration}, ${m.difficulty}] query="${m.videoQuery}" video=${m.youtube || "-"} article=${m.article || "-"}`);
process.exit(0);
'
```

Expected:
- The level is `Beginner`.
- `totalWeeks` equals the sum of the module weeks, and the duration label matches it.
- There are 15 modules or fewer, and each has a short `videoQuery`.
- If any documentation link failed, one `dropped N of M documentation links` warning appears.
- If the YouTube quota is still exhausted, exactly one `pausing YouTube searches` warning appears instead of one per module.

Redis connection warnings are expected if no local Redis is running.

- [ ] **Step 5: Tell the scorer session before starting a suite**

Send the other FresherAI session a message that the backend e2e suite is about to run. Wait until no e2e or UI run of theirs is in progress.

- [ ] **Step 6: Backend e2e suite**

Run in the background: `cd backend && npm test`. It takes about 5 minutes, and "Starting stack..." stays silent for about 2 of them.

Expected: `0 failed`. The "Roadmap builder" suite includes these tests:
- a roadmap is generated with ordered modules and charged 20 coins
- the request is stored as sent, and duration and level are derived
- tutorial videos come from one search per module, through the YouTube stub
- the roadmap list is scoped to the requesting user and carries summaries only
- another user cannot delete it
- the owner can delete it, and it is gone from the cache and the list

- [ ] **Step 7: UI suite**

Start both servers in the background:
- `cd backend && FRONTEND_URL=http://localhost:5174 node scripts/dev.mjs`
- `cd frontend && VITE_BACKEND_URL=http://localhost:8000 npx vite --port 5174`

Wait until `http://localhost:8000/health` returns 200 and `http://localhost:5174` answers. Then run `cd frontend && npm run test:ui`, and stop both servers afterwards.

Expected: `0 failed`. The roadmap tests cover the label, the salary bands, Escape, Enter-to-generate and delete.

- [ ] **Step 8: Look at the result card**

Open `frontend/tests/screenshots/*-roadmap-result.png`. Check that the "Starts at", "Duration" and "Modules" tiles, the role line and the study-hours note render cleanly.

