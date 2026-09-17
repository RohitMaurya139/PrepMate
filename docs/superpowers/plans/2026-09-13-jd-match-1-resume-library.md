# JD Match Phase 1: Resume Library and Picker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a user keep up to 5 resumes, pick which one JD Match uses (or upload one for free right there), see a free keyword check before paying, and see in history which resume every match used.

**Architecture:** The `resumes` collection stops being one-document-per-user. Each resume gets `fileName`, `analysed` and `isDefault`; the default is what interviews, roadmaps and the builder import keep using through the unchanged `GET /api/resume/get-resume`. New `/api/resume/library` routes list, add (text only, free), read, analyse (10 coins), set default and delete. JD Match takes a `resumeId`, and a new free `POST /api/resume/jd-match/preview` compares the job and the resume with a fixed skill dictionary (no model call). Pure rules live in `services/resume/lib/*.js` with `node --test` unit tests; database rules live in one store module.

**Tech Stack:** Node 22 ESM, Express 5, Mongoose 9, Redis (ioredis), React 19, Redux Toolkit, Tailwind 4, `node:test`, playwright-core.

**Decisions already made by the user (2026-09-13), do not re-ask:**
- Resume library, up to 5 per account, one default for Interview and Roadmap.
- Uploading a resume from the JD Match page costs nothing extra: the text is read for free and only the 10-coin match is charged. Scoring that resume later in the Scorer costs the normal 10 coins.
- All three phases get planned. This is Phase 1; Phase 2 (richer report) and Phase 3 (actions and history) are separate plans that build on this one.

> **Coordination warning (added 2026-09-13):** another Claude session, `fresherai-c1`, is implementing a user-approved **Resume Scorer upgrade**. It edits files this plan also changes: `backend/services/resume/models/resume.model.js` (adds a `report` field), `controllers/resume.controller.js` (upload and get-resume), `agents/resume.agent.js`, `config/pdf.js`, `backend/shared/llm/*` (an opt-in `schema` option on `invokeJson`), `backend/package.json` (the `test:unit` glob), the "Resume analysis" suite in `backend/tests/e2e.mjs`, and later `frontend/src/pages/Scorer.jsx`, `frontend/src/components/scorer/*` and `frontend/src/apis/resume.api.js`.
>
> This plan was written against those files **before** that work. So:
> 1. Do not start Phase 1 until that session reports its work finished.
> 2. Before Tasks 1, 3, 5, 7, 8, 9 and 13, re-read the current file. Keep everything the scorer upgrade added (for example the `report` field and its analysis flow), and apply this plan's changes as edits on top of it. Never paste a "replace the whole file" block over newer code.
> 3. Task 13 (Scorer page) must be redesigned against the upgraded Scorer: keep its new report UI, and add only the library switcher, the unscored state, "Use for interviews and roadmaps", delete and "Upload another".
>
> **Rebase guide.** This is based on the scorer code as `fresherai-c1` handed it over on 2026-09-13. That session confirmed the handoff final after its backend e2e run passed (96 passed, 0 failed). Other work may have followed, so re-check it against the files when you start.
>
> The upgraded upload in `controllers/resume.controller.js` works like this:
> - It reads the PDF with `extractPdf` (`{ text, pageCount, links, truncated }`) and takes an optional `targetRole`.
> - It builds the reuse key `{ userId, fileHash: fingerprint(text), rubricVersion: RUBRIC_VERSION, targetRoleKey: roleKey(targetRole) }`.
> - It either returns a saved analysis from `resumeanalyses` for free (`reused: true`), or charges and runs `analyseResume({ text, pageCount, links, targetRole })` from `analysis/analyse.js`.
> - It persists through one local helper, `saveResume(report)`: an upsert by `userId` that writes `legacyFields(report)`, `report` and `extractedText`.
>
> `resume.model.js` still has the unique `userId`, and adds `report` (Mixed, default null). `deleteResume` also runs `ResumeAnalysis.deleteMany({ userId })`.
>
> Adapt this plan as follows:
> - **Task 1:** add `"services/resume/lib/*.test.js"` to the `test:unit` line as it now stands. It already lists `services/resume/analysis/*.test.js`.
> - **Task 3, model and migration:** the Task 3 code is already rebased onto the files as they were on 2026-09-13.
>   - The model keeps `report` and `reportUpgradeStartedAt`, and drops `unique` and `index` from `userId`.
>   - It adds `fileName`, `analysed`, `isDefault`, `fileHash` (the text's `fingerprint`) and `pdfMeta` (`{ pageCount, links, truncated }`), with the index `{ userId: 1, fileHash: 1 }`.
>   - The migration also backfills `fileHash`, using a copy of `fingerprint`, because `analysis/analyse.js` loads the model agents. A unit test fails if the copy and the original ever disagree.
>
>   Re-read the model before replacing it, in case fields were added after that check.
> - **Task 4:** the store code in Task 4 already includes these additions:
>   - `findLibraryResumeByHash(userId, fileHash)`.
>   - `removeResume` also deletes that resume's saved reports (`ResumeAnalysis` by `userId` and `fileHash`, because they quote the same personal details) and its builder import (`BuilderProfile` by `resumeId`, a model the builder session added).
>   - Flag-only writes pass `{ timestamps: false }`, so switching the default never reorders the library.
>   - `makeDefault` retries once on a duplicate-key error from two simultaneous switches.
>
>   Multer decodes file names as latin1 by default, so "résumé.pdf" would be stored as "rÃ©sumÃ©". Step 2 therefore also sets `defParamCharset: "utf8"`, which multer 2.2.0 passes to busboy.
> - **Task 5, upload controller:** do **not** replace `resume.controller.js`. Keep its reuse and charging flow and change only this:
>   1. Before the reuse lookup, look for a library resume with the same `fileHash`. When there is none, call `assertLibraryHasRoom(userId)`, still before anything is charged.
>   2. When a resume with that hash exists, `saveResume(report)` updates it with `{ ...legacyFields(report), report, extractedText: pdf.text, pdfMeta, analysed: true }`. `analysed: true` matters because that resume may have been added from the JD Match page and never scored. Otherwise it calls `createResume({ userId, ...legacyFields(report), report, extractedText: pdf.text, fileHash, pdfMeta, fileName: cleanFileName(file.originalname), analysed: true, isDefault: false })`. Either way it then calls `makeDefault`. **Every write that stores a report sets `analysed: true`.**
>   3. `getResume` reads `findDefaultResume(userId)`.
>   4. `deleteResume` removes the default through `removeResume`, which replaces its `ResumeAnalysis.deleteMany({ userId })` and `BuilderProfile.deleteMany({ userId })`. Those would also wipe the saved reports and builder imports of the resumes that stay in the library.
>   5. Delete the controller's private `toPublicResume` and import the one in `lib/library.js`, so responses carry `analysed` and `label`.
>   6. `upgradeReport` (added by `fresherai-c1`) claims a resume by `{ userId, report: null, ... }`. In a library that could pick any resume, including one that was added but never analysed. Look up `findDefaultResume(userId, "_id")` first, add its `_id` and `analysed: { $ne: false }` to the claim filter, and answer as it does today for "no resume" when there is no default.
> - **Task 5, library controller:**
>   - `addResume` uses `extractPdf`. It returns the existing entry when the `fileHash` is already in the library, and otherwise stores `fileHash`, `pdfMeta` and `analysed: false`.
>   - Rename the paid handler to `analyseLibraryResume`, because `analyseResume` is already the pipeline's name, and update its route.
>   - That handler accepts `targetRole` and follows the upload's flow. The same reuse key makes it free when a saved analysis exists. Otherwise `withCoins` wraps `analyseResume({ text: extractedText, pageCount, links, targetRole })` plus `ResumeAnalysis.create`, adding `truncated`, `previous` and `analysedAt` as the upload does. It then saves `legacyFields(report)` and `report` onto that resume.
> - **Task 8:** with de-duplication, uploading a PDF whose text is already in the library updates that resume instead of hitting the five-resume limit. So the "full library" test must upload a PDF with different text: give `buildTestPdf` an optional extra line. Paid upload responses now also carry `reused`.
> - **Task 13:** build the switcher, the unscored state, set default and delete on top of the new report UI in `frontend/src/components/scorer/*`, not the old Scorer layout.
> - That session announces before any e2e or UI run, and this plan's runs must do the same.

---

## Ground rules for this repository

- **Not a git repository.** Every "Commit" step in the template is replaced by a **Checkpoint** step: run the named tests and continue only when they pass.
- **Shell:** Windows. Commands below are written for Git Bash. In PowerShell 5.1 replace `&&` with `;`.
- **End-to-end and UI suites must never run concurrently** (they share Redis on port 6379 and one kills the other's Redis). Before `npm test` or `npm run test:ui`, make sure no other run is in progress, including from other Claude sessions working on this project.
- **Other sessions:** separate audits of the resume builder and the roadmap builder exist (see memory). Phase 1 does not touch `ResumeBuilder.jsx`, `Roadmap.jsx` or roadmap/interview services. Before editing `backend/tests/e2e.mjs` or `frontend/tests/ui.e2e.mjs`, check that no other session is editing them.
- **Security rules:** never read `.env` files. The migration in Task 3 drops a database index: **ask the user to confirm before the first run.**
- **Lint rule to respect (eslint-plugin-react-hooks 7):** never call `setState` synchronously inside a `useEffect` body, and never call a function that sets state directly from an effect body. Setting state inside `.then(...)` or a timer callback is fine. Derive "reset" values during render instead.
- **Baseline before starting:** backend unit 98, backend e2e 89, frontend unit 15, UI 47, all passing; frontend lint clean.

## File map

**Backend (resume service)**
- Create `backend/services/resume/lib/library.js`: pure library rules (id check, file name cleaning, labels, default fallback, public shapes).
- Create `backend/services/resume/lib/library.test.js`
- Create `backend/services/resume/lib/keywords.js`: fixed skill dictionary and overlap scoring.
- Create `backend/services/resume/lib/keywords.test.js`
- Create `backend/services/resume/lib/resumeStore.js`: every database rule about the library and the default resume.
- Create `backend/services/resume/controllers/library.controller.js`
- Modify `backend/services/resume/models/resume.model.js`: no unique `userId`; `fileName`, `analysed`, `isDefault`; two indexes.
- Modify `backend/services/resume/models/jdMatch.model.js`: `resumeId`, `resumeLabel`.
- Modify `backend/services/resume/controllers/resume.controller.js`: uploads add a resume and make it the default.
- Modify `backend/services/resume/controllers/career.controller.js`: `resumeId`, the free preview, and recording which resume was matched.
- Modify `backend/services/resume/routes/resume.route.js`
- Modify `backend/services/resume/middleware/multer.js`: `discardUpload` helper.
- Modify `backend/services/resume/config/db.js` and `backend/services/resume/index.js`: warn at boot if the migration has not run.
- Create `backend/scripts/migrate-resume-library.mjs`
- Modify `backend/package.json`: unit test glob.
- Modify `backend/gateway/utils/resumeLanes.js`, its test, and `backend/gateway/index.js`: a rate-limit lane for cheap library requests (Task 6b).

**Backend tests**
- Create `backend/tests/fixtures/build-test-pdf.mjs` (moved out of `e2e.mjs`, shared with the UI suite).
- Modify `backend/tests/e2e.mjs`: run the migration, new "Resume library" suite, shared job descriptions.

**Frontend**
- Create `frontend/src/components/resumeLibrary/libraryFormat.js` and `libraryFormat.test.js`: pure display helpers.
- Create `frontend/src/components/resumeLibrary/useResumeLibrary.js`: list plus actions, keeps the Redux default in step.
- Create `frontend/src/components/resumeLibrary/ResumePicker.jsx` (JD Match) and `ResumeSwitcher.jsx` (Scorer).
- Create `frontend/src/components/scorer/DeleteResume.jsx` and `UnscoredResume.jsx`. Modify `frontend/src/components/scorer/ScorerReport.jsx` to work on the selected resume (Task 13).
- Create `frontend/src/components/jdMatch/MatchResult.jsx`: the report, moved out of the page unchanged except for the resume label.
- Modify `frontend/src/apis/resume.api.js`, `frontend/src/apis/career.api.js`
- Modify `frontend/src/pages/JdMatch.jsx`, `frontend/src/pages/Scorer.jsx`, `frontend/src/components/interview/Step1setup.jsx`
- Modify `frontend/tests/ui.e2e.mjs`
- Modify `README.md`

---

### Task 1: Pure library rules

**Files:**
- Create: `backend/services/resume/lib/library.js`
- Test: `backend/services/resume/lib/library.test.js`
- Modify: `backend/package.json:15`

The helpers below went through four code-quality review rounds on 2026-09-13. Each rule has a test:
- **Labels.** "Role (file)" for an analysed resume, without the file part when the file name reduces to the role's text (NFKC; letters, marks and digits only).
- **File-name cleaning.** A grapheme-safe cut to 1,000 code points, then whitespace (including NEL) to single spaces. Then controls and bidi embedding, override and isolate controls are stripped, NFC is applied, `.pdf` is dropped, and the name is capped at 120 code points on grapheme boundaries. A name with nothing visible becomes empty.
- **Ordering.** Newest first, with ties broken by plain string order on `_id`, which matches MongoDB whatever the server's locale.

Both files contain backslash-u escapes, which tool calls can corrupt. Copy them out of this plan with a script, or copy the scratchpad files the controller provides; don't retype them. Afterwards, check with `grep -nP '[^\x00-\x7F]'` that both files are still ASCII-only.

- [ ] **Step 1: Write the failing test**

Create `backend/services/resume/lib/library.test.js`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  MAX_RESUMES,
  cleanFileName,
  isAnalysed,
  isResumeId,
  pickFallbackDefault,
  resumeLabel,
  toLibrary,
  toLibraryItem,
  toPublicResume,
} from "./library.js";

const id = (n) => String(n).padStart(24, "0");

test("an account keeps up to five resumes", () => {
  assert.equal(MAX_RESUMES, 5);
});

test("resume ids are 24 hex characters", () => {
  assert.equal(isResumeId("64b7f9c2f1a2b3c4d5e6f7a8"), true);

  for (const value of ["", "123", "64b7f9c2f1a2b3c4d5e6f7az", 42, null, { $ne: 1 }, ["64b7f9c2f1a2b3c4d5e6f7a8"]]) {
    assert.equal(isResumeId(value), false, `${JSON.stringify(value)} should be refused`);
  }
});

test("file names lose their path, extension and control characters", () => {
  assert.equal(cleanFileName("C:\\Users\\me\\Priya  Sharma.PDF"), "Priya Sharma");
  assert.equal(cleanFileName("../../etc/resume.pdf"), "resume");
  assert.equal(cleanFileName("bad\u0000name\u0007.pdf"), "badname");
  assert.equal(cleanFileName("x".repeat(300)).length, 120);
  // The extension goes before the cap, so a long name never ends in a stub such as ".p".
  assert.equal(cleanFileName(`${"x".repeat(118)}.pdf`), "x".repeat(118));
  assert.equal(cleanFileName(undefined), "");
});

test("file names keep readable spacing and composed characters", () => {
  assert.equal(cleanFileName("Priya\tSharma.pdf"), "Priya Sharma");
  // NEL is whitespace, although JavaScript's \s does not match it.
  assert.equal(cleanFileName("Priya\u0085Sharma.pdf"), "Priya Sharma");
  assert.equal(cleanFileName("cv.pdf "), "cv");
  assert.equal(cleanFileName(".pdf"), "");
  assert.equal(cleanFileName("Re\u0301sume\u0301.pdf"), "R\u00e9sum\u00e9");
  // A removed control between a letter and its accent must not stop them composing.
  assert.equal(cleanFileName("Re\u202E\u0301sume.pdf"), "R\u00e9sume");
  // Removing a control can leave two spaces side by side.
  assert.equal(cleanFileName("a \u202E b.pdf"), "a b");
});

test("bidi embedding, override and isolate controls, and C1 controls, cannot reorder or hide part of a name", () => {
  assert.equal(cleanFileName("res\u202Eume\u009B.pdf"), "resume");
  assert.equal(cleanFileName("cv\u2066final\u2069.pdf"), "cvfinal");
});

test("the length cap never cuts through a visible character", () => {
  const capped = cleanFileName(`${"x".repeat(119)}\u{1F600}more`);

  assert.equal(Array.from(capped).length, 120);
  assert.equal(capped.isWellFormed(), true);
  assert.ok(capped.endsWith("\u{1F600}"));

  // A flag is two code points; when it does not fit whole it is left out, not halved.
  assert.equal(cleanFileName(`${"x".repeat(119)}\u{1F1EE}\u{1F1F3}`), "x".repeat(119));

  // A family emoji is seven code points held together by zero-width joiners.
  const family = "\u{1F469}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F466}";
  assert.equal(cleanFileName(`${"x".repeat(116)}${family}`), "x".repeat(116));

  // A space left at the cap is trimmed.
  assert.equal(cleanFileName(`${"x".repeat(119)} tail`), "x".repeat(119));

  // The first cut, on the raw name, keeps characters whole too, even when most of what precedes them is removed later.
  const technologist = "\u{1F469}\u200D\u{1F4BB}";
  assert.equal(cleanFileName(`${" ".repeat(998)}${technologist}`), "");
});

test("resumes stored before the library count as analysed", () => {
  assert.equal(isAnalysed({}), true);
  assert.equal(isAnalysed({ analysed: false }), false);
});

test("an analysed resume is named by its role and file, an uploaded one by its file", () => {
  assert.equal(
    resumeLabel({ suggestedRole: "Backend Developer", fileName: "priya-amazon" }),
    "Backend Developer (priya-amazon)"
  );
  assert.equal(resumeLabel({ suggestedRole: "QA Engineer" }), "QA Engineer");
  // A role left on a resume that was never analysed is ignored.
  assert.equal(
    resumeLabel({ analysed: false, suggestedRole: "Backend Developer", fileName: "priya-backend" }),
    "priya-backend"
  );
  // Without a role, the file name comes before the candidate's name.
  assert.equal(resumeLabel({ suggestedRole: "", fileName: "cv", name: "Priya Sharma" }), "cv");
  assert.equal(resumeLabel({ suggestedRole: "", fileName: "", name: "Priya Sharma" }), "Priya Sharma");
  assert.equal(resumeLabel({ analysed: false }), "Untitled resume");
});

test("two resumes tailored for the same role get different labels", () => {
  assert.notEqual(
    resumeLabel({ suggestedRole: "Backend Developer", fileName: "priya-amazon" }),
    resumeLabel({ suggestedRole: "Backend Developer", fileName: "priya-startup" })
  );
});

test("a file named after its role is not repeated in the label", () => {
  assert.equal(resumeLabel({ suggestedRole: "Backend Developer", fileName: "backend-developer" }), "Backend Developer");
  assert.equal(resumeLabel({ suggestedRole: "Backend Developer", fileName: "Backend Developer" }), "Backend Developer");
  // A decomposed accent in the role still matches the composed file name.
  assert.equal(
    resumeLabel({ suggestedRole: "Re\u0301sume\u0301 Writer", fileName: "r\u00e9sum\u00e9-writer" }),
    "Re\u0301sume\u0301 Writer"
  );
});

test("the stored default is listed first, then the newest", () => {
  const library = toLibrary([
    { _id: id(1), suggestedRole: "Old", isDefault: false, updatedAt: "2026-09-01" },
    { _id: id(2), suggestedRole: "Chosen", isDefault: true, updatedAt: "2026-08-01" },
    { _id: id(3), analysed: false, fileName: "new-upload", isDefault: false, updatedAt: "2026-09-10" },
  ]);

  assert.deepEqual(library.map((item) => item._id), [id(2), id(3), id(1)]);
  assert.deepEqual(library.map((item) => item.isDefault), [true, false, false]);
  assert.equal(library[1].score, null, "an unscored resume has no score");
});

test("without a stored default the newest analysed resume is shown as the default", () => {
  const library = toLibrary([
    { _id: id(1), suggestedRole: "Older", updatedAt: "2026-09-01" },
    { _id: id(2), analysed: false, fileName: "newest-but-unscored", updatedAt: "2026-09-12" },
    { _id: id(3), suggestedRole: "Newer", updatedAt: "2026-09-05" },
  ]);

  assert.deepEqual(library.filter((item) => item.isDefault).map((item) => item._id), [id(3)]);
});

test("equal update times are ordered by id, newest first, and empty entries are ignored", () => {
  const library = toLibrary([
    { _id: id(1), suggestedRole: "A", updatedAt: "2026-09-01" },
    null,
    { _id: id(2), suggestedRole: "B", updatedAt: "2026-09-01" },
  ]);

  assert.deepEqual(library.map((item) => item._id), [id(2), id(1)]);
  assert.equal(library[0].isDefault, true);
});

test("two stored defaults resolve to the newest, whatever the input order", () => {
  const older = { _id: id(1), suggestedRole: "A", isDefault: true, updatedAt: "2026-09-01" };
  const newer = { _id: id(2), suggestedRole: "B", isDefault: true, updatedAt: "2026-09-05" };

  for (const input of [[older, newer], [newer, older]]) {
    assert.deepEqual(
      toLibrary(input).filter((item) => item.isDefault).map((item) => item._id),
      [id(2)]
    );
  }
});

test("listing a library leaves the caller's array and resumes untouched", () => {
  const input = [
    { _id: id(1), suggestedRole: "A", isDefault: false, updatedAt: "2026-09-01" },
    { _id: id(2), suggestedRole: "B", isDefault: false, updatedAt: "2026-09-05" },
  ];
  const before = structuredClone(input);

  toLibrary(input);

  assert.deepEqual(input, before);
});

test("a library with nothing analysed has no default", () => {
  const library = toLibrary([
    { _id: id(1), analysed: false, fileName: "a" },
    { _id: id(2), analysed: false, fileName: "b" },
  ]);

  assert.equal(library.some((item) => item.isDefault), false);
});

test("scores and roles pass through for analysed resumes only", () => {
  const [scored, zero, unscored] = toLibrary([
    { _id: id(3), suggestedRole: "A", score: 78, updatedAt: "2026-09-03" },
    { _id: id(2), suggestedRole: "B", score: 0, updatedAt: "2026-09-02" },
    { _id: id(1), analysed: false, suggestedRole: "Stale", score: 0, fileName: "c", updatedAt: "2026-09-01" },
  ]);

  assert.equal(scored.score, 78);
  assert.equal(zero.score, 0);
  assert.equal(unscored.score, null);
  assert.equal(unscored.suggestedRole, "");
});

test("the fallback default is the newest analysed resume", () => {
  const resumes = [
    { _id: id(1), updatedAt: "2026-09-01" },
    { _id: id(2), updatedAt: "2026-09-05" },
    { _id: id(3), analysed: false, updatedAt: "2026-09-09" },
  ];

  assert.equal(pickFallbackDefault(resumes)._id, id(2));
  assert.equal(pickFallbackDefault([{ _id: id(4), analysed: false }]), null);
  assert.equal(pickFallbackDefault([null, { _id: id(5), updatedAt: "2026-09-01" }])._id, id(5));
  assert.equal(pickFallbackDefault(undefined), null);
});

test("the public resume never carries the PDF text", () => {
  const resume = toPublicResume({ _id: id(1), extractedText: "secret", __v: 3, suggestedRole: "QA Engineer" });

  assert.equal("extractedText" in resume, false);
  assert.equal("__v" in resume, false);
  assert.equal(resume.analysed, true);
  assert.equal(resume.label, "QA Engineer");
  assert.equal(toPublicResume(null), null);
});

test("a mongoose document is converted before its text is dropped", () => {
  const resume = toPublicResume({
    _doc: { extractedText: "secret" },
    toObject: () => ({ _id: id(1), extractedText: "secret", analysed: false, fileName: "cv" }),
  });

  assert.equal("extractedText" in resume, false);
  assert.equal("_doc" in resume, false, "the document's internals must not leak");
  assert.equal(resume.analysed, false);
  assert.equal(resume.label, "cv");
});

test("a library item has exactly the list fields and the stored default flag, never the PDF text", () => {
  const item = toLibraryItem({
    _id: id(1),
    fileName: " priya-backend ",
    suggestedRole: "Backend Developer",
    score: 78,
    isDefault: true,
    extractedText: "secret",
    createdAt: "2026-09-01",
    updatedAt: "2026-09-02",
  });

  assert.deepEqual(item, {
    _id: id(1),
    label: "Backend Developer (priya-backend)",
    fileName: "priya-backend",
    suggestedRole: "Backend Developer",
    score: 78,
    analysed: true,
    isDefault: true,
    createdAt: "2026-09-01",
    updatedAt: "2026-09-02",
  });
  assert.equal(toLibraryItem({ _id: id(2) }).score, null);
  assert.equal(toLibraryItem({ _id: id(3), isDefault: "true" }).isDefault, false);
});

test("every blank-looking letter or symbol on its own is no name", () => {
  for (const codePoint of [0x115f, 0x1160, 0x3164, 0xffa0, 0x2800]) {
    assert.equal(cleanFileName(`${String.fromCodePoint(codePoint)}.pdf`), "", `U+${codePoint.toString(16).toUpperCase()}`);
  }
});

test("a full-width file name reads the same as its role", () => {
  const fullWidth = Array.from("Backend Developer", (character) =>
    String.fromCodePoint(character === " " ? 0x3000 : character.codePointAt(0) + 0xfee0)
  ).join("");

  assert.equal(resumeLabel({ suggestedRole: "Backend Developer", fileName: fullWidth }), "Backend Developer");
});

test("a name with nothing visible in it is empty, so the label falls back", () => {
  assert.equal(cleanFileName("\u200B.pdf"), "");
  assert.equal(cleanFileName("\u2060\u200E"), "");
  // Hangul fillers are letters and the empty braille pattern is a symbol, but both render blank.
  assert.equal(cleanFileName("\u3164\u3164.pdf"), "");
  assert.equal(cleanFileName("\u2800"), "");
  assert.equal(resumeLabel({ fileName: cleanFileName("\u200B.pdf"), name: "Priya Sharma" }), "Priya Sharma");
});

test("words that differ only in a vowel sign keep both parts of the label", () => {
  assert.equal(
    resumeLabel({ suggestedRole: "\u0915\u093E\u092E", fileName: "\u0915\u092E" }),
    "\u0915\u093E\u092E (\u0915\u092E)"
  );
});
```

- [ ] **Step 2: Make sure the unit test glob covers the resume library**

The `test:unit` script in `backend/package.json` must include `"services/resume/lib/*.test.js"`. It already did on 2026-09-13, and other sessions have added globs since. If it is missing, add that one glob and keep every other glob. Never replace the whole line.

- [ ] **Step 3: Run the test to verify it fails**

Run: `cd backend && node --test services/resume/lib/library.test.js`
Expected: FAIL with `Cannot find module ... lib/library.js`.

- [ ] **Step 4: Write the implementation**

Create `backend/services/resume/lib/library.js`:

```js
/**
 * Pure helpers for the resume library: up to MAX_RESUMES resumes per account,
 * one of them the default that interviews, roadmaps and the builder import use.
 *
 * No mongoose or Redis here, so every rule can be unit tested with `node --test`.
 */

export const MAX_RESUMES = 5;

// Counted in code points. One code point can take two UTF-16 units, and a
// Mongoose `maxlength` counts units, so one on fileName would have to be 240.
const MAX_FILE_NAME = 120;
const OBJECT_ID = /^[0-9a-f]{24}$/i;

/** Far longer than any real file name; keeps normalisation fast on hostile input. */
const MAX_RAW_NAME = 1000;

/** Control characters, and the bidi embedding, override and isolate controls that can reorder a displayed name. */
const UNSAFE_CHARACTERS = /[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu;

/** Whitespace, including NEL (U+0085), which JavaScript's `\s` does not match. */
const WHITESPACE = /[\s\u0085]+/g;

/** A letter, digit, punctuation mark or symbol: without one, a name would render blank. */
const VISIBLE = /[\p{L}\p{N}\p{P}\p{S}]/u;

/** Letters and symbols that still render as blank space: Hangul fillers and the empty braille pattern. */
const BLANK_LOOKING = /[\u115F\u1160\u3164\uFFA0\u2800]/gu;

/** Splits text into characters as users see them: a flag, an emoji sequence, a conjunct. */
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** At most `max` code points, never ending partway through a character as users see it. */
const capLength = (value, max) => {
  let result = "";
  let length = 0;

  for (const { segment } of graphemes.segment(value)) {
    length += Array.from(segment).length;

    if (length > max) break;

    result += segment;
  }

  return result;
};

/** Checked before any query, so a malformed id is a clear 400 rather than a CastError. */
export const isResumeId = (value) => typeof value === "string" && OBJECT_ID.test(value);

/** Resumes stored before the library existed carry no flag, and every one of them was analysed. */
export const isAnalysed = (resume) => resume?.analysed !== false;

const text = (value) => (typeof value === "string" ? value.trim() : "");

/**
 * The uploaded file's name, safe to store and show. Multer is set to decode it
 * as UTF-8 (middleware/multer.js), but what arrives can still carry a path,
 * control characters, or bidi embedding, override and isolate controls (the
 * LRM, RLM and ALM marks stay, because Arabic and Hebrew names can need them).
 * Whitespace becomes single spaces, the name is NFC-normalised (macOS can send
 * it decomposed), a ".pdf" extension is dropped, the length cap never cuts
 * through a visible character, and a name with nothing visible becomes empty.
 */
export const cleanFileName = (value) => {
  if (typeof value !== "string") return "";

  const name = capLength(value.split(/[\\/]/).pop(), MAX_RAW_NAME)
    .replace(WHITESPACE, " ")
    .replace(UNSAFE_CHARACTERS, "")
    // After stripping, so an accent separated from its letter by a removed control still composes.
    .normalize("NFC")
    // Stripping can leave two spaces side by side.
    .replace(/ {2,}/g, " ")
    .trim()
    .replace(/\.pdf$/i, "")
    .trim();

  const capped = capLength(name, MAX_FILE_NAME).trim();

  // Nothing visible left (only zero-width spaces or Hangul fillers, say): no name, so the label falls back.
  return VISIBLE.test(capped.replace(BLANK_LOOKING, "")) ? capped : "";
};

/**
 * Letters, combining marks and digits only, compatibility-normalised and lower
 * case, so "Backend-Developer", "backend developer" and a decomposed or
 * full-width spelling all read the same, while vowel signs still tell words
 * apart. Only compared, never shown.
 */
const squash = (value) => value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");

/**
 * What the picker and match history call a resume. An analysed resume is named
 * by the role it suits plus its file, so two resumes tailored for the same role
 * stay distinguishable (a file already named after the role is not repeated);
 * one that was only uploaded is named by its file.
 */
export const resumeLabel = (resume) => {
  const role = isAnalysed(resume) ? text(resume?.suggestedRole) : "";
  const file = text(resume?.fileName);

  if (role && file && squash(role) !== squash(file)) return `${role} (${file})`;

  return role || file || text(resume?.name) || "Untitled resume";
};

const time = (value) => new Date(value ?? 0).getTime() || 0;

/** Plain string order, which for lowercase hex ids is MongoDB's `_id` order whatever the server's locale. */
const byIdDescending = (a, b) => (String(a._id) < String(b._id)) - (String(a._id) > String(b._id));

/** Newest first; equal times fall back to the id, so the order never depends on the input. */
const byNewest = (a, b) => time(b.updatedAt) - time(a.updatedAt) || byIdDescending(a, b);

/** The newest analysed resume: the default when none is marked, or after the default is deleted. */
export const pickFallbackDefault = (resumes) =>
  (resumes ?? []).filter((resume) => resume && isAnalysed(resume)).sort(byNewest)[0] ?? null;

/**
 * One library entry as the browser sees it: no PDF text, no analysis detail.
 * `isDefault` is the stored flag; `toLibrary` overwrites it so at most one entry is marked.
 */
export const toLibraryItem = (resume) => {
  const analysed = isAnalysed(resume);

  return {
    _id: String(resume._id),
    label: resumeLabel(resume),
    fileName: text(resume.fileName),
    suggestedRole: analysed ? text(resume.suggestedRole) : "",
    score: analysed && Number.isFinite(resume.score) ? resume.score : null,
    analysed,
    isDefault: resume.isDefault === true,
    createdAt: resume.createdAt,
    updatedAt: resume.updatedAt,
  };
};

/** The whole library: exactly one default when any resume is analysed, listed first, then newest. */
export const toLibrary = (resumes) => {
  // Sorted first, so even two stored defaults (the unique index should prevent that) resolve to the newest.
  const list = (resumes ?? []).filter(Boolean).sort(byNewest);
  const defaultResume = list.find((resume) => resume.isDefault === true) ?? pickFallbackDefault(list);
  const defaultId = defaultResume ? String(defaultResume._id) : null;

  return list
    .map((resume) => ({ ...toLibraryItem(resume), isDefault: String(resume._id) === defaultId }))
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
};

/** The full resume as the browser sees it. The raw PDF text (up to 20 KB) stays server-side. */
export const toPublicResume = (resume) => {
  if (!resume) return resume;

  const { extractedText, __v, ...rest } = typeof resume.toObject === "function" ? resume.toObject() : resume;

  return { ...rest, analysed: isAnalysed(rest), label: resumeLabel(rest) };
};
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `cd backend && node --test services/resume/lib/library.test.js`
Expected: PASS, 25 tests.

- [ ] **Step 6: Checkpoint**

Run: `cd backend && npm run test:unit`
Expected: every test passes.

---

### Task 2: Free keyword check (fixed skill dictionary)

**Files:**
- Create: `backend/services/resume/lib/keywords.js`
- Test: `backend/services/resume/lib/keywords.test.js`

How matching works, beyond the dictionary. These rules came out of the Task 2 reviews on 2026-09-13, and each has a test.
- **Longest match wins.** A match inside a longer match belongs to the longer one, so "No-SQL" is not SQL, "Tailwind CSS" is not CSS on its own, and "React JS" is React, not JavaScript. A hyphen in an alias matches only a hyphen, so the phrase "no SQL" stays SQL.
- **Implied skills, resume side only.** `IMPLIES` counts React work as JavaScript, Spark SQL as SQL and Apache Spark, GitHub as Git, and so on.
  - Only skills found through a strong alias imply others.
  - Case-sensitive "=" aliases and everyday-word "~" aliases ("node", "react") don't, so a linked-list "node" or "American Express" can't add JavaScript.
- **Spelling variants.** These still match: version digits ("Python3", "C++17"), a single "+" between skills ("React+Redux"), a space or a hyphen between an alias's words ("machine-learning"), and soft hyphens. Capitals don't make a case-sensitive alias match, so "AMERICAN EXPRESS" is not Express.
- **Known limits**, also stated in the module's header comment:
  - a case-sensitive alias can match a capitalised word at the start of a sentence or inside a name;
  - "node", "react", "angular" and "bootstrap" also match their everyday meanings;
  - C, Go, R and Spring are only found in longer phrases;
  - words hyphenated across a line break are not joined.

Both files contain backslash-u escapes, which tool calls can corrupt. Copy the blocks out of this plan with a script, or copy the scratchpad files the controller provides; don't retype them. Afterwards, check with `grep -nP '[^\x00-\x7F]'` that both files are still ASCII-only.

- [ ] **Step 1: Write the failing test**

Create `backend/services/resume/lib/keywords.test.js`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";

import { IMPLIES, SKILL_NAMES, findSkills, keywordOverlap } from "./keywords.js";

const BACKEND_JOB = "Backend developer: Node.js, Express, MongoDB, Redis, Docker and AWS.";

test("aliases collapse to one canonical skill, in dictionary order", () => {
  assert.deepEqual(findSkills("Built APIs in NodeJS and node.js with MongoDB (mongo)."), ["Node.js", "MongoDB"]);
});

test("whole-word matching keeps look-alike skills apart", () => {
  assert.deepEqual(findSkills("JavaScript, MySQL and GitHub"), ["JavaScript", "MySQL", "GitHub"]);
  assert.deepEqual(findSkills("Java, SQL and Git"), ["Java", "SQL", "Git"]);
  assert.deepEqual(findSkills("C++ and C# developer"), ["C++", "C#"]);
});

test("capitalised aliases only match the proper noun", () => {
  assert.deepEqual(findSkills("Proficient in Excel and Express"), ["Express.js", "Excel"]);
  assert.deepEqual(findSkills("You will excel at helping teams express ideas"), []);
});

test("line breaks and unicode dashes in PDF text do not hide phrases", () => {
  assert.deepEqual(findSkills("Spring\nBoot services with event\u2013driven design"), [
    "Spring Boot",
    "Event-Driven Architecture",
  ]);
});

test("an unrelated resume is flagged when the job names enough skills", () => {
  const result = keywordOverlap(BACKEND_JOB, "Esports content strategist: scripting, hosting, community management.");

  assert.equal(result.fit, "unrelated");
  assert.deepEqual(result.matched, []);
  assert.deepEqual(result.missing, ["Node.js", "Express.js", "MongoDB", "Redis", "AWS", "Docker"]);
  assert.equal(result.coverage, 0);
});

test("overlap is measured against the job's skills", () => {
  const result = keywordOverlap(BACKEND_JOB, "Built REST services in Node.js with MongoDB and Docker.");

  assert.deepEqual(result.matched, ["Node.js", "MongoDB", "Docker"]);
  assert.deepEqual(result.missing, ["Express.js", "Redis", "AWS"]);
  assert.equal(result.coverage, 0.5);
  assert.equal(result.fit, "good");
});

test("a low overlap is not mistaken for an unrelated resume", () => {
  const result = keywordOverlap(BACKEND_JOB, "Wrote Docker files for a college project.");

  assert.equal(result.fit, "low");
  assert.equal(result.coverage, 0.17);
});

test("a job that names too few known skills gives no verdict", () => {
  const result = keywordOverlap("Graphic designer who loves Figma and bold typography.", "Anything at all.");

  assert.equal(result.fit, "unknown");
  assert.deepEqual(result.jdSkills, ["Figma"]);
});

test("empty or non-string input is safe", () => {
  assert.deepEqual(findSkills(null), []);
  assert.equal(keywordOverlap("", "").fit, "unknown");
  assert.equal(keywordOverlap("", "").coverage, null);
});

test("a skill inside a longer skill's name is not counted on its own", () => {
  assert.deepEqual(findSkills("MongoDB or other No-SQL stores"), ["MongoDB", "NoSQL"]);
  assert.deepEqual(findSkills("React and Tailwind CSS"), ["React", "Tailwind CSS"]);
  assert.deepEqual(findSkills("Spark SQL pipelines"), ["Spark SQL"]);
  assert.deepEqual(findSkills("React JS and Node JS"), ["React", "Node.js"]);
});

test("the phrase no SQL is SQL, not NoSQL", () => {
  assert.deepEqual(findSkills("No SQL experience required; we will train you."), ["SQL"]);
});

test("a job's JavaScript, CSS and Git are met by the skills that need them", () => {
  const result = keywordOverlap(
    "Frontend role: JavaScript, CSS, Git and Docker required.",
    "Built apps in React.js with Tailwind CSS, hosted on GitHub."
  );

  assert.deepEqual(result.matched, ["JavaScript", "CSS", "Git"]);
  assert.deepEqual(result.missing, ["Docker"]);
});

test("implied skills only help the resume, never the job", () => {
  const result = keywordOverlap("Backend role: React, Node.js and MongoDB.", "JavaScript developer who uses MongoDB.");

  assert.deepEqual(result.missing, ["React", "Node.js"]);
});

test("a skill found only through an everyday word or a case-sensitive name implies nothing", () => {
  const dsa = keywordOverlap(
    "Node.js backend developer: JavaScript, Express, MongoDB, REST APIs.",
    "C++ and Java. Solved 300+ DSA problems; implemented linked list node insertion and BST node deletion."
  );

  assert.deepEqual(dsa.matched, ["Node.js"]);
  assert.equal(dsa.fit, "low");

  const amex = keywordOverlap(
    "Backend developer: JavaScript, Node.js, MongoDB and Docker.",
    "Data analyst intern at American Express. Python and SQL reporting."
  );

  assert.deepEqual(amex.matched, []);
  assert.equal(amex.fit, "unrelated");
});

test("React JS in a job is met by React.js in a resume", () => {
  const result = keywordOverlap("Skills: React JS, Node JS, MongoDB", "React.js, Node.js and MongoDB");

  assert.deepEqual(result.missing, []);
  assert.equal(result.coverage, 1);
});

test("Spark SQL on a resume counts as Apache Spark and SQL", () => {
  const result = keywordOverlap("Data engineer: SQL, Python and Apache Spark.", "Python developer: PySpark and Spark SQL pipelines.");

  assert.deepEqual(result.missing, []);
});

test("version numbers, plus signs and hyphens between words do not hide a skill", () => {
  assert.deepEqual(findSkills("Python3, Java8, C++17 and Vue3"), ["Python", "Java", "C++", "Vue.js"]);
  assert.deepEqual(findSkills("React+Redux and HTML+CSS"), ["HTML", "CSS", "React", "Redux"]);
  assert.deepEqual(findSkills("machine-learning and unit-testing"), ["Unit Testing", "Machine Learning"]);
  assert.deepEqual(findSkills("Embedded C++ firmware"), ["C++"]);
});

test("soft hyphens are ignored, VB.NET is .NET, and capitalised acronyms are not product names", () => {
  assert.deepEqual(findSkills(`Java${String.fromCodePoint(0xad)}Script and VB.NET`), ["JavaScript", ".NET"]);
  assert.deepEqual(findSkills("Knowledge of SWIFT MT103 messages at AMERICAN EXPRESS"), []);
});

test("work authorization is not a skill", () => {
  assert.deepEqual(findSkills("Valid work authorization is required."), []);
});

test("every implied skill is a skill the dictionary knows, and the implications cannot be changed", () => {
  for (const [skill, implied] of Object.entries(IMPLIES)) {
    assert.ok(SKILL_NAMES.includes(skill), `${skill} is not in the dictionary`);
    assert.ok(Object.isFrozen(implied), `${skill}'s implications can be changed`);

    for (const name of implied) {
      assert.ok(SKILL_NAMES.includes(name), `${skill} implies ${name}, which is not in the dictionary`);
    }
  }
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd backend && node --test services/resume/lib/keywords.test.js`
Expected: FAIL with `Cannot find module ... lib/keywords.js`.

- [ ] **Step 3: Write the implementation**

Create `backend/services/resume/lib/keywords.js`:

```js
/**
 * Hard-skill keywords, found with a fixed dictionary instead of a model call.
 *
 * Powers the free keyword check on the JD Match page: instant, free, and the
 * same answer every time for the same text. Each entry is
 * [canonical name, ...aliases]. Aliases match whole words, so "Java" never
 * matches inside "JavaScript" and "SQL" never inside "MySQL". An alias that
 * starts with "=" is case-sensitive, for words that are also ordinary English
 * ("Excel" the product, not "excel at"). One that starts with "~" is an
 * everyday word ("node", "react"). Soft skills are left out on purpose: they
 * are too vague to match reliably and say little about fit.
 *
 * Known limits. They only affect this free check, never the paid match:
 * - a case-sensitive alias still matches a capitalised word at the start of a
 *   sentence or inside a name ("Excel in a fast-paced role", "American Express");
 * - "node", "react", "angular" and "bootstrap" also match their everyday meanings;
 * - C, Go, R and Spring are only found in longer phrases ("C programming", "Spring Boot");
 * - a word hyphenated across a line break is not joined back together.
 * A skill found only through "=" or "~" aliases never implies another skill.
 */

const SKILLS = [
  // Languages
  ["JavaScript", "javascript", "js", "es6", "ecmascript"],
  ["TypeScript", "typescript"],
  ["Python", "python"],
  ["Java", "java", "core java"],
  ["C++", "c++", "cpp", "c/c++"],
  ["C", "c programming", "c language", "embedded c", "c/c++"],
  ["C#", "c#", "csharp", "c sharp"],
  ["Go", "golang", "go lang", "go programming"],
  ["Rust", "=Rust"],
  ["Kotlin", "kotlin"],
  ["Swift", "=Swift", "swiftui"],
  ["Dart", "=Dart"],
  ["PHP", "php"],
  ["Ruby", "=Ruby", "ruby on rails"],
  ["Scala", "=Scala"],
  ["R", "r programming", "r language", "rstudio"],
  ["Elixir", "elixir"],
  ["SQL", "sql", "pl/sql", "t-sql"],
  ["Bash", "bash", "shell scripting", "shell script"],
  // Frontend
  ["HTML", "html", "html5"],
  ["CSS", "css", "css3"],
  ["React", "~react", "react.js", "reactjs", "react js"],
  ["Next.js", "next.js", "nextjs", "next js"],
  ["Angular", "~angular", "angularjs"],
  ["Vue.js", "vue", "vue.js", "vuejs", "vue js"],
  ["Svelte", "svelte", "sveltekit"],
  ["Redux", "redux", "redux toolkit"],
  ["Tailwind CSS", "tailwind", "tailwindcss", "tailwind css"],
  ["Bootstrap", "~bootstrap"],
  ["Sass", "sass", "scss"],
  ["jQuery", "jquery"],
  ["Webpack", "webpack"],
  ["Vite", "vite"],
  // Backend
  ["Node.js", "node.js", "nodejs", "node js", "~node"],
  ["Express.js", "=Express", "express.js", "expressjs", "express js"],
  ["NestJS", "nestjs", "nest.js", "nest js"],
  ["Django", "django"],
  ["Flask", "=Flask"],
  ["FastAPI", "fastapi"],
  ["Spring Boot", "spring boot", "springboot"],
  ["Spring", "spring framework", "spring mvc"],
  ["Hibernate", "hibernate"],
  [".NET", ".net", "dotnet", "asp.net", ".net core", "vb.net"],
  ["Laravel", "laravel"],
  ["Ruby on Rails", "ruby on rails"],
  ["Phoenix", "=Phoenix", "phoenix framework", "liveview"],
  ["REST APIs", "rest api", "rest apis", "restful", "restful api", "restful apis", "rest-api", "rest services"],
  ["GraphQL", "graphql"],
  ["gRPC", "grpc"],
  ["WebSockets", "websocket", "websockets", "web sockets", "socket.io"],
  ["Microservices", "microservices", "microservice", "micro-services"],
  ["Authentication", "authentication"],
  ["Authorization", "rbac", "role based access control"],
  ["OAuth", "oauth", "oauth2", "oauth 2.0"],
  ["JWT", "jwt", "json web token", "json web tokens"],
  ["API Security", "api security"],
  ["Message Queues", "message queue", "message queues", "message broker", "message brokers"],
  ["Kafka", "kafka", "apache kafka"],
  ["RabbitMQ", "rabbitmq"],
  ["Caching", "caching"],
  ["System Design", "system design", "systems design", "low level design", "high level design"],
  ["Distributed Systems", "distributed systems", "distributed system"],
  ["Event-Driven Architecture", "event-driven", "event driven"],
  ["Design Patterns", "design patterns"],
  ["Serverless", "serverless"],
  // Data stores
  ["MongoDB", "mongodb", "mongo db", "mongo"],
  ["Mongoose", "mongoose"],
  ["MySQL", "mysql"],
  ["PostgreSQL", "postgresql", "postgres"],
  ["SQLite", "sqlite"],
  ["NoSQL", "nosql", "no-sql"],
  ["Redis", "redis"],
  ["Elasticsearch", "elasticsearch", "elastic search"],
  ["DynamoDB", "dynamodb"],
  ["Firebase", "firebase", "firestore"],
  ["Supabase", "supabase"],
  ["Prisma", "prisma"],
  ["Sequelize", "sequelize"],
  ["Ecto", "ecto"],
  // Cloud and DevOps
  ["AWS", "aws", "amazon web services", "ec2", "amazon s3"],
  ["Azure", "azure", "microsoft azure"],
  ["Google Cloud", "gcp", "google cloud", "google cloud platform"],
  ["Docker", "docker", "dockerfile", "docker compose"],
  ["Kubernetes", "kubernetes", "k8s"],
  ["Terraform", "terraform"],
  ["Ansible", "ansible"],
  ["Jenkins", "jenkins"],
  ["GitHub Actions", "github actions"],
  ["CI/CD", "ci/cd", "ci cd", "continuous integration", "continuous delivery", "continuous deployment"],
  ["Nginx", "nginx"],
  ["Linux", "linux", "ubuntu", "unix"],
  ["Load Balancing", "load balancing", "load balancer", "load balancers"],
  ["Prometheus", "prometheus"],
  ["Grafana", "grafana"],
  ["OpenTelemetry", "opentelemetry"],
  // Tools and practices
  ["Git", "git"],
  ["GitHub", "github"],
  ["GitLab", "gitlab"],
  ["Bitbucket", "bitbucket"],
  ["Jira", "jira"],
  ["Postman", "=Postman"],
  ["Figma", "figma"],
  ["Agile", "=Agile", "agile methodology", "agile methodologies"],
  ["Scrum", "scrum"],
  ["Unit Testing", "unit testing", "unit tests", "unit test", "tdd", "test-driven development", "test driven development"],
  ["Test Automation", "test automation", "automated testing", "automation testing", "testing frameworks"],
  ["Jest", "=Jest"],
  ["Mocha", "=Mocha"],
  ["Cypress", "cypress"],
  ["Playwright", "playwright"],
  ["Selenium", "selenium"],
  ["JUnit", "junit"],
  ["PyTest", "pytest"],
  // Computer science fundamentals
  ["Data Structures", "data structures", "data structure", "dsa"],
  ["Algorithms", "algorithms", "algorithm", "dsa"],
  ["OOP", "oop", "oops", "object oriented programming", "object-oriented programming", "object oriented design"],
  ["DBMS", "dbms", "database management systems", "database management system"],
  ["Operating Systems", "operating systems", "operating system"],
  ["Computer Networks", "computer networks", "computer networking"],
  // Data and AI
  ["Machine Learning", "machine learning", "ml"],
  ["Deep Learning", "deep learning"],
  ["NLP", "nlp", "natural language processing"],
  ["Computer Vision", "computer vision", "opencv"],
  ["Generative AI", "generative ai", "genai", "gen ai", "llm", "llms", "large language models"],
  ["LangChain", "langchain"],
  ["TensorFlow", "tensorflow"],
  ["PyTorch", "pytorch"],
  ["Keras", "keras"],
  ["scikit-learn", "scikit-learn", "sklearn", "scikit learn"],
  ["Pandas", "pandas"],
  ["NumPy", "numpy"],
  ["Jupyter", "jupyter"],
  ["Data Analysis", "data analysis", "data analytics"],
  ["Data Visualization", "data visualization", "data visualisation"],
  ["Statistics", "statistics", "statistical analysis"],
  ["Power BI", "power bi", "powerbi"],
  ["Tableau", "tableau"],
  ["Excel", "=Excel", "ms excel", "microsoft excel", "advanced excel"],
  ["Apache Spark", "=Spark", "pyspark", "apache spark"],
  ["Spark SQL", "spark sql"],
  ["Airflow", "=Airflow", "apache airflow"],
  ["ETL", "etl", "elt"],
  // Mobile
  ["React Native", "react native"],
  ["Flutter", "flutter"],
  ["Android", "android"],
  ["iOS", "ios"],
  // Security
  ["OWASP", "owasp"],
  ["Cybersecurity", "cybersecurity", "cyber security", "information security"],
];

/** Every canonical skill name, in dictionary order. */
export const SKILL_NAMES = Object.freeze(SKILLS.map(([skill]) => skill));

/**
 * Skills a resume shows by implication: React work is JavaScript work. Only
 * the resume side uses them, so a React resume meets a job that asks for
 * JavaScript, but a JavaScript resume does not meet a job that asks for React.
 * Frozen, lists included, so no importer can change matching for everyone.
 */
export const IMPLIES = Object.freeze(
  Object.fromEntries(
    Object.entries({
      TypeScript: ["JavaScript"],
      React: ["JavaScript"],
      "Next.js": ["React"],
      "Vue.js": ["JavaScript"],
      Angular: ["JavaScript"],
      Svelte: ["JavaScript"],
      Redux: ["JavaScript"],
      jQuery: ["JavaScript"],
      "Node.js": ["JavaScript"],
      "Express.js": ["Node.js"],
      NestJS: ["Node.js", "TypeScript"],
      "React Native": ["React"],
      "Tailwind CSS": ["CSS"],
      Bootstrap: ["CSS"],
      Sass: ["CSS"],
      "Spring Boot": ["Spring"],
      Spring: ["Java"],
      Hibernate: ["Java"],
      JUnit: ["Java"],
      Django: ["Python"],
      Flask: ["Python"],
      FastAPI: ["Python"],
      Pandas: ["Python"],
      NumPy: ["Python"],
      PyTest: ["Python"],
      "scikit-learn": ["Python", "Machine Learning"],
      "Deep Learning": ["Machine Learning"],
      TensorFlow: ["Python", "Deep Learning"],
      PyTorch: ["Python", "Deep Learning"],
      Keras: ["Python", "Deep Learning"],
      "Spark SQL": ["Apache Spark", "SQL"],
      Laravel: ["PHP"],
      "Ruby on Rails": ["Ruby"],
      Phoenix: ["Elixir"],
      Ecto: ["Elixir"],
      Mongoose: ["MongoDB"],
      MySQL: ["SQL"],
      PostgreSQL: ["SQL"],
      SQLite: ["SQL"],
      GitHub: ["Git"],
      GitLab: ["Git"],
      Bitbucket: ["Git"],
      "GitHub Actions": ["GitHub", "CI/CD"],
      Jenkins: ["CI/CD"],
      Flutter: ["Dart"],
    }).map(([skill, implied]) => [skill, Object.freeze(implied)])
  )
);

/** Fewer recognised skills than this in a job description is too little to judge fit. */
export const MIN_JD_SKILLS = 3;

/** Below this share of the job's skills the overlap is "low" rather than "good". */
const GOOD_COVERAGE = 0.34;

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Where an alias may start and end. Before it: not a letter, digit, "#" or
 * ".", so "node.js" never yields "js". After it: not a letter or "#"; a single
 * "+" is fine ("React+Redux") but "++" is not, so "embedded c" never matches
 * inside "embedded c++"; digits are fine unless a word carries on after them,
 * so "Python3" and "C++17" count.
 */
const BEFORE = "(?<![a-zA-Z0-9#.])";
const AFTER = "(?![a-zA-Z#]|\\+\\+|[0-9]+[a-zA-Z])";

/**
 * One regex per distinct spelling. A space in an alias also matches a hyphen,
 * so "machine learning" finds "machine-learning"; a hyphen matches only a
 * hyphen, so "no-sql" never finds the phrase "no SQL". "=" and "~" aliases are
 * weak: they still count as the skill, but see `scan`.
 */
const matchersFor = (aliases) => {
  const matchers = new Map();

  for (const alias of aliases) {
    const caseSensitive = alias.startsWith("=");
    const weak = caseSensitive || alias.startsWith("~");
    const word = weak ? alias.slice(1) : alias;
    const source = `${BEFORE}${escapeRegExp(word).replace(/ /g, "[ -]")}${AFTER}`;

    matchers.set(`${caseSensitive}:${weak}:${source}`, { caseSensitive, weak, pattern: new RegExp(source, "g") });
  }

  return [...matchers.values()];
};

const MATCHERS = SKILLS.map(([skill, ...aliases]) => ({ skill, matchers: matchersFor(aliases) }));

/** Collapse whitespace, unify dashes and drop soft hyphens, so PDF line breaks and typography do not hide a phrase. */
const normalise = (value) =>
  typeof value === "string"
    ? value.replace(/\xAD/g, "").replace(/[\u2010-\u2015]/g, "-").replace(/\s+/g, " ").trim()
    : "";

/** Lower case that keeps every character's length, so positions found in either text line up. */
const lowerSameLength = (text) =>
  Array.from(text, (character) => {
    const lower = character.toLowerCase();
    return lower.length === character.length ? lower : character;
  }).join("");

/**
 * The skills in the text, as a map from dictionary position to whether any of
 * the skill's matches came through a strong alias. A match inside a longer
 * match belongs to the longer one: "NoSQL" is not SQL, "Tailwind CSS" is not
 * CSS on its own, and "React JS" is React, not JavaScript.
 */
const scan = (value) => {
  const original = normalise(value);
  const found = [];

  if (!original) return new Map();

  const lower = lowerSameLength(original);

  MATCHERS.forEach(({ matchers }, order) => {
    for (const { caseSensitive, weak, pattern } of matchers) {
      for (const match of (caseSensitive ? original : lower).matchAll(pattern)) {
        found.push({ order, weak, start: match.index, end: match.index + match[0].length });
      }
    }
  });

  // By start, and longest first among matches that start together, so any match
  // that contains another has been seen before it. One pass then finds every
  // match inside a longer one; identical spans (an alias shared by two skills) all stay.
  found.sort((a, b) => a.start - b.start || b.end - a.end);

  const skills = new Map();
  let furthestEnd = -1;
  let furthestEndStart = -1;

  for (const match of found) {
    const inside = furthestEnd > match.end || (furthestEnd === match.end && furthestEndStart < match.start);

    if (!inside) skills.set(match.order, skills.get(match.order) === true || !match.weak);

    if (match.end > furthestEnd) {
      furthestEnd = match.end;
      furthestEndStart = match.start;
    }
  }

  return skills;
};

const namesOf = (orders) => [...orders].sort((a, b) => a - b).map((order) => MATCHERS[order].skill);

/** Canonical skill names found in the text, in dictionary order, each once. */
export const findSkills = (value) => namesOf(scan(value).keys());

/** The skills plus everything they imply, following chains such as Next.js, then React, then JavaScript. */
const withImplied = (skills) => {
  const all = new Set(skills);
  const queue = [...skills];

  while (queue.length) {
    for (const implied of IMPLIES[queue.pop()] ?? []) {
      if (!all.has(implied)) {
        all.add(implied);
        queue.push(implied);
      }
    }
  }

  return all;
};

const fitOf = (jdSkillCount, matchedCount, coverage) => {
  if (jdSkillCount < MIN_JD_SKILLS) return "unknown";
  if (matchedCount === 0) return "unrelated";
  return coverage < GOOD_COVERAGE ? "low" : "good";
};

/**
 * How many of the job's skills the resume shows, directly or by implication.
 * Only skills the resume shows through a strong alias imply others, so a
 * linked-list "node" or "American Express" can't add JavaScript.
 *
 * `fit` is "unknown" when the job names too few dictionary skills (a design or
 * sales role, say), "unrelated" when none of them appear, then "low" or "good".
 */
export const keywordOverlap = (jobDescription, resumeText) => {
  const jdSkills = findSkills(jobDescription);
  const resume = scan(resumeText);
  const strong = namesOf([...resume].filter(([, isStrong]) => isStrong).map(([order]) => order));
  const resumeSkills = new Set([...namesOf(resume.keys()), ...withImplied(strong)]);

  const matched = jdSkills.filter((skill) => resumeSkills.has(skill));
  const missing = jdSkills.filter((skill) => !resumeSkills.has(skill));
  const coverage = jdSkills.length ? Math.round((matched.length / jdSkills.length) * 100) / 100 : null;

  return { jdSkills, matched, missing, coverage, fit: fitOf(jdSkills.length, matched.length, coverage) };
};
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd backend && node --test services/resume/lib/keywords.test.js`
Expected: PASS, 20 tests.

- [ ] **Step 5: Checkpoint**

Run: `cd backend && npm run test:unit`
Expected: every test passes.

---

### Task 3: Resume model, index migration and boot warning

**Files:**
- Modify: `backend/services/resume/models/resume.model.js` (whole file, rebased on the scorer upgrade's model)
- Create: `backend/scripts/migrate-resume-library.mjs`
- Test: `backend/scripts/migrate-resume-library.test.mjs`
- Modify: `backend/services/resume/config/db.js`
- Modify: `backend/services/resume/index.js` (the `./config/db.js` import and `await connectDB();`)

This task is mostly database plumbing. The migration run below and the end-to-end suite in Task 8 verify it. The one pure piece, the migration's copy of the upload's text fingerprint, gets a unit test.

Re-read `backend/services/resume/models/resume.model.js` before replacing it. The block below matches the version with `report` and `reportUpgradeStartedAt` (checked 2026-09-13), so keep any field added since.

- [ ] **Step 1: Replace the resume model**

Replace the whole of `backend/services/resume/models/resume.model.js` with:

```js
import mongoose from "mongoose";

/**
 * One resume in a user's library.
 *
 * An account keeps up to MAX_RESUMES (lib/library.js). `isDefault` marks the
 * one interviews, roadmaps and the builder import use. A resume uploaded
 * without analysis (the free JD Match upload) has only its text and file name
 * until the user pays for the analysis.
 */
const resumeSchema = new mongoose.Schema({
    // Not unique any more: an account holds several resumes. Databases created
    // before the library still carry a unique userId_1 index until
    // backend/scripts/migrate-resume-library.mjs drops it.
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },

    // The uploaded file's name without its extension, shown in the picker.
    fileName: {
      type: String,
      default: "",
      trim: true,
    },

    // Resumes stored before the library have no value here. The code reads a
    // missing flag as true (lib/library.js), and the migration backfills it.
    analysed: {
      type: Boolean,
      default: true,
    },

    isDefault: {
      type: Boolean,
      default: false,
    },

    extractedText: {
      type: String,
      required: true,
    },

    score: {
      type: Number,
      default: 0,
    },

    summary: {
      type: String,
      default: "",
    },

    name: {
      type: String,
      default: "",
    },

    email: {
      type: String,
      default: "",
    },

    phone: {
      type: String,
      default: "",
    },

    education: {
      type: [String],
      default: [],
    },

    skills: {
      type: [String],
      default: [],
    },

    projects: {
      type: [String],
      default: [],
    },

    experience: {
      type: [String],
      default: [],
    },

    strengths: {
      type: [String],
      default: [],
    },

    weaknesses: {
      type: [String],
      default: [],
    },

    missingSkills: {
      type: [String],
      default: [],
    },

    suggestedRole: {
      type: String,
      default: "",
    },

    recommendations: {
      type: [String],
      default: [],
    },

    // The full marking-scheme report for the latest analysis (analysis/analyse.js).
    // The flat fields above are derived from it for interview, roadmap and the builder.
    report: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    // Claims the one free re-score of a pre-marking-scheme analysis, so parallel
    // requests can't each start an analysis (see upgradeReport).
    reportUpgradeStartedAt: {
      type: Date,
      default: null,
    },

    // sha256 of the text with whitespace collapsed (`fingerprint` in analysis/analyse.js).
    // Finds the same PDF uploaded again, and the saved analyses of this text.
    fileHash: {
      type: String,
      default: "",
    },

    // What reading the PDF found: { pageCount, links, truncated }. Kept so a resume
    // added without analysis can be analysed later with the same facts.
    pdfMeta: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
},{timestamps:true})

// Listing a library, newest first.
resumeSchema.index({ userId: 1, updatedAt: -1 })

// The same PDF uploaded again updates its entry instead of adding a copy.
resumeSchema.index({ userId: 1, fileHash: 1 })

// At most one default resume per account, enforced by the database.
resumeSchema.index(
  { userId: 1, isDefault: 1 },
  { unique: true, partialFilterExpression: { isDefault: true }, name: "one_default_resume_per_user" }
)

const Resume = mongoose.model("Resume" , resumeSchema)

export default Resume
```

- [ ] **Step 2: Create the migration script**

Create `backend/scripts/migrate-resume-library.mjs`:

```js
/**
 * One-off migration to the resume library (several resumes per account).
 *
 *   cd backend && node scripts/migrate-resume-library.mjs
 *
 * Run it once the resume service with the library code is deployed: the old
 * upload code relies on the unique index this drops. Idempotent, so safe to
 * run again. It
 *   1. creates the library's indexes (the ones resume.model.js declares), so
 *      lookups by user stay indexed even before a resume process has booted
 *      with the new model;
 *   2. drops the old unique `userId_1` index, which allowed one resume per user;
 *   3. marks every resume stored before the library as analysed (all of them were);
 *   4. stores each resume's text fingerprint, which uploads use to recognise the
 *      same PDF, and corrects any that no longer matches the stored text;
 *   5. gives each user without a default their newest analysed resume as the default.
 *
 * Step 4 reads every resume's text once per run. The end-to-end suite runs the
 * migration automatically before its tests.
 */

import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";

import { loadBackendEnv } from "./load-env.mjs";

const DUPLICATE_KEY = 11000;

/** The indexes resume.model.js declares, with the same keys, options and names, so mongoose treats them as its own. */
const LIBRARY_INDEXES = [
  { key: { userId: 1, updatedAt: -1 } },
  { key: { userId: 1, fileHash: 1 } },
  {
    key: { userId: 1, isDefault: 1 },
    unique: true,
    partialFilterExpression: { isDefault: true },
    name: "one_default_resume_per_user",
  },
];

/**
 * A copy of `fingerprint` in services/resume/analysis/analyse.js. That module
 * loads the model agents, which a migration should not. The unit test
 * migrate-resume-library.test.mjs fails if the two ever disagree.
 */
export const textFingerprint = (text) =>
  crypto.createHash("sha256").update(String(text ?? "").replace(/\s+/g, " ").trim()).digest("hex");

export const migrateResumeLibrary = async (db, { log = console.log } = {}) => {
  const resumes = db.collection("resumes");
  const summary = { droppedUniqueIndex: false, markedAnalysed: 0, hashesSet: 0, defaultsSet: 0 };

  // Before the old index goes, so no lookup by user is ever unindexed. On a
  // brand-new database this also creates the collection.
  await resumes.createIndexes(LIBRARY_INDEXES);

  const indexes = await resumes.indexes();

  if (indexes.some((index) => index.name === "userId_1" && index.unique)) {
    await resumes.dropIndex("userId_1");
    summary.droppedUniqueIndex = true;
  }

  const analysed = await resumes.updateMany({ analysed: { $exists: false } }, { $set: { analysed: true } });
  summary.markedAnalysed = analysed.modifiedCount;

  // Every stored fingerprint must describe the stored text, including one written before this ran.
  const stored = resumes.find({ extractedText: { $type: "string" } }).project({ extractedText: 1, fileHash: 1 });

  for await (const resume of stored) {
    const fileHash = textFingerprint(resume.extractedText);

    if (resume.fileHash !== fileHash) {
      await resumes.updateOne({ _id: resume._id }, { $set: { fileHash } });
      summary.hashesSet += 1;
    }
  }

  // One pass per user: whether an analysed resume is already the default, and
  // the newest analysed one, in the service's order (newest update, then newest id).
  const withoutDefault = resumes.aggregate(
    [
      { $match: { analysed: true } },
      { $sort: { userId: 1, updatedAt: -1, _id: -1 } },
      { $group: { _id: "$userId", hasDefault: { $max: "$isDefault" }, resumeId: { $first: "$_id" } } },
      { $match: { hasDefault: { $ne: true } } },
    ],
    { allowDiskUse: true }
  );

  for await (const { resumeId } of withoutDefault) {
    try {
      const result = await resumes.updateOne({ _id: resumeId }, { $set: { isDefault: true } });
      summary.defaultsSet += result.modifiedCount;
    } catch (error) {
      // The service chose a default for this user while the migration ran; that choice stands.
      if (error?.code !== DUPLICATE_KEY) throw error;
    }
  }

  // Everything else is explicitly not the default.
  await resumes.updateMany({ isDefault: { $exists: false } }, { $set: { isDefault: false } });

  log(`[migrate-resume-library] ${JSON.stringify(summary)}`);

  return summary;
};

/** True when this file was started with `node`, false when the e2e suite imports it. */
const isMain = () => {
  const entry = process.argv[1];

  if (!entry) return false;

  const self = fileURLToPath(import.meta.url);
  const started = path.resolve(entry);

  return process.platform === "win32" ? self.toLowerCase() === started.toLowerCase() : self === started;
};

if (isMain()) {
  loadBackendEnv();

  await mongoose.connect(process.env.MONGODB_URL, { serverSelectionTimeoutMS: 10_000 });

  try {
    await migrateResumeLibrary(mongoose.connection.db);
  } finally {
    await mongoose.disconnect();
  }
}
```

Create `backend/scripts/migrate-resume-library.test.mjs`. `npm run test:unit` already includes `scripts/*.test.mjs`.

```js
import { test } from "node:test";
import assert from "node:assert/strict";

import { fingerprint } from "../services/resume/analysis/analyse.js";
import { textFingerprint } from "./migrate-resume-library.mjs";

// Built from code points, so this file stays ASCII-only.
const ACCENTED = `r${String.fromCodePoint(0xe9)}sum${String.fromCodePoint(0xe9)}`;
const NO_BREAK_SPACE = String.fromCodePoint(0xa0);

test("the migration fingerprints resume text exactly like uploads do", () => {
  for (const text of ["", "Priya Sharma\n\nNode.js  developer", "  a\tb  ", `${ACCENTED}${NO_BREAK_SPACE}done`, null]) {
    assert.equal(textFingerprint(text), fingerprint(text));
  }
});
```

Run: `cd backend && node --test scripts/migrate-resume-library.test.mjs`
Expected: PASS, 1 test. The file must stay ASCII-only: `grep -nP '[^\x00-\x7F]' scripts/migrate-resume-library.test.mjs` prints nothing.

- [ ] **Step 3: Warn at boot when the migration has not run**

Replace the whole of `backend/services/resume/config/db.js` with the version below. It keeps the three existing exports and adds the warning, which ignores only a missing collection and reports any other error:

```js
import mongoose from "mongoose";
import { env } from "../../../shared/env.js";

/** MongoDB's error code for a collection that does not exist yet. */
const NAMESPACE_NOT_FOUND = 26;

export const connectDB = async () => {
  await mongoose.connect(env("MONGODB_URL"), { serverSelectionTimeoutMS: 10000 });
  console.log("[resume] mongodb connected");
};

export const disconnectDB = () => mongoose.connection.close();

export const dbHealthy = () => mongoose.connection.readyState === 1;

/**
 * Several resumes per account need the old one-resume-per-user index gone.
 * Logs loudly instead of refusing to boot: everything except adding a second
 * resume still works, and the fix is one command.
 */
export const warnIfResumeLibraryNotMigrated = async () => {
  try {
    const indexes = await mongoose.connection.db.collection("resumes").indexes();

    if (indexes.some((index) => index.name === "userId_1" && index.unique)) {
      console.error(
        "[resume] the resumes collection still has the unique userId_1 index, so a second resume per account " +
          "will be refused. Run once: cd backend && node scripts/migrate-resume-library.mjs"
      );
    }
  } catch (error) {
    // A brand-new database has no resumes collection yet: nothing to migrate.
    if (error?.code !== NAMESPACE_NOT_FOUND) {
      console.warn(`[resume] could not check whether the resume library migration has run: ${error.message}`);
    }
  }
};
```

In `backend/services/resume/index.js`, change the db import to the line below. Re-read the file first, because the builder session also edits it.

```js
import { connectDB, dbHealthy, disconnectDB, warnIfResumeLibraryNotMigrated } from "./config/db.js";
```

and change `await connectDB();` to:

```js
await connectDB();
await warnIfResumeLibraryNotMigrated();
```

- [ ] **Step 4: Check syntax**

Run: `cd backend && node --check scripts/migrate-resume-library.mjs && node --check services/resume/config/db.js && node --check services/resume/models/resume.model.js && node --check services/resume/index.js`
Expected: no output, exit code 0.

- [ ] **Step 5: Don't run the migration yet**

The current upload code relies on the unique `userId_1` index to stop two uploads creating two resumes, so the index must stay until Task 5's controllers are in place. Task 5 ends by running the migration.

Deploying this model before then is safe. At boot, mongoose adds the three new indexes and leaves `userId_1` alone, and the boot check logs that the migration hasn't run.

- [ ] **Step 6: Checkpoint**

Run: `cd backend && npm run test:unit`
Expected: every test passes.

---

### Task 4: One module for the library's database rules

**Files:**
- Create: `backend/services/resume/lib/resumeStore.js`
- Modify: `backend/services/resume/middleware/multer.js`

Covered by the "Resume library" end-to-end suite in Task 8 (the rules need a real database).

- [ ] **Step 1: Create the store**

Create `backend/services/resume/lib/resumeStore.js`:

```js
/**
 * Database rules for the resume library, shared by the upload, library and JD
 * match controllers, so "which resume is the default" is decided in one place.
 */

import { cacheDel } from "../../../shared/redis/redis.js";
import { conflict, notFound } from "../../../shared/http/http.js";
import BuilderProfile from "../models/builderProfile.model.js";
import Resume from "../models/resume.model.js";
import ResumeAnalysis from "../models/resumeAnalysis.model.js";
import { MAX_RESUMES, pickFallbackDefault } from "./library.js";

/** The default resume is cached under the user, as it was when there was only one. */
export const resumeCacheKey = (userId) => `resume:${userId}`;

export const forgetCachedDefault = (userId) => cacheDel(resumeCacheKey(userId));

/** Refuse before reading the PDF or charging anything when the library is full. */
export const assertLibraryHasRoom = async (userId) => {
  const count = await Resume.countDocuments({ userId });

  if (count >= MAX_RESUMES) {
    throw conflict(
      `You can keep up to ${MAX_RESUMES} resumes. Delete one in the Resume Scorer, then try again.`,
      "RESUME_LIMIT"
    );
  }
};

/**
 * Save a new resume. A duplicate-key error on `userId` alone means the
 * database still has the old one-resume-per-user index (the migration has not
 * run), which deserves a clearer answer than a generic 409.
 */
export const createResume = async (fields) => {
  try {
    return await Resume.create(fields);
  } catch (error) {
    const keys = Object.keys(error?.keyPattern ?? {});

    if (error?.code === 11000 && keys.length === 1 && keys[0] === "userId") {
      console.error("[resume] a second resume was refused by the old unique index; run scripts/migrate-resume-library.mjs");
      throw conflict(
        "Keeping more than one resume is not available yet. Please try again later.",
        "RESUME_LIBRARY_NOT_MIGRATED"
      );
    }

    throw error;
  }
};

/**
 * The resume interviews, roadmaps and the builder use: the one marked default,
 * or, for resumes stored before the migration, the newest analysed one.
 */
export const findDefaultResume = async (userId, projection = "-extractedText") =>
  (await Resume.findOne({ userId, isDefault: true }).select(projection).lean()) ??
  (await Resume.findOne({ userId, analysed: { $ne: false } })
    .sort({ updatedAt: -1, _id: -1 })
    .select(projection)
    .lean());

/** One resume, only if it belongs to this user. */
export const findOwnResume = (userId, resumeId, projection = "-extractedText") =>
  Resume.findOne({ _id: resumeId, userId }).select(projection).lean();

/**
 * Options for writes that only move the default flag. Without `timestamps: false`
 * Mongoose stamps `updatedAt`, and switching the default would reorder the library.
 */
const FLAG_WRITE = { timestamps: false };

/**
 * Make one of the user's resumes the default and clear the flag on the others.
 * Checks ownership first, so a wrong id can never leave the user with no default.
 */
export const makeDefault = async (userId, resumeId) => {
  if (!(await Resume.exists({ _id: resumeId, userId }))) {
    throw notFound("Resume not found", "RESUME_NOT_FOUND");
  }

  const switchDefault = async () => {
    await Resume.updateMany(
      { userId, isDefault: true, _id: { $ne: resumeId } },
      { $set: { isDefault: false } },
      FLAG_WRITE
    );
    await Resume.updateOne({ _id: resumeId, userId }, { $set: { isDefault: true } }, FLAG_WRITE);
  };

  try {
    await switchDefault();
  } catch (error) {
    // Two requests switching at once can collide on the one-default index.
    // One retry clears whichever resume the other request has just marked.
    if (error?.code !== 11000) throw error;

    await switchDefault();
  }

  await forgetCachedDefault(userId);
};

/** The user's resume with this text, so the same PDF uploaded twice updates one entry instead of filling the library. */
export const findLibraryResumeByHash = async (userId, fileHash, projection = "-extractedText") =>
  fileHash ? Resume.findOne({ userId, fileHash }).select(projection).lean() : null;

/**
 * Delete one resume together with what was derived from it: its saved score
 * reports (they quote the same personal details) and its builder import. If no
 * default is left, the newest analysed resume takes over.
 */
export const removeResume = async (userId, resumeId) => {
  const deleted = await Resume.findOneAndDelete({ _id: resumeId, userId }).select("_id isDefault fileHash").lean();

  if (!deleted) throw notFound("Resume not found", "RESUME_NOT_FOUND");

  // A second copy of the same text (only possible through a race) keeps the reports.
  if (deleted.fileHash && !(await Resume.exists({ userId, fileHash: deleted.fileHash }))) {
    await ResumeAnalysis.deleteMany({ userId, fileHash: deleted.fileHash });
  }

  await BuilderProfile.deleteMany({ resumeId: deleted._id });

  if (!(await Resume.exists({ userId, isDefault: true }))) {
    const remaining = await Resume.find({ userId }).select("_id analysed updatedAt").lean();
    const next = pickFallbackDefault(remaining);

    if (next) await Resume.updateOne({ _id: next._id, userId }, { $set: { isDefault: true } }, FLAG_WRITE);
  }

  await forgetCachedDefault(userId);

  return deleted;
};
```

- [ ] **Step 2: Decode file names as UTF-8 and share the temp-file cleanup**

In `backend/services/resume/middleware/multer.js`, replace:

```js
export const upload = multer({
  storage,
  fileFilter,
  limits: {
```

with:

```js
export const upload = multer({
  storage,
  fileFilter,
  // Browsers send file names as UTF-8; multer's latin1 default would garble any non-ASCII name.
  defParamCharset: "utf8",
  limits: {
```

Then add below the existing imports:

```js
import { unlink } from "node:fs/promises";
```

and at the end of the file:

```js
/** Remove a temp upload whatever happened to the request. */
export const discardUpload = async (file) => {
  if (!file?.path) return;

  await unlink(file.path).catch((error) => {
    if (error.code !== "ENOENT") {
      console.error(`[resume] could not delete ${file.path}: ${error.message}`);
    }
  });
};
```

- [ ] **Step 3: Checkpoint**

Run: `cd backend && node --check services/resume/lib/resumeStore.js && node --check services/resume/middleware/multer.js && npm run test:unit`
Expected: no syntax errors; every unit test passes.

---

### Task 5: Uploads add to the library; library routes

**Files:**
- Modify: `backend/services/resume/controllers/resume.controller.js` (whole file, rebased on the scorer upgrade's controller)
- Create: `backend/services/resume/controllers/library.controller.js`
- Modify: `backend/services/resume/routes/resume.route.js` (whole file)

Re-read `resume.controller.js` and `resume.route.js` before replacing them. The blocks below match the scorer upgrade's versions as checked on 2026-09-13:
- the controller has `uploadResume` with a local `saveResume`, plus `getResume`, `upgradeReport` and `deleteResume`;
- the routes include `/upgrade-report`.

Keep anything added since then.

What changes compared with the scorer upgrade:
- **`uploadResume`**
  - First looks for a library resume with the same text.
  - A new text needs room in the library, and that is checked before anything is charged.
  - The analysis flow is unchanged: a saved report is reused for free, or `withCoins` wraps `analyseResume`.
  - `saveResume` now updates the matching resume or creates a new one, marks it analysed, and makes it the default.
  - If saving fails, the report just created is deleted.
- **`getResume`** returns the default resume.
- **`upgradeReport`**
  - Takes an optional `resumeId` (the Scorer can show a resume that is not the default) and otherwise uses the default.
  - Refuses a resume that was never analysed.
  - Claims and releases without touching `updatedAt`.
  - Clears the cached default instead of overwriting it.
- **`deleteResume`** removes the default through `removeResume`, which deletes only that resume's saved reports and builder import.
- **Shared helpers:** `toPublicResume` now comes from `lib/library.js`, and temp-file cleanup from `discardUpload`.

- [ ] **Step 1: Replace the upload controller**

Replace the whole of `backend/services/resume/controllers/resume.controller.js` with:

```js
// Upload flow: pdf -> temp file -> text, pages and links -> the library resume
// with the same text, or room for a new one -> saved report for the same text
// and target role (free) or charge coins -> checks + two model calls -> marks
// -> mongo (history + library resume, which becomes the default) -> redis
// cache -> temp file deleted (always, even on failure).

import { cacheGet, cacheSet } from "../../../shared/redis/redis.js";
import { asyncHandler, badRequest, conflict, notFound, requireUserId } from "../../../shared/http/http.js";
import { withCoins } from "../../../shared/coins.js";
import { analyseResume, fingerprint, legacyFields, normaliseRole, roleKey } from "../analysis/analyse.js";
import { RUBRIC_VERSION } from "../analysis/marks.js";
import extractPdf, { MAX_CHARS as MAX_STORED_TEXT } from "../config/pdf.js";
import { cleanFileName, isAnalysed, isResumeId, toPublicResume } from "../lib/library.js";
import {
  assertLibraryHasRoom,
  createResume,
  findDefaultResume,
  findLibraryResumeByHash,
  findOwnResume,
  forgetCachedDefault,
  makeDefault,
  removeResume,
  resumeCacheKey,
} from "../lib/resumeStore.js";
import { discardUpload } from "../middleware/multer.js";
import Resume from "../models/resume.model.js";
import ResumeAnalysis from "../models/resumeAnalysis.model.js";

const CACHE_TTL_SECONDS = 60 * 60 * 24;

/** Writes that only claim or release the free re-score, so they don't reorder the library. */
const CLAIM_WRITE = { timestamps: false };

export const uploadResume = asyncHandler(async (req, res) => {
  // Declared outside the try so the cleanup path can always see it. Previously
  // `const file = req.file` lived inside the try, and the catch block that
  // referenced it threw a ReferenceError on every failed upload.
  const file = req.file;

  try {
    const userId = requireUserId(req);

    if (!file) throw badRequest("A resume PDF is required");

    const targetRole = normaliseRole(req.body?.targetRole);

    // Read the PDF before charging: an unreadable file must not cost coins.
    const pdf = await extractPdf(file.path);
    const fileHash = fingerprint(pdf.text);
    const pdfMeta = { pageCount: pdf.pageCount, links: pdf.links, truncated: pdf.truncated };

    // The same text again updates its library entry. A new text needs room,
    // checked here, before anything is charged.
    const existing = await findLibraryResumeByHash(userId, fileHash, "_id");

    if (!existing) await assertLibraryHasRoom(userId);

    const reuseKey = {
      userId,
      fileHash,
      rubricVersion: RUBRIC_VERSION,
      targetRoleKey: roleKey(targetRole),
    };

    /**
     * The resume is persisted in this one call: the entry with the same text,
     * or a new one. Either way it is marked analysed (the entry may have been
     * added from the JD Match page without a score) and becomes the default,
     * which is what replacing the only resume used to mean.
     */
    const saveResume = async (report) => {
      const fields = { ...legacyFields(report), report, extractedText: pdf.text, pdfMeta, analysed: true };

      let stored;

      if (existing) {
        stored = await Resume.findOneAndUpdate(
          { _id: existing._id, userId },
          { $set: fields },
          { returnDocument: "after", lean: true }
        );

        // Deleted while the analysis ran. Inside withCoins this refunds.
        if (!stored) throw notFound("Resume not found", "RESUME_NOT_FOUND");
      } else {
        const created = await createResume({
          userId,
          ...fields,
          fileHash,
          fileName: cleanFileName(file.originalname),
          isDefault: false,
        });

        stored = created.toObject();
      }

      await makeDefault(userId, stored._id);

      return { ...stored, isDefault: true };
    };

    // The same text against the same target role gets its saved report back
    // at no cost. Re-uploading used to charge again and could change the advice.
    const saved = await ResumeAnalysis.findOne(reuseKey).sort({ createdAt: -1 }).lean();

    let resume;
    let interviewCoin;

    if (saved) {
      resume = await saveResume(saved.report);
    } else {
      const previous = await ResumeAnalysis.findOne({ userId }).sort({ createdAt: -1 }).select("score createdAt").lean();

      // History and resume are saved inside withCoins, so a failure refunds.
      ({ result: resume, interviewCoin } = await withCoins({ req, action: "resume-analysis" }, async () => {
        const report = {
          ...(await analyseResume({ text: pdf.text, pageCount: pdf.pageCount, links: pdf.links, targetRole })),
          truncated: pdf.truncated,
          previous: previous ? { score: previous.score, analysedAt: previous.createdAt } : null,
          analysedAt: new Date().toISOString(),
        };

        const analysis = await ResumeAnalysis.create({ ...reuseKey, score: report.score, band: report.band, report });

        try {
          return await saveResume(report);
        } catch (error) {
          // A report is kept only together with its resume.
          await ResumeAnalysis.deleteOne({ _id: analysis._id }).catch(() => {});
          throw error;
        }
      }));
    }

    const data = toPublicResume(resume);

    await cacheSet(resumeCacheKey(userId), data, CACHE_TTL_SECONDS);

    return res.status(200).json({
      success: true,
      message: saved
        ? "You've already analysed this resume for that role, so your saved report was reused at no cost."
        : "Resume analyzed successfully",
      data,
      reused: Boolean(saved),
      interviewCoin,
    });
  } finally {
    // Always remove the temp upload, success or failure.
    await discardUpload(file);
  }
});

export const getResume = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);

  const cached = await cacheGet(resumeCacheKey(userId));

  if (cached) {
    // toPublicResume here too, for entries cached before extractedText was dropped.
    return res.status(200).json({ success: true, source: "redis", data: toPublicResume(cached) });
  }

  // The default resume: what interviews, roadmaps and the builder import use.
  const resume = await findDefaultResume(userId);

  if (!resume) throw notFound("Resume not found");

  const data = toPublicResume(resume);

  await cacheSet(resumeCacheKey(userId), data, CACHE_TTL_SECONDS);

  res.status(200).json({ success: true, source: "mongodb", data });
});

/** How long a started free re-score keeps other requests out, in case the process dies mid-analysis. */
const UPGRADE_CLAIM_MS = 5 * 60 * 1000;

/**
 * Re-score an analysis made before the marking scheme, from the text saved at
 * upload: free, and only once per resume. The atomic claim lets exactly one
 * request run the analysis, so repeated clicks can't spend the shared model budget.
 * The saved text has no page count or link annotations, so those checks are skipped.
 * Re-scores the resume in `resumeId`, or the default when none is sent.
 */
export const upgradeReport = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const targetRole = normaliseRole(req.body?.targetRole);
  const resumeId = req.body?.resumeId;

  if (resumeId !== undefined && resumeId !== null && resumeId !== "" && !isResumeId(resumeId)) {
    throw badRequest("That resume id is not valid.", "INVALID_RESUME_ID");
  }

  const current = resumeId
    ? await findOwnResume(userId, resumeId, "report analysed")
    : await findDefaultResume(userId, "report analysed");

  if (!current) {
    throw resumeId
      ? notFound("Resume not found", "RESUME_NOT_FOUND")
      : notFound("Upload your resume in the Resume Scorer first.", "RESUME_REQUIRED");
  }

  // A resume added without a score has no report either, but its first analysis is paid.
  if (!isAnalysed(current)) {
    throw conflict("Score this resume first. The free re-score is only for older analyses.", "RESUME_NOT_ANALYSED");
  }

  if (current.report) {
    throw conflict("This resume already has a marking-scheme report. Upload a new version to score it again.", "REPORT_EXISTS");
  }

  const claimed = await Resume.findOneAndUpdate(
    {
      _id: current._id,
      userId,
      analysed: { $ne: false },
      report: null,
      $or: [{ reportUpgradeStartedAt: null }, { reportUpgradeStartedAt: { $lt: new Date(Date.now() - UPGRADE_CLAIM_MS) } }],
    },
    { $set: { reportUpgradeStartedAt: new Date() } },
    { returnDocument: "after", projection: { extractedText: 1 }, lean: true, ...CLAIM_WRITE }
  );

  if (!claimed) {
    throw conflict("Your new report is already being prepared. Refresh the page in a minute.", "UPGRADE_IN_PROGRESS");
  }

  try {
    const report = {
      ...(await analyseResume({ text: claimed.extractedText, pageCount: null, links: null, targetRole })),
      upgradedFromStoredText: true,
      truncated: claimed.extractedText.length >= MAX_STORED_TEXT,
      previous: null,
      analysedAt: new Date().toISOString(),
    };

    const analysis = await ResumeAnalysis.create({
      userId,
      fileHash: fingerprint(claimed.extractedText),
      rubricVersion: RUBRIC_VERSION,
      targetRoleKey: roleKey(targetRole),
      score: report.score,
      band: report.band,
      report,
    });

    // The same document, no upsert: if the resume was deleted mid-analysis, the deletion wins.
    const resume = await Resume.findOneAndUpdate(
      { _id: claimed._id, userId },
      { $set: { ...legacyFields(report), report } },
      { returnDocument: "after" }
    );

    if (!resume) {
      // Don't leave a report of deleted personal data behind.
      await ResumeAnalysis.deleteOne({ _id: analysis._id });
      throw notFound("Resume not found");
    }

    // The re-scored resume need not be the default, so the cached default is dropped rather than overwritten.
    await forgetCachedDefault(userId);

    return res.status(200).json({
      success: true,
      message: "Your resume was re-scored with the new marking scheme, at no cost.",
      data: toPublicResume(resume),
    });
  } catch (error) {
    // Release the claim so the user can try again straight away.
    await Resume.updateOne({ _id: claimed._id, report: null }, { $set: { reportUpgradeStartedAt: null } }, CLAIM_WRITE).catch(
      () => {}
    );
    throw error;
  }
});

/** Kept for older clients: deletes the default resume. The library routes delete by id. */
export const deleteResume = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);

  const resume = await findDefaultResume(userId, "_id");

  if (!resume) throw notFound("Resume not found");

  // Only this resume's saved reports and builder import go with it; the rest of the library keeps theirs.
  await removeResume(userId, resume._id);

  res.status(200).json({ success: true, message: "Resume deleted" });
});
```

- [ ] **Step 2: Create the library controller**

Create `backend/services/resume/controllers/library.controller.js`:

```js
// The resume library: list, add without analysis (free), read one, analyse,
// choose the default and delete. Analysing follows the upload's rules: free
// when this text already has a saved report for the target role, otherwise
// paid. POST /upload still adds and analyses in one step for the Scorer and the
// interview setup.

import { asyncHandler, badRequest, conflict, notFound, requireUserId } from "../../../shared/http/http.js";
import { withCoins } from "../../../shared/coins.js";
import { analyseResume, fingerprint, legacyFields, normaliseRole, roleKey } from "../analysis/analyse.js";
import { RUBRIC_VERSION } from "../analysis/marks.js";
import extractPdf, { MAX_CHARS as MAX_STORED_TEXT } from "../config/pdf.js";
import { cleanFileName, isAnalysed, isResumeId, toLibrary, toLibraryItem, toPublicResume } from "../lib/library.js";
import {
  assertLibraryHasRoom,
  createResume,
  findDefaultResume,
  findLibraryResumeByHash,
  findOwnResume,
  makeDefault,
  removeResume,
} from "../lib/resumeStore.js";
import { discardUpload } from "../middleware/multer.js";
import Resume from "../models/resume.model.js";
import ResumeAnalysis from "../models/resumeAnalysis.model.js";

const LIST_FIELDS = "fileName name suggestedRole score analysed isDefault createdAt updatedAt";

const resumeIdFrom = (req) => {
  const { id } = req.params;

  if (!isResumeId(id)) throw badRequest("That resume id is not valid.", "INVALID_RESUME_ID");

  return id;
};

export const listResumes = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);

  const resumes = await Resume.find({ userId }).select(LIST_FIELDS).lean();

  res.status(200).json({ success: true, data: toLibrary(resumes) });
});

/**
 * Save a PDF's text to the library without analysing it. Free: there is no
 * model call. The same text again returns its existing entry (200) instead of
 * adding a copy; a new entry is a 201.
 */
export const addResume = asyncHandler(async (req, res) => {
  const file = req.file;

  try {
    const userId = requireUserId(req);

    if (!file) throw badRequest("A resume PDF is required");

    const pdf = await extractPdf(file.path);
    const fileHash = fingerprint(pdf.text);

    const existing = await findLibraryResumeByHash(userId, fileHash, LIST_FIELDS);

    if (existing) {
      return res.status(200).json({ success: true, data: toLibraryItem(existing), existing: true });
    }

    // A new text needs room. Checked after reading, so a duplicate still resolves when the library is full.
    await assertLibraryHasRoom(userId);

    const created = await createResume({
      userId,
      extractedText: pdf.text,
      fileHash,
      pdfMeta: { pageCount: pdf.pageCount, links: pdf.links, truncated: pdf.truncated },
      fileName: cleanFileName(file.originalname),
      analysed: false,
      isDefault: false,
    });

    return res.status(201).json({ success: true, data: toLibraryItem(created.toObject()), existing: false });
  } finally {
    await discardUpload(file);
  }
});

export const getLibraryResume = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);

  const resume = await findOwnResume(userId, resumeIdFrom(req));

  if (!resume) throw notFound("Resume not found", "RESUME_NOT_FOUND");

  res.status(200).json({ success: true, data: toPublicResume(resume) });
});

/**
 * Analyse a resume that was only added. Free when this text already has a
 * saved report for the target role; otherwise charged like an upload and
 * refunded if anything fails.
 */
export const analyseLibraryResume = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const resumeId = resumeIdFrom(req);
  const targetRole = normaliseRole(req.body?.targetRole);

  const stored = await findOwnResume(userId, resumeId, "extractedText fileHash pdfMeta analysed");

  if (!stored) throw notFound("Resume not found", "RESUME_NOT_FOUND");

  if (isAnalysed(stored)) throw conflict("This resume has already been analysed.", "RESUME_ALREADY_ANALYSED");

  const fileHash = stored.fileHash || fingerprint(stored.extractedText);
  const pdfMeta = stored.pdfMeta ?? {};
  const reuseKey = { userId, fileHash, rubricVersion: RUBRIC_VERSION, targetRoleKey: roleKey(targetRole) };

  /** Saves the report only while the resume is still unanalysed, so two clicks can't both store one. */
  const saveReport = async (report) => {
    const updated = await Resume.findOneAndUpdate(
      { _id: resumeId, userId, analysed: false },
      { $set: { ...legacyFields(report), report, fileHash, analysed: true } },
      { returnDocument: "after", projection: { extractedText: 0 }, lean: true }
    );

    if (updated) return updated;

    // Analysed by another request, or deleted, while the model was working. Inside withCoins this refunds.
    if (await Resume.exists({ _id: resumeId, userId })) {
      throw conflict("This resume has already been analysed.", "RESUME_ALREADY_ANALYSED");
    }

    throw notFound("Resume not found", "RESUME_NOT_FOUND");
  };

  // The same text against the same target role gets its saved report back at no cost.
  const saved = await ResumeAnalysis.findOne(reuseKey).sort({ createdAt: -1 }).lean();

  let analysed;
  let interviewCoin;

  if (saved) {
    analysed = await saveReport(saved.report);
  } else {
    const previous = await ResumeAnalysis.findOne({ userId }).sort({ createdAt: -1 }).select("score createdAt").lean();

    ({ result: analysed, interviewCoin } = await withCoins({ req, action: "resume-analysis" }, async () => {
      const report = {
        ...(await analyseResume({
          text: stored.extractedText,
          pageCount: pdfMeta.pageCount ?? null,
          links: pdfMeta.links ?? null,
          targetRole,
        })),
        truncated: pdfMeta.truncated ?? stored.extractedText.length >= MAX_STORED_TEXT,
        previous: previous ? { score: previous.score, analysedAt: previous.createdAt } : null,
        analysedAt: new Date().toISOString(),
      };

      const analysis = await ResumeAnalysis.create({ ...reuseKey, score: report.score, band: report.band, report });

      try {
        return await saveReport(report);
      } catch (error) {
        // A report is kept only together with its resume.
        await ResumeAnalysis.deleteOne({ _id: analysis._id }).catch(() => {});
        throw error;
      }
    }));
  }

  // The first analysed resume becomes the default, so interviews can use it.
  const becameDefault = !(await Resume.exists({ userId, isDefault: true }));

  if (becameDefault) await makeDefault(userId, resumeId);

  res.status(200).json({
    success: true,
    message: saved
      ? "This resume was already analysed for that role, so the saved report was reused at no cost."
      : "Resume analyzed successfully",
    data: toPublicResume({ ...analysed, isDefault: becameDefault || analysed.isDefault === true }),
    reused: Boolean(saved),
    interviewCoin,
  });
});

export const setDefaultResume = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const resumeId = resumeIdFrom(req);

  const resume = await findOwnResume(userId, resumeId, "analysed");

  if (!resume) throw notFound("Resume not found", "RESUME_NOT_FOUND");

  // Interviews and roadmaps personalise from the analysis, so the default needs one.
  if (!isAnalysed(resume)) {
    throw conflict("Score this resume before using it for interviews and roadmaps.", "RESUME_NOT_ANALYSED");
  }

  await makeDefault(userId, resumeId);

  res.status(200).json({ success: true, data: toPublicResume(await findDefaultResume(userId)) });
});

export const deleteLibraryResume = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);

  await removeResume(userId, resumeIdFrom(req));

  const nextDefault = await findDefaultResume(userId);

  res.status(200).json({
    success: true,
    message: "Resume deleted",
    data: { defaultResume: nextDefault ? toPublicResume(nextDefault) : null },
  });
});
```

- [ ] **Step 3: Replace the routes**

Replace the whole of `backend/services/resume/routes/resume.route.js` with:

```js
import express from "express";

import { analyseJobMatch, assistResume, listJobMatches } from "../controllers/career.controller.js";
import {
  addResume,
  analyseLibraryResume,
  deleteLibraryResume,
  getLibraryResume,
  listResumes,
  setDefaultResume,
} from "../controllers/library.controller.js";
import { deleteResume, getResume, upgradeReport, uploadResume } from "../controllers/resume.controller.js";
import { upload } from "../middleware/multer.js";

const resumeRouter = express.Router();

// Upload and analyse in one step; the resume becomes the default.
resumeRouter.post("/upload", upload.single("resume"), uploadResume);
resumeRouter.get("/get-resume", getResume);
resumeRouter.delete("/", deleteResume);

// The resume library.
resumeRouter.get("/library", listResumes);
resumeRouter.post("/library", upload.single("resume"), addResume);
resumeRouter.get("/library/:id", getLibraryResume);
resumeRouter.post("/library/:id/analyse", analyseLibraryResume);
resumeRouter.put("/library/:id/default", setDefaultResume);
resumeRouter.delete("/library/:id", deleteLibraryResume);

// Career tools built on a library resume.
resumeRouter.post("/jd-match", analyseJobMatch);
resumeRouter.get("/jd-match", listJobMatches);
resumeRouter.post("/assist", assistResume);

// One free re-score for analyses made before the marking scheme.
resumeRouter.post("/upgrade-report", upgradeReport);

export default resumeRouter;
```

- [ ] **Step 4: Checkpoint**

Run: `cd backend && node --check services/resume/controllers/resume.controller.js && node --check services/resume/controllers/library.controller.js && node --check services/resume/routes/resume.route.js && npm run test:unit`
Expected: no syntax errors, and every unit test passes.

Then check that every import resolves. The Redis URL points at a closed port, so the check never touches a running stack:

Run: `cd backend && REDIS_URL=redis://127.0.0.1:1 node --input-type=module -e "await import('./services/resume/routes/resume.route.js'); console.log('routes import OK'); process.exit(0)"`
Expected: `routes import OK`. Redis connection warnings before it are fine. The end-to-end suite in Task 8 verifies the behaviour.

- [ ] **Step 5: Run the migration (the user approved it on 2026-09-13)**

The new controllers are in place, so the old unique index can go. The migration drops `userId_1` on the `resumes` collection of the database in `MONGODB_URL`. It creates the library's indexes first, so lookups by user stay indexed. The user said yes to running it on 2026-09-13.

1. Tell the other sessions, and make sure no e2e or UI run is in progress, because those runs use the same database.
2. Restart the resume service if it is running, so it serves the new controllers.

Run: `cd backend && node scripts/migrate-resume-library.mjs`
Expected on the first run: `[migrate-resume-library] {"droppedUniqueIndex":true,"markedAnalysed":<n>,"hashesSet":<n>,"defaultsSet":<n>}`

Run it again.
Expected: `[migrate-resume-library] {"droppedUniqueIndex":false,"markedAnalysed":0,"hashesSet":0,"defaultsSet":0}`

After its next restart, the resume service stops logging the warning about `userId_1`.
---

### Task 6: JD Match takes a resume id and gets a free preview

**Files:**
- Modify: `backend/services/resume/models/jdMatch.model.js` (after the `userId` field)
- Modify: `backend/services/resume/controllers/career.controller.js` (whole file)
- Modify: `backend/services/resume/routes/resume.route.js`

- [ ] **Step 1: Record which resume a match used**

In `backend/services/resume/models/jdMatch.model.js`, insert directly after the `userId: { ... },` block:

```js
        // The library resume this was matched against, and its label at the
        // time, so history stays readable after that resume changes or is deleted.
        resumeId: {
            type: mongoose.Schema.Types.ObjectId,
            default: null,
        },

        resumeLabel: {
            type: String,
            default: "",
            trim: true,
        },
```

- [ ] **Step 2: Replace the career controller**

Replace the whole of `backend/services/resume/controllers/career.controller.js` with:

```js
// Career tools built on a library resume: job-description matching (with a
// free keyword preview) and section-by-section writing help. The paid tools
// validate before charging so a bad request never costs coins.

import { asyncHandler, badRequest, notFound, requireUserId } from "../../../shared/http/http.js";
import { withCoins } from "../../../shared/coins.js";
import { clampText } from "../../../shared/prompt-input.js";
import { ASSIST_SECTIONS, assistAgent } from "../agents/assist.agent.js";
import { jdMatchAgent } from "../agents/jdMatch.agent.js";
import { keywordOverlap } from "../lib/keywords.js";
import { isResumeId, resumeLabel } from "../lib/library.js";
import { findDefaultResume, findOwnResume } from "../lib/resumeStore.js";
import JdMatch from "../models/jdMatch.model.js";
import Resume from "../models/resume.model.js";

const JD_MIN_CHARS = 200;
const JD_MAX_CHARS = 15_000;
const HISTORY_LIMIT = 10;

const ASSIST_MIN_CHARS = 20;
const ASSIST_MAX_CHARS = 3_000;

/** Everything matching needs from a resume, including the text the browser never sees. */
const MATCH_FIELDS = "extractedText skills name suggestedRole fileName analysed updatedAt";

/** The short, flat context the builder sends alongside a section. */
const CONTEXT_FIELDS = ["role", "company", "techStack", "skills", "experienceTitles", "projectNames", "education"];

const text = (value) => (typeof value === "string" ? value.trim() : "");

/** A saved analysis without the pasted description, which the UI already has. */
const toPublicMatch = (match) => {
  const { jobDescription, __v, ...rest } = typeof match.toObject === "function" ? match.toObject() : match;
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

export const analyseJobMatch = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const jobDescription = readJobDescription(req.body);
  const jobTitle = clampText(req.body?.jobTitle, 120);
  const company = clampText(req.body?.company, 80);

  // Resolved before charging: a missing or someone else's resume costs nothing.
  const resume = await resolveMatchResume(userId, req.body?.resumeId);

  const { result: match, interviewCoin } = await withCoins({ req, action: "jd-match" }, async () => {
    const analysis = await jdMatchAgent({ resume, jobDescription, jobTitle, company });

    return JdMatch.create({
      userId,
      resumeId: resume._id,
      resumeLabel: resumeLabel(resume),
      jobTitle,
      company,
      jobDescription,
      ...analysis,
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

export const listJobMatches = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);

  const matches = await JdMatch.find({ userId })
    .select("-jobDescription -__v")
    .sort({ createdAt: -1 })
    .limit(HISTORY_LIMIT)
    .lean();

  res.status(200).json({ success: true, data: matches });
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

- [ ] **Step 3: Route the preview**

In `backend/services/resume/routes/resume.route.js`, change the career import to:

```js
import { analyseJobMatch, assistResume, listJobMatches, previewJobMatch } from "../controllers/career.controller.js";
```

and add the preview route directly above `resumeRouter.post("/jd-match", analyseJobMatch);`:

```js
resumeRouter.post("/jd-match/preview", previewJobMatch);
```

- [ ] **Step 4: Checkpoint**

Run: `cd backend && node --check services/resume/controllers/career.controller.js && node --check services/resume/routes/resume.route.js && npm run test:unit`
Expected: no syntax errors; every unit test passes.

---

### Task 6b: A rate-limit lane for cheap library requests

**Files:**
- Modify: `backend/gateway/utils/resumeLanes.js` (whole file)
- Modify: `backend/gateway/utils/resumeLanes.test.js` (tests added at the end)
- Modify: `backend/gateway/index.js` (`resumeLaneLimit` and the `/api/resume` mount)

**Why.** The gateway splits `/api/resume` into three rate-limit lanes, added by the builder session: drafts at 120 a minute, pdf at 10, and ai at 20 for everything else. Two new sources of cheap requests would land in the ai lane:
- JD Match's free keyword check, which Task 12 sends on an 800 ms debounce while the user edits the description;
- the picker's list, read, "set default" and delete calls.

Together they could use up the 20-a-minute allowance and get the paid match a 429. Adding a PDF (`POST /library`, parsed server-side) and analysing one stay in the ai lane.

**Coordination.** These files belong to `resume-builder-upgrade`. Confirm with that session before editing, re-read all three files, and keep its drafts and pdf lanes and their tests as they are.

- [ ] **Step 1: Write the failing tests**

Append to `backend/gateway/utils/resumeLanes.test.js`:

```js
test("reading, choosing and deleting library resumes, and the free keyword check, share the library lane", () => {
  for (const [method, path] of [
    ["GET", "/library"],
    ["GET", "/library/"],
    ["GET", "/library/64b7f9c2f1a2b3c4d5e6f7a8"],
    ["DELETE", "/library/64b7f9c2f1a2b3c4d5e6f7a8"],
    ["PUT", "/library/64b7f9c2f1a2b3c4d5e6f7a8/default"],
    ["POST", "/jd-match/preview"],
    ["post", "/JD-MATCH/preview/"],
  ]) {
    assert.equal(resumeLane(path, method), "library", `${method} ${path}`);
  }
});

test("adding or analysing a library resume, and the paid match, stay in the AI lane", () => {
  for (const [method, path] of [
    ["POST", "/library"],
    ["POST", "/library/"],
    ["POST", "/library/64b7f9c2f1a2b3c4d5e6f7a8/analyse"],
    ["GET", "/library/64b7f9c2f1a2b3c4d5e6f7a8/analyse"],
    ["GET", "/library/abc/default/extra"],
    ["GET", "/libraryx"],
    ["POST", "/jd-match"],
    ["GET", "/jd-match/preview"],
    ["POST", "/jd-match/preview/extra"],
  ]) {
    assert.equal(resumeLane(path, method), "ai", `${method} ${path}`);
  }
});

test("a path without a method is read as a GET", () => {
  assert.equal(resumeLane("/library"), "library");
  assert.equal(resumeLane("/jd-match/preview"), "ai");
  assert.equal(resumeLane("/drafts/abc"), "drafts");
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd backend && node --test gateway/utils/resumeLanes.test.js`
Expected: the first and third new tests fail with `'ai' !== 'library'`. Everything else passes, because every library path is in the ai lane today.

- [ ] **Step 3: Add the lane**

Replace the whole of `backend/gateway/utils/resumeLanes.js` with:

```js
/**
 * Which rate-limit lane a request under /api/resume counts against.
 *
 * Saving a resume while typing (drafts), downloading a PDF, and browsing the
 * resume library are frequent, cheap requests. They must neither use up the
 * 20-a-minute allowance that protects the AI endpoints nor be blocked by it,
 * so the one mount runs four limiters, each skipping requests that belong to
 * another lane.
 *
 * Paths are relative to the /api/resume mount, as Express gives them to it.
 */

const DRAFTS = /^\/drafts(?:\/[^/]+(?:\/duplicate)?)?\/?$/i;
const PDF = /^\/pdf\/?$/i;

// The library list, one resume, choosing the default and deleting. A POST to
// the list adds a PDF, which is parsed server-side, so it stays in the AI lane,
// as does POST .../analyse, whose path doesn't match.
const LIBRARY = /^\/library(?:\/[^/]+(?:\/default)?)?\/?$/i;

// JD Match's free keyword check: no model call, sent while the user types.
const JD_PREVIEW = /^\/jd-match\/preview\/?$/i;

export const RESUME_LANES = Object.freeze({
  drafts: Object.freeze({ max: 120, keyPrefix: "rl:resume-drafts" }),
  pdf: Object.freeze({ max: 10, keyPrefix: "rl:resume-pdf" }),
  library: Object.freeze({ max: 120, keyPrefix: "rl:resume-library" }),
  // The original limiter's key, so its counters carry on across a deploy.
  ai: Object.freeze({ max: 20, keyPrefix: "rl:resume" }),
});

export const resumeLane = (path, method = "GET") => {
  const value = typeof path === "string" ? path : "";
  const verb = typeof method === "string" ? method.toUpperCase() : "GET";

  if (DRAFTS.test(value)) return "drafts";
  if (PDF.test(value)) return "pdf";
  if (LIBRARY.test(value) && verb !== "POST") return "library";
  if (JD_PREVIEW.test(value) && verb === "POST") return "library";

  return "ai";
};
```

If the builder session has changed the drafts or pdf rules since this was written, keep its versions and add only `LIBRARY`, `JD_PREVIEW`, the `library` entry and the `method` handling.

- [ ] **Step 4: Pass the method and mount the limiter**

In `backend/gateway/index.js`, make `resumeLaneLimit` pass the request method:

```js
// Saving resume drafts, downloading PDFs and browsing the resume library get
// their own allowances, so autosave or the free keyword check can't use up the
// AI limit, and a busy AI minute can't block them.
const resumeLaneLimit = (lane) =>
  rateLimit({ windowSeconds: 60, ...RESUME_LANES[lane], skip: (req) => resumeLane(req.path, req.method) !== lane });
```

Then, in the `/api/resume` mount, add this line directly below `resumeLaneLimit("pdf"),`:

```js
  resumeLaneLimit("library"),
```

- [ ] **Step 5: Checkpoint**

Run: `cd backend && node --test gateway/utils/resumeLanes.test.js && node --check gateway/index.js && npm run test:unit`
Expected: every test passes, and there are no syntax errors.

---

### Task 7: End-to-end plumbing (shared PDF, migration, job descriptions)

**Files:**
- Create: `backend/tests/fixtures/build-test-pdf.mjs`
- Modify: `backend/tests/e2e.mjs`
- Modify: `backend/scripts/seed-scorer-report.mjs`

`e2e.mjs` already imports `buildTextPdf` from `./fixtures/text-pdf.mjs` (the scorer upgrade). That helper builds a PDF from any text, and the library suite in Task 8 uses it for a resume with different text. Re-read `e2e.mjs` before editing it, because other sessions edit other suites in it.

- [ ] **Step 1: Move the PDF builder into a shared fixture**

Create `backend/tests/fixtures/build-test-pdf.mjs`:

```js
/**
 * A tiny but genuinely valid PDF with a real text layer, built by hand.
 *
 * Shared by the backend end-to-end suite and the browser UI suite, so both
 * upload the same resume: a backend developer with Node.js, MongoDB and Redis.
 */
export const buildTestPdf = () => {
  const content = [
    "BT /F1 11 Tf 40 750 Td (Priya Sharma - Backend Developer) Tj ET",
    "BT /F1 10 Tf 40 730 Td (Email: priya.sharma@example.com  Phone: +91 90000 00000) Tj ET",
    "BT /F1 10 Tf 40 710 Td (Summary: Backend engineer with 2 years building Node.js REST APIs.) Tj ET",
    "BT /F1 10 Tf 40 690 Td (Skills: Node.js, Express, MongoDB, Redis, Docker, JavaScript, SQL) Tj ET",
    "BT /F1 10 Tf 40 670 Td (Experience: Backend Developer at Acme Tech, 2023 to 2025.) Tj ET",
    "BT /F1 10 Tf 40 650 Td (Built payment integrations and a microservice gateway in production.) Tj ET",
    "BT /F1 10 Tf 40 630 Td (Projects: URL shortener with Redis caching; realtime chat with WebSockets.) Tj ET",
    "BT /F1 10 Tf 40 610 Td (Education: B.Tech Computer Science, 2023, 8.1 CGPA.) Tj ET",
  ].join("\n");

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [];

  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });

  const xrefOffset = pdf.length;

  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, "latin1");
};
```

- [ ] **Step 2: Import the fixture and the migration in `e2e.mjs`**

In `backend/tests/e2e.mjs`, directly below `import { findFreePort, getInternalSecret, startStack } from "../scripts/stack.mjs";` add:

```js
import { migrateResumeLibrary } from "../scripts/migrate-resume-library.mjs";
import { buildTestPdf } from "./fixtures/build-test-pdf.mjs";
```

Then delete the whole local `buildTestPdf` function, from the comment line `/** A tiny but genuinely valid PDF with a real text layer, built by hand. */` down to and including its closing `};` (the line after `return Buffer.from(pdf, "latin1");`).

- [ ] **Step 3: Share the job descriptions**

In `backend/tests/e2e.mjs`, directly below `const RESUME_MISSING_SKILLS = ["kubernetes", "terraform"];` add:

```js
/** Long enough to pass validation, and unmistakably about Elixir. */
const ELIXIR_JOB_DESCRIPTION = [
  "Senior Backend Engineer (Elixir) at a fintech scale-up.",
  "You will design fault-tolerant payment services on the BEAM using Elixir, OTP and Phoenix.",
  "Requirements: three or more years of Elixir in production, deep knowledge of GenServer and",
  "supervision trees, PostgreSQL with Ecto, event-driven architecture, and running services on Kubernetes.",
  "Nice to have: Terraform, observability with OpenTelemetry, and mentoring junior engineers.",
].join(" ");

/** A job that shares no skill with the seeded Elixir resume. */
const FRONTEND_JOB_DESCRIPTION = [
  "Frontend Developer (React) at a product startup.",
  "Build responsive web applications with React, TypeScript, HTML5 and CSS3.",
  "Use Redux for state management, Tailwind CSS for styling, and Jest and Cypress for testing.",
  "Consume REST APIs from a Node.js backend, and collaborate through Git and Figma with designers.",
  "Experience with Next.js is a plus.",
].join(" ");
```

In `runCareerTests`, delete the local block that starts with `// Long enough to pass validation, and unmistakably about Elixir.` and defines `const JOB_DESCRIPTION = [...].join(" ");`, then replace both remaining uses of `JOB_DESCRIPTION` in that function with `ELIXIR_JOB_DESCRIPTION`.

- [ ] **Step 4: Seed resumes as library entries**

In `seedResume`, replace the `insertOne({ ... })` call with:

```js
  await mongoose.connection.collection("resumes").insertOne({
    userId: new mongoose.Types.ObjectId(userId),
    extractedText:
      "Test Candidate - Senior Backend Engineer. Elixir, Phoenix, Ecto, OTP, GenServer. " +
      "Three years building fault-tolerant distributed systems on the BEAM.",
    ...DISTINCTIVE_RESUME,
    fileName: "elixir-resume",
    analysed: true,
    isDefault: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
```

- [ ] **Step 4b: Flag the legacy resume in the free re-score test**

The test "an analysis from the old scorer is re-scored once, free, from its stored text" in `runResumeTests` inserts a legacy resume. `findDefaultResume` would still find an unflagged document, but a migrated database flags every resume, so the test should flag it too. In that test's `insertOne({ ... })`, replace:

```js
        extractedText: PLANTED,
        name: "Riya Kapoor (SAMPLE)",
```

with:

```js
        extractedText: PLANTED,
        fileName: "legacy-report",
        analysed: true,
        isDefault: true,
        name: "Riya Kapoor (SAMPLE)",
```

`runBuilderTests` also inserts a resume directly, for the `builder-import` candidate. That function belongs to the builder session, so leave it. It works unflagged, and you can mention the flags when you tell that session Phase 1 has landed.

- [ ] **Step 4c: Seed scorer reports as library entries**

`backend/scripts/seed-scorer-report.mjs` upserts a resume by `{ userId }`; the UI suite calls it through `seedScorerReport`. With several resumes per account, that filter could match any of them. Make these changes.

1. Both upserts (the `--legacy` branch and the analysed branch) use the same filter line. Replace every occurrence of:

   ```js
         { userId: owner },
   ```

   with:

   ```js
         { userId: owner, isDefault: true },
   ```

2. In the `--legacy` branch, directly below the line `          extractedText: PLANTED,` add:

   ```js
             fileName: "planted-sample",
             fileHash: fingerprint(PLANTED),
             analysed: true,
             isDefault: true,
   ```

3. In the analysed branch, replace:

   ```js
           $set: { ...legacyFields(report), report, userId: owner, extractedText: PLANTED, updatedAt: now },
   ```

   with:

   ```js
           $set: {
             ...legacyFields(report),
             report,
             userId: owner,
             extractedText: PLANTED,
             fileName: "planted-sample",
             fileHash: fingerprint(PLANTED),
             analysed: true,
             isDefault: true,
             updatedAt: now,
           },
   ```

Run: `cd backend && node --check scripts/seed-scorer-report.mjs`
Expected: no output.

- [ ] **Step 5: Migrate before any test runs**

In `main`, directly below `cleanup.push(() => mongoose.disconnect());` add:

```js
  // The resume library needs the old one-resume-per-user index gone. Idempotent.
  await migrateResumeLibrary(mongoose.connection.db, { log: () => {} });
```

- [ ] **Step 6: Checkpoint (smoke run)**

Make sure no other e2e or UI run is in progress, then:

Run: `cd backend && npm run test:smoke`
Expected: the summary line ends with `0 failed` (LLM-backed tests show as skipped). Boot takes about two minutes before the first test prints; that is normal.

---

### Task 8: End-to-end "Resume library" suite

**Files:**
- Modify: `backend/tests/e2e.mjs`

The suite uses its own account, seeded straight into MongoDB, so every check that needs no model runs in smoke mode too. It makes 19 `/api/resume` requests for that account:
- 10 count against the gateway's 20-a-minute AI lane: adding PDFs, uploads, matches, analyses and `get-resume`;
- 9 count against the library lane from Task 6b.

- [ ] **Step 1: Write the suite**

In `backend/tests/e2e.mjs`, add this function directly above `const runInterviewTests = async (alice, bob, hasLlm) => {`:

```js
/**
 * The resume library: several resumes per account, one default, free uploads,
 * paid analysis, and JD Match choosing between them.
 *
 * Runs on its own account seeded straight into MongoDB, so every check that
 * needs no model is deterministic and runs in smoke mode too.
 */
const runResumeLibraryTests = async (bob, hasLlm) => {
  suite("Resume library");

  const carol = await createSignedInUser({ label: "library", coins: 200 });
  const carolObjectId = new mongoose.Types.ObjectId(carol.userId);
  const resumes = mongoose.connection.collection("resumes");

  const insertResume = async (fields = {}) => {
    const now = new Date();

    const { insertedId } = await resumes.insertOne({
      userId: carolObjectId,
      extractedText:
        "Test Candidate - Senior Backend Engineer. Elixir, Phoenix, Ecto, OTP, GenServer. " +
        "Three years building fault-tolerant distributed systems on the BEAM.",
      ...DISTINCTIVE_RESUME,
      fileName: "elixir-resume",
      analysed: true,
      isDefault: false,
      createdAt: now,
      updatedAt: now,
      ...fields,
    });

    return String(insertedId);
  };

  const pdfForm = (fileName, bytes = buildTestPdf()) => {
    const form = new FormData();
    form.append("resume", new Blob([bytes], { type: "application/pdf" }), fileName);
    return form;
  };

  const primaryId = await insertResume({ isDefault: true });
  let uploadedId = null;
  let secondId = null;

  try {
    await test("the library lists the default resume without its PDF text", async () => {
      const response = await get("/api/resume/library", { cookie: carol.cookie });

      assertStatus(response, 200);
      assertEqual(response.body.data.length, 1, "library size");
      assertEqual(response.body.data[0]._id, primaryId, "resume id");
      assertEqual(response.body.data[0].isDefault, true, "default flag");
      assertEqual(response.body.data[0].label, "Senior Backend Engineer (elixir-resume)", "label from the role and file");
      assert(response.body.data[0].extractedText === undefined, "the library must not carry PDF text");
    });

    await test("adding a PDF to the library is free and keeps the default", async () => {
      const before = await balanceOf(carol.userId);

      // The accented name checks that the upload's file name is decoded as UTF-8.
      const response = await request("POST", "/api/resume/library", {
        body: pdfForm("priya-backend-résumé.pdf"),
        cookie: carol.cookie,
      });

      assertStatus(response, 201);

      uploadedId = response.body.data._id;

      assertEqual(response.body.data.analysed, false, "analysed flag");
      assertEqual(response.body.data.isDefault, false, "default flag");
      assertEqual(response.body.data.label, "priya-backend-résumé", "label from the file name, decoded as UTF-8");
      assertEqual(await balanceOf(carol.userId), before, "balance unchanged");

      const current = await get("/api/resume/get-resume", { cookie: carol.cookie });

      assertStatus(current, 200);
      assertEqual(current.body.data._id, primaryId, "the default is still the first resume");
    });

    await test("an unscored resume cannot become the default", async () => {
      assert(uploadedId, "no resume was added");

      const response = await request("PUT", `/api/resume/library/${uploadedId}/default`, { cookie: carol.cookie });

      assertStatus(response, 409);
      assertEqual(response.body.code, "RESUME_NOT_ANALYSED", "error code");
    });

    await test("another user cannot read, change, analyse or delete these resumes", async () => {
      assert(uploadedId, "no resume was added");

      const bobBefore = await balanceOf(bob.userId);

      for (const [method, path] of [
        ["GET", `/api/resume/library/${primaryId}`],
        ["PUT", `/api/resume/library/${primaryId}/default`],
        ["POST", `/api/resume/library/${uploadedId}/analyse`],
        ["DELETE", `/api/resume/library/${primaryId}`],
      ]) {
        const response = await request(method, path, { cookie: bob.cookie });
        assert(response.status === 404, `${method} ${path} returned ${response.status}`);
      }

      assertEqual(await balanceOf(bob.userId), bobBefore, "bob's balance");

      const library = await get("/api/resume/library", { cookie: carol.cookie });

      assertEqual(library.body.data.length, 2, "carol still has both resumes");
    });

    await test("a malformed resume id is a 400", async () => {
      const response = await get("/api/resume/library/not-an-id", { cookie: carol.cookie });

      assertStatus(response, 400);
      assertEqual(response.body.code, "INVALID_RESUME_ID", "error code");
    });

    await test("choosing another analysed resume changes what interviews and roadmaps use", async () => {
      secondId = await insertResume({
        suggestedRole: "Frontend Developer",
        fileName: "frontend",
        updatedAt: new Date(Date.now() + 1000),
      });

      const response = await request("PUT", `/api/resume/library/${secondId}/default`, { cookie: carol.cookie });

      assertStatus(response, 200);
      assertEqual(response.body.data._id, secondId, "new default");

      // The previous default was cached by the get-resume call in an earlier test.
      const current = await get("/api/resume/get-resume", { cookie: carol.cookie });

      assertEqual(current.body.data._id, secondId, "get-resume follows the new default");
    });

    await test("deleting the default hands it to the newest analysed resume", async () => {
      assert(secondId, "the second resume was not created");

      const response = await request("DELETE", `/api/resume/library/${secondId}`, { cookie: carol.cookie });

      assertStatus(response, 200);
      assertEqual(response.body.data.defaultResume?._id, primaryId, "promoted default");

      const library = await get("/api/resume/library", { cookie: carol.cookie });

      assertEqual(library.body.data.filter((item) => item.isDefault).length, 1, "exactly one default");
    });

    await test("a full library refuses a new resume without charging", async () => {
      // The primary and the uploaded resume make two; three fillers make five.
      for (let i = 0; i < 3; i += 1) await insertResume({ fileName: `filler-${i}` });

      const before = await balanceOf(carol.userId);

      // New text: a PDF whose text is already in the library updates that entry instead.
      const sixth = buildTextPdf(
        [
          "Sixth Resume - Data Analyst",
          "Email: sixth.resume@example.com",
          "Summary: Analyst with two years of dashboards and weekly reporting for retail teams.",
          "Skills: Python, SQL, Tableau, Excel, Power BI, statistics",
          "Experience: Data Analyst at Northwind Retail, 2023 to 2025.",
          "Education: B.Sc Statistics, 2023.",
        ].join("\n")
      );

      const add = await request("POST", "/api/resume/library", { body: pdfForm("sixth.pdf", sixth), cookie: carol.cookie });

      assertStatus(add, 409);
      assertEqual(add.body.code, "RESUME_LIMIT", "error code for a free add");

      const upload = await request("POST", "/api/resume/upload", { body: pdfForm("sixth.pdf", sixth), cookie: carol.cookie });

      assertStatus(upload, 409);
      assertEqual(upload.body.code, "RESUME_LIMIT", "error code for a paid upload");
      assertEqual(await balanceOf(carol.userId), before, "balance unchanged");

      await resumes.deleteMany({ userId: carolObjectId, fileName: /^filler-/ });
    });

    await test("the free keyword preview flags an unrelated job and costs nothing", async () => {
      const before = await balanceOf(carol.userId);

      const unrelated = await post(
        "/api/resume/jd-match/preview",
        { resumeId: primaryId, jobDescription: FRONTEND_JOB_DESCRIPTION },
        { cookie: carol.cookie }
      );

      assertStatus(unrelated, 200);
      assertEqual(unrelated.body.data.fit, "unrelated", "fit for a React job");
      assert(
        unrelated.body.data.missing.includes("React"),
        `React should be missing: ${unrelated.body.data.missing.join(", ")}`
      );

      const related = await post(
        "/api/resume/jd-match/preview",
        { resumeId: primaryId, jobDescription: ELIXIR_JOB_DESCRIPTION },
        { cookie: carol.cookie }
      );

      assertStatus(related, 200);
      assert(
        related.body.data.matched.includes("Elixir"),
        `Elixir should match: ${related.body.data.matched.join(", ")}`
      );
      assert(related.body.data.fit !== "unrelated", "an Elixir resume is related to an Elixir job");
      assertEqual(await balanceOf(carol.userId), before, "balance unchanged");
    });

    await test("matching someone else's resume, or a malformed id, costs nothing", async () => {
      const bobBefore = await balanceOf(bob.userId);

      const foreign = await post(
        "/api/resume/jd-match",
        { resumeId: primaryId, jobDescription: ELIXIR_JOB_DESCRIPTION },
        { cookie: bob.cookie }
      );

      assertStatus(foreign, 404);
      assertEqual(foreign.body.code, "RESUME_NOT_FOUND", "error code");
      assertEqual(await balanceOf(bob.userId), bobBefore, "bob's balance");

      const carolBefore = await balanceOf(carol.userId);

      const malformed = await post(
        "/api/resume/jd-match",
        { resumeId: "123", jobDescription: ELIXIR_JOB_DESCRIPTION },
        { cookie: carol.cookie }
      );

      assertStatus(malformed, 400);
      assertEqual(await balanceOf(carol.userId), carolBefore, "carol's balance");
    });

    if (!hasLlm) {
      skip("matching a chosen resume and analysing an uploaded one", llmSkipReason());
      return;
    }

    await test("a match against a chosen resume records which resume was used", async () => {
      const response = await llmPost(
        "/api/resume/jd-match",
        { resumeId: primaryId, jobDescription: ELIXIR_JOB_DESCRIPTION, jobTitle: "Senior Backend Engineer" },
        { cookie: carol.cookie }
      );

      assertStatus(response, 201);
      assertEqual(response.body.data.resumeId, primaryId, "stored resume id");
      assertEqual(response.body.data.resumeLabel, "Senior Backend Engineer (elixir-resume)", "stored resume label");

      const history = await get("/api/resume/jd-match", { cookie: carol.cookie });

      assert(
        history.body.data.some(
          (item) => item._id === response.body.data._id && item.resumeLabel === "Senior Backend Engineer (elixir-resume)"
        ),
        "the history entry should name the resume"
      );
    });

    await test("analysing an uploaded resume charges once and makes it usable", async () => {
      assert(uploadedId, "no resume was added");

      const before = await balanceOf(carol.userId);

      const response = await llmPost(`/api/resume/library/${uploadedId}/analyse`, undefined, { cookie: carol.cookie });

      assertStatus(response, 200);
      assertEqual(response.body.data.analysed, true, "analysed flag");
      assert(
        response.body.data.skills.join(" ").toLowerCase().includes("node"),
        `expected Node.js among the skills, got: ${response.body.data.skills.join(", ")}`
      );
      assertEqual(await balanceOf(carol.userId), before - 10, "charged 10 coins");

      const again = await post(`/api/resume/library/${uploadedId}/analyse`, undefined, { cookie: carol.cookie });

      assertStatus(again, 409);
      assertEqual(await balanceOf(carol.userId), before - 10, "a second analysis is refused without a charge");
    });
  } finally {
    await resumes.deleteMany({ userId: carolObjectId });
    await mongoose.connection.collection("jdmatches").deleteMany({ userId: carolObjectId });
    await redis.del(`resume:${carol.userId}`);
    await TestUser.deleteOne({ _id: carol.userId });
  }
};
```

- [ ] **Step 2: Run the suite in the runner**

In `main`, directly below `await runResumeTests(alice, hasLlm);` add:

```js
  await runResumeLibraryTests(bob, hasLlm);
```

- [ ] **Step 3: Run the smoke suite**

Make sure no other e2e or UI run is in progress.

Run: `cd backend && npm run test:smoke`
Expected: a "Resume library" section with 10 PASS lines and 1 SKIP line, and a summary ending in `0 failed`.

- [ ] **Step 4: Run the full suite (real model calls)**

Run: `cd backend && npm test`
Expected: the "Resume library" section shows 12 PASS lines, and the summary ends in `0 failed`. The total is the earlier baseline of 89 plus the new tests. The run takes several minutes; waits of "provider busy" are normal.

- [ ] **Step 5: Checkpoint**

Run: `cd backend && npm run test:unit`
Expected: every unit test passes.

---

### Task 9: Frontend API helpers and display rules

**Files:**
- Modify: `frontend/src/apis/resume.api.js` (whole file, rebased on the scorer upgrade's API file)
- Modify: `frontend/src/apis/career.api.js` (replace `matchJobDescription`, add `previewJobMatch`)
- Create: `frontend/src/components/resumeLibrary/libraryFormat.js`
- Test: `frontend/src/components/resumeLibrary/libraryFormat.test.js`

- [ ] **Step 1: Write the failing test**

Create `frontend/src/components/resumeLibrary/libraryFormat.test.js`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";

import { MAX_RESUMES, describeFit, resumeMeta, selectedResumeId } from "./libraryFormat.js";

const items = [
  { _id: "a", isDefault: false },
  { _id: "b", isDefault: true },
  { _id: "c", isDefault: false },
];

test("the picker keeps the user's choice while it exists, then falls back to the default", () => {
  assert.equal(selectedResumeId(items, "c"), "c");
  assert.equal(selectedResumeId(items, "deleted"), "b");
  assert.equal(selectedResumeId(items, null), "b");
  assert.equal(selectedResumeId([{ _id: "only" }], null), "only");
  assert.equal(selectedResumeId([], "a"), null);
});

test("an unscored resume says so instead of showing a score", () => {
  assert.match(resumeMeta({ analysed: false, score: null, updatedAt: "2026-09-13T05:37:00Z" }), /^Not scored yet · \S/);
  assert.match(resumeMeta({ analysed: true, score: 78 }), /^78\/100$/);
  assert.equal(resumeMeta({ analysed: true, score: null, updatedAt: "not a date" }), "Scored");
});

test("the keyword check warns only when nothing overlaps", () => {
  const warning = describeFit({ fit: "unrelated", matched: [], jdSkills: ["Node.js", "Redis", "AWS"] });

  assert.equal(warning.tone, "warning");
  assert.match(warning.detail, /None of the 3 skills/);
  assert.equal(describeFit({ fit: "low", matched: ["Docker"], jdSkills: ["Node.js", "Redis", "Docker"] }).tone, "caution");
  assert.match(describeFit({ fit: "good", matched: ["Node.js", "Redis"], jdSkills: ["Node.js", "Redis"] }).detail, /^2 of 2 skills/);
  assert.equal(describeFit({ fit: "unknown", matched: [], jdSkills: [] }), null);
  assert.equal(describeFit(null), null);
  assert.equal(MAX_RESUMES, 5);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd frontend && node --test src/components/resumeLibrary/libraryFormat.test.js`
Expected: FAIL with `Cannot find module ... libraryFormat.js`.

- [ ] **Step 3: Write the display rules**

Create `frontend/src/components/resumeLibrary/libraryFormat.js`:

```js
/**
 * Display rules for the resume library, shared by the JD Match picker and the
 * Scorer. Pure (no React, no window), so they run under `node --test`.
 */

/** Mirrors MAX_RESUMES in the resume service. */
export const MAX_RESUMES = 5;

const shortDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
};

/** The line under a resume's name: its score, or that it has none yet, and when it changed. */
export const resumeMeta = (item) =>
  [
    item?.analysed === false ? "Not scored yet" : Number.isFinite(item?.score) ? `${item.score}/100` : "Scored",
    shortDate(item?.updatedAt ?? item?.createdAt),
  ]
    .filter(Boolean)
    .join(" · ");

/**
 * Which resume a picker shows as selected: the user's choice while it still
 * exists, otherwise the default, otherwise the first.
 */
export const selectedResumeId = (items, chosenId) => {
  if (!Array.isArray(items) || items.length === 0) return null;
  if (chosenId && items.some((item) => item._id === chosenId)) return chosenId;
  return (items.find((item) => item.isDefault) ?? items[0])._id;
};

/** How to present the free keyword check, or null when it has nothing useful to say. */
export const describeFit = (preview) => {
  if (!preview) return null;

  const matched = preview.matched?.length ?? 0;
  const total = preview.jdSkills?.length ?? 0;

  if (preview.fit === "unrelated") {
    return {
      tone: "warning",
      title: "This resume looks unrelated to the job",
      detail: `None of the ${total} skills the job asks for appear in it. Pick another resume, or match anyway.`,
    };
  }

  if (preview.fit === "low") {
    return {
      tone: "caution",
      title: "Low keyword overlap",
      detail: `${matched} of ${total} skills from the job appear in this resume.`,
    };
  }

  if (preview.fit === "good") {
    return {
      tone: "ok",
      title: "Good keyword overlap",
      detail: `${matched} of ${total} skills from the job appear in this resume.`,
    };
  }

  return null;
};
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd frontend && node --test src/components/resumeLibrary/libraryFormat.test.js`
Expected: PASS, 3 tests.

- [ ] **Step 5: Add the library API calls**

Replace the whole of `frontend/src/apis/resume.api.js` with the version below. It keeps the scorer upgrade's functions and adds the library calls.
- `upgradeReport` can name a `resumeId`, because the Scorer re-scores the resume on screen.
- `analyseLibraryResume` accepts the same optional `targetRole` as an upload.

Re-read the file first, and keep anything added after 2026-09-13.

```js
import api from "../utils/axios";

/** The default resume. Returns null when the user simply has no resume yet (404). */
export const getResume = async () => {
  try {
    const response = await api.get("/api/resume/get-resume");
    return response.data;
  } catch (error) {
    if (error?.response?.status === 404) return null;
    throw error;
  }
};

/**
 * Upload and analyse a resume; it joins the library and becomes the default.
 * `targetRole` is optional: the report then judges skills against that role
 * instead of the role the resume fits best.
 */
export const uploadResume = async (file, { targetRole } = {}) => {
  const formData = new FormData();
  formData.append("resume", file);

  if (typeof targetRole === "string" && targetRole.trim()) {
    formData.append("targetRole", targetRole.trim());
  }

  const response = await api.post("/api/resume/upload", formData);
  return response.data;
};

/**
 * Re-score a resume analysed before the marking scheme, from its stored text.
 * Free and one-time: the service refuses once the resume has a report. Without
 * a `resumeId` the default resume is re-scored.
 */
export const upgradeReport = async ({ targetRole, resumeId } = {}) => {
  const body = {};

  if (typeof targetRole === "string" && targetRole.trim()) body.targetRole = targetRole.trim();
  if (resumeId) body.resumeId = resumeId;

  const response = await api.post("/api/resume/upgrade-report", body);
  return response.data;
};

/** Deletes the default resume and its saved reports. The Scorer deletes by id through the library instead. */
export const deleteResume = async () => {
  const response = await api.delete("/api/resume");
  return response.data;
};

/** Every resume in the library, default first. */
export const listResumes = async () => {
  const response = await api.get("/api/resume/library");
  return response.data;
};

/** Save a PDF to the library without analysing it. Free; the same text again returns its existing entry. */
export const addResumeToLibrary = async (file) => {
  const formData = new FormData();
  formData.append("resume", file);

  const response = await api.post("/api/resume/library", formData);
  return response.data;
};

/** One library resume with its full analysis. */
export const getLibraryResume = async (id) => {
  const response = await api.get(`/api/resume/library/${encodeURIComponent(id)}`);
  return response.data;
};

/**
 * Score a resume that was only added: paid, or free when this text was already
 * scored for that role. `targetRole` works as it does for an upload. Returns the new balance.
 */
export const analyseLibraryResume = async (id, { targetRole } = {}) => {
  const body = typeof targetRole === "string" && targetRole.trim() ? { targetRole: targetRole.trim() } : {};

  const response = await api.post(`/api/resume/library/${encodeURIComponent(id)}/analyse`, body);
  return response.data;
};

/** Use this resume for interviews, roadmaps and the builder import. */
export const setDefaultResume = async (id) => {
  const response = await api.put(`/api/resume/library/${encodeURIComponent(id)}/default`);
  return response.data;
};

/** Delete one resume; the response carries the default that remains, if any. */
export const deleteLibraryResume = async (id) => {
  const response = await api.delete(`/api/resume/library/${encodeURIComponent(id)}`);
  return response.data;
};
```

In `frontend/src/apis/career.api.js`, replace the `matchJobDescription` function (and its comment) with:

```js
/** Score a library resume against a pasted job description. Paid; returns the new balance. */
export const matchJobDescription = async ({ resumeId, jobDescription, jobTitle, company }) => {
  const response = await api.post("/api/resume/jd-match", { resumeId, jobDescription, jobTitle, company });
  return response.data;
};

/** Free keyword check of a resume against a job description. No model call. */
export const previewJobMatch = async ({ resumeId, jobDescription }) => {
  const response = await api.post("/api/resume/jd-match/preview", { resumeId, jobDescription });
  return response.data;
};
```

- [ ] **Step 6: Checkpoint**

Run: `cd frontend && npm run test:unit && npm run lint`
Expected: 18 unit tests pass (15 before, plus 3); lint reports no problems.

---

### Task 10: `useResumeLibrary` hook

**Files:**
- Create: `frontend/src/components/resumeLibrary/useResumeLibrary.js`

A thin wrapper over the API calls (the rules it relies on are unit tested in Tasks 1 and 9, and the flows are covered by the UI suite in Task 14).

Two details matter for the pages that use it:
- **Reloading.** `reload` rejects when the list can't be fetched and keeps the error in `loadError`; a successful reload clears it. The actions refresh the list afterwards, but a failed refresh never makes a successful action look failed.
- **Target role.** `analyse(id, { targetRole })` passes an optional target role through; the Scorer's unscored view uses it.

- [ ] **Step 1: Create the hook**

Create `frontend/src/components/resumeLibrary/useResumeLibrary.js`:

```js
import { useCallback, useEffect, useState } from 'react'
import { useDispatch } from 'react-redux'
import {
    addResumeToLibrary,
    analyseLibraryResume,
    deleteLibraryResume,
    listResumes,
    setDefaultResume,
} from '../../apis/resume.api'
import { setResume } from '../../redux/resumeSlice'

/**
 * The resume library for one page: the list, plus actions that keep the
 * default resume in Redux in step, because interviews, roadmaps and the
 * builder import read the default from there.
 */
export function useResumeLibrary() {
    const dispatch = useDispatch()
    const [items, setItems] = useState([])
    const [loaded, setLoaded] = useState(false)
    const [loadError, setLoadError] = useState(null)

    // State is only set inside the promise callbacks: setting it synchronously
    // in an effect body fails react-hooks/set-state-in-effect.
    useEffect(() => {
        let cancelled = false

        listResumes()
            .then((response) => {
                if (cancelled) return
                setItems(response?.data ?? [])
                setLoaded(true)
            })
            .catch((error) => {
                if (cancelled) return
                setLoadError(error)
                setLoaded(true)
            })

        return () => { cancelled = true }
    }, [])

    /** Fetch the list again. Rejects if that fails, and keeps the error for the page to show. */
    const reload = useCallback(async () => {
        try {
            const response = await listResumes()
            const next = response?.data ?? []
            setItems(next)
            setLoadError(null)
            return next
        } catch (error) {
            setLoadError(error)
            throw error
        }
    }, [])

    // Once an action has succeeded, a failed refresh must not read as a failed action.
    const refresh = useCallback(() => reload().catch(() => null), [reload])

    /** Free upload without analysis. Resolves to the library entry, the existing one when the text is already there. */
    const add = useCallback(async (file) => {
        const response = await addResumeToLibrary(file)
        await refresh()
        return response?.data ?? null
    }, [refresh])

    /**
     * Score a resume that was only added: paid, or free when this text was
     * already scored for that role. Resolves to the whole response, so the
     * caller can apply the new balance.
     */
    const analyse = useCallback(async (id, options) => {
        const response = await analyseLibraryResume(id, options)
        if (response?.data?.isDefault) dispatch(setResume(response.data))
        await refresh()
        return response
    }, [dispatch, refresh])

    const makeDefault = useCallback(async (id) => {
        const response = await setDefaultResume(id)
        dispatch(setResume(response?.data ?? null))
        await refresh()
    }, [dispatch, refresh])

    const remove = useCallback(async (id) => {
        const response = await deleteLibraryResume(id)
        dispatch(setResume(response?.data?.defaultResume ?? null))
        await refresh()
    }, [dispatch, refresh])

    return { items, loaded, loadError, reload, add, analyse, makeDefault, remove }
}
```

- [ ] **Step 2: Checkpoint**

Run: `cd frontend && npm run lint`
Expected: no problems.

---

### Task 11: `ResumePicker` component

**Files:**
- Create: `frontend/src/components/resumeLibrary/ResumePicker.jsx`

- [ ] **Step 1: Create the component**

Create `frontend/src/components/resumeLibrary/ResumePicker.jsx`:

```jsx
import { useId, useRef } from 'react'
import { Link } from 'react-router-dom'
import { FiCheckCircle, FiFileText, FiUploadCloud } from 'react-icons/fi'
import { MAX_RESUMES, resumeMeta } from './libraryFormat'

/**
 * Choose which library resume to match, or add one. Adding is free: the PDF's
 * text is read now, and the resume can be scored later in the Scorer.
 */
function ResumePicker({ items, loaded, selectedId, onSelect, onUpload, uploading = false, uploadError = null }) {
    const labelId = useId()
    const inputRef = useRef(null)
    const full = items.length >= MAX_RESUMES
    const blocked = full || uploading

    const choose = (file) => {
        // Reset so choosing the same file again still fires onChange.
        if (inputRef.current) inputRef.current.value = ""
        if (file && !blocked) onUpload(file)
    }

    return (
        <div className='space-y-2'>
            <p id={labelId} className='text-[10px] font-semibold uppercase tracking-wider text-black/70'>Which resume?</p>

            {!loaded ? (
                <p className='text-xs text-black/40'>Loading your resumes…</p>
            ) : items.length === 0 ? (
                <p className='rounded-xl border border-dashed border-black/15 bg-[#F8F9FA] px-3 py-2.5 text-xs text-black/55'>
                    No resumes yet. Upload a PDF below to match it against a job.
                </p>
            ) : (
                <div role="radiogroup" aria-labelledby={labelId} className='space-y-1.5'>
                    {items.map((item) => {
                        const selected = item._id === selectedId

                        return (
                            <button key={item._id} type="button" role="radio" aria-checked={selected} onClick={() => onSelect(item._id)}
                                className={`flex w-full items-center gap-2.5 rounded-xl border-2 px-3 py-2 text-left transition ${selected ? "border-black bg-black/[0.03]" : "border-black/10 hover:border-black/30"}`}>
                                <FiFileText className='shrink-0 text-black/40' aria-hidden="true" />
                                <span className='min-w-0 flex-1'>
                                    <span className='block truncate text-xs font-semibold'>{item.label}</span>
                                    <span className='block text-[10px] text-black/45'>{resumeMeta(item)}</span>
                                </span>
                                {item.isDefault && (
                                    <span className='shrink-0 rounded bg-black/5 px-1.5 py-0.5 text-[9px] font-medium text-black/60'>Default</span>
                                )}
                                {selected && <FiCheckCircle className='shrink-0' aria-hidden="true" />}
                            </button>
                        )
                    })}
                </div>
            )}

            <label
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                    event.preventDefault()
                    choose(event.dataTransfer.files?.[0])
                }}
                className={`flex items-center justify-center gap-2 rounded-xl border-2 border-dashed px-3 py-2.5 text-xs transition ${blocked ? "cursor-not-allowed border-black/10 text-black/35" : "cursor-pointer border-black/20 text-black/60 hover:border-black/40 hover:text-[#0A0A0A]"}`}>
                <FiUploadCloud aria-hidden="true" />
                {uploading ? "Uploading…" : full ? `Library full (${MAX_RESUMES} resumes)` : "Upload a PDF · free"}
                <input ref={inputRef} type="file" accept=".pdf,application/pdf" className='sr-only' disabled={blocked}
                    onChange={(event) => choose(event.target.files?.[0])} />
            </label>

            {full && (
                <p className='text-[10px] text-black/45'>
                    Delete a resume in the <Link to="/scorer" className='font-semibold underline underline-offset-2'>Resume Scorer</Link> to add another.
                </p>
            )}

            {uploadError && (
                <p role="alert" className='rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700'>{uploadError}</p>
            )}
        </div>
    )
}

export default ResumePicker
```

- [ ] **Step 2: Checkpoint**

Run: `cd frontend && npm run lint`
Expected: no problems.

---

### Task 12: JD Match page uses the library

**Files:**
- Create: `frontend/src/components/jdMatch/MatchResult.jsx` (moved out of the page)
- Modify: `frontend/src/pages/JdMatch.jsx` (whole file)

- [ ] **Step 1: Move the report into its own component**

Create `frontend/src/components/jdMatch/MatchResult.jsx`. It is the report from the current page, unchanged except for the "Matched against" line and a missing space before `className` in the bullet list. Phase 2 replaces this file.

```jsx
import { useState } from 'react'
import { motion } from "motion/react"
import { FiCheck, FiCopy } from 'react-icons/fi'
import ScoreRing from '../ScoreRing'
import Tag from '../Tag'

const CARD = 'relative overflow-hidden rounded-2xl border border-white/10 bg-[#000000]/90 p-4 shadow-[0_8px_32px_rgba(0,0,0,0.2)]'

const verdictLabel = (score) => (score >= 75 ? "Strong match" : score >= 50 ? "Partial match" : "Weak match")

function CopyButton({ text }) {
    const [copied, setCopied] = useState(false)

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(text)
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
        } catch {
            // Clipboard access can be blocked; the text is still selectable.
        }
    }

    return (
        <button type="button" onClick={copy} aria-label={copied ? "Copied" : "Copy bullet point"} title="Copy"
            className='shrink-0 rounded-md p-1 text-white/40 transition hover:bg-white/10 hover:text-white'>
            {copied ? <FiCheck size={12} aria-hidden="true" /> : <FiCopy size={12} aria-hidden="true" />}
        </button>
    )
}

function Panel({ title, children }) {
    return (
        <section className={CARD}>
            <h3 className='mb-2.5 text-xs font-semibold text-white'>{title}</h3>
            {children}
        </section>
    )
}

const TextList = ({ items, empty }) =>
    items?.length ? (
        <ul className='list-disc space-y-1 pl-4 text-xs leading-5 text-white/70'>
            {items.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}
        </ul>
    ) : (
        <p className='text-xs text-white/40'>{empty}</p>
    )

function MatchResult({ match }) {
    return (
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className='space-y-3'>
            <div className={`${CARD} flex flex-col items-center gap-4 sm:flex-row`}>
                <ScoreRing score={match.matchScore} label="Match score" />
                <div>
                    <p className='text-xs text-white/50'>{[match.jobTitle, match.company].filter(Boolean).join(" · ") || "Job description match"}</p>
                    <p className='text-lg font-bold text-white'>{verdictLabel(match.matchScore)}</p>
                    {match.verdict && <p className='mt-1 text-xs leading-5 text-white/60'>{match.verdict}</p>}
                    {match.resumeLabel && <p className='mt-2 text-[10px] text-white/40'>Matched against: {match.resumeLabel}</p>}
                </div>
            </div>

            <div className='grid gap-3 md:grid-cols-2'>
                <Panel title="Matched skills">
                    <div className='flex flex-wrap gap-1.5'>
                        {match.matchedSkills?.length
                            ? match.matchedSkills.map((skill, index) => <Tag key={`${index}-${skill}`} text={skill} color="green" />)
                            : <span className='text-xs text-white/40'>None found.</span>}
                    </div>
                </Panel>
                <Panel title="Missing keywords">
                    <div className='flex flex-wrap gap-1.5'>
                        {match.missingKeywords?.length
                            ? match.missingKeywords.map((keyword, index) => <Tag key={`${index}-${keyword}`} text={keyword} color="red" />)
                            : <span className='text-xs text-white/40'>Nothing important is missing.</span>}
                    </div>
                </Panel>
                <Panel title="Why you fit"><TextList items={match.strengths} empty="No strengths noted." /></Panel>
                <Panel title="Gaps to close"><TextList items={match.gaps} empty="No gaps noted." /></Panel>
            </div>

            <Panel title="Tailored bullet points">
                {match.tailoredBullets?.length ? (
                    <ul className='space-y-2'>
                        {match.tailoredBullets.map((bullet, index) => (
                            <li key={`${index}-${bullet}`} className='flex items-start gap-2 rounded-lg border border-white/10 bg-white/[0.03] p-2.5'>
                                <p className='flex-1 text-xs leading-5 text-white/80'>{bullet}</p>
                                <CopyButton text={bullet} />
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className='text-xs text-white/40'>No bullet points suggested.</p>
                )}
            </Panel>

            <Panel title="Before you apply">
                {match.recommendations?.length ? (
                    <ol className='list-decimal space-y-1 pl-4 text-xs leading-5 text-white/70'>
                        {match.recommendations.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}
                    </ol>
                ) : (
                    <p className='text-xs text-white/40'>No recommendations.</p>
                )}
            </Panel>
        </motion.div>
    )
}

export default MatchResult
```

- [ ] **Step 2: Replace the page**

Replace the whole of `frontend/src/pages/JdMatch.jsx` with:

```jsx
import { useEffect, useId, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FiAlertTriangle, FiCheckCircle, FiInfo, FiTarget } from 'react-icons/fi'
import MatchResult from '../components/jdMatch/MatchResult'
import ResumePicker from '../components/resumeLibrary/ResumePicker'
import { describeFit, selectedResumeId } from '../components/resumeLibrary/libraryFormat'
import { useResumeLibrary } from '../components/resumeLibrary/useResumeLibrary'
import { getJobMatches, matchJobDescription, previewJobMatch } from '../apis/career.api'
import { costLabel, usePricing } from '../hooks/usePricing'
import { errorMessage, isInsufficientCoins } from '../utils/axios'

/** Mirrors the resume service's validation. */
const MIN_CHARS = 200
const MAX_CHARS = 15000

/** How long typing must pause before the free keyword check runs. */
const PREVIEW_DELAY_MS = 800

const FIELD = 'w-full rounded-xl border-2 border-black/15 bg-white px-3 py-2 text-sm text-[#0A0A0A] outline-none transition focus:border-black/50 placeholder-black/30'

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
    const resultRef = useRef(null)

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
    const [history, setHistory] = useState([])

    useEffect(() => {
        let cancelled = false

        getJobMatches()
            .then((response) => { if (!cancelled) setHistory(response?.data ?? []) })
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

    const runAnalysis = async () => {
        setLoading(true)
        setError(null)
        setStatus("")

        try {
            const response = await matchJobDescription({ resumeId: selectedId, jobDescription, jobTitle, company })

            if (typeof response?.interviewCoin === "number") {
                setUser((prev) => ({ ...prev, interviewCoin: response.interviewCoin }))
            }

            setMatch(response.data)
            setHistory((previous) => [response.data, ...previous.filter((item) => item._id !== response.data._id)].slice(0, 10))
            setStatus(`Match report ready: ${response.data.matchScore} out of 100.`)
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

    const openFromHistory = (item) => {
        setMatch(item)
        showResult()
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
                <section className='space-y-4'>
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
                                {history.map((item) => (
                                    <li key={item._id}>
                                        <button type="button" onClick={() => openFromHistory(item)}
                                            aria-pressed={match?._id === item._id}
                                            className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-xs transition ${match?._id === item._id ? "border-black bg-black/[0.03]" : "border-black/10 hover:border-black/30"}`}>
                                            <span className='min-w-0'>
                                                <span className='block truncate'>{[item.jobTitle, item.company].filter(Boolean).join(" · ") || "Untitled job"}</span>
                                                {item.resumeLabel && <span className='block truncate text-[10px] text-black/45'>{item.resumeLabel}</span>}
                                            </span>
                                            <span className='shrink-0 text-black/50'>{item.matchScore}/100 · {formatDate(item.createdAt)}</span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </section>

                <section ref={resultRef} tabIndex={-1} aria-label="Match report" className='outline-none'>
                    <p role="status" className='sr-only'>{status}</p>

                    {match ? (
                        <MatchResult match={match} />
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

- [ ] **Step 3: Checkpoint**

Run: `cd frontend && npm run lint && npm run build && npm run test:unit`
Expected: lint reports no problems; the build succeeds; every unit test passes.

- [ ] **Step 4: Try it by hand**

With the backend (`cd backend && npm run dev`) and the frontend (`cd frontend && npm run dev`) running, sign in and open `/jd-match`:
1. Upload a PDF in "Which resume?". It appears selected, marked "Not scored yet", and the coin balance does not change.
2. Paste a job description of 200+ characters. After a moment a keyword notice appears.
3. With a resume that shares no skill with the job, "Analyze Match" first asks "Match an unrelated resume anyway?".
4. After a match, the report says "Matched against: <resume>", and the history entry shows the resume's name. At a 390 px wide window, the page scrolls to the report.

---

### Task 13: The Scorer shows the whole library

**Files:**
- Create: `frontend/src/components/resumeLibrary/ResumeSwitcher.jsx`
- Create: `frontend/src/components/scorer/DeleteResume.jsx`
- Create: `frontend/src/components/scorer/UnscoredResume.jsx`
- Modify: `frontend/src/components/scorer/ScorerReport.jsx` (whole file, rebased on the scorer upgrade's component)
- Modify: `frontend/src/pages/Scorer.jsx` (whole file)

**Rebased on the scorer upgrade (checked 2026-09-13).** The Scorer is now a thin page over two components:
- `components/scorer/ScorerReport.jsx`: the marking-scheme report, the offer to re-score an old analysis, and a panel that deleted the resume;
- `components/scorer/UploadPanel.jsx`: target role, PDF and staged progress.

This task keeps both and builds the library around them:
- **A row of resumes** (`ResumeSwitcher`) sits above the report. It shows whether the selected resume is used for interviews and roadmaps, or offers a button to make it so.
- **Unscored resumes** get their own view (`UnscoredResume`). A resume added from JD Match has no score, and this view offers the analysis with the same optional target role as an upload.
- **`ScorerReport` works on the selected resume:**
  - it deletes only that resume, through the page;
  - it re-scores that resume rather than the default, with `upgradeReport({ resumeId })`;
  - its "Upload new version" button becomes "Upload another", disabled when the library is full.
- **`UploadPanel` is unchanged.** An upload joins the library and becomes the default, and the panel already puts it in Redux.

Re-read `ScorerReport.jsx`, `UploadPanel.jsx` and `Scorer.jsx` before replacing anything, and keep any change made after 2026-09-13. The UI suite's scorer tests look for "Upload Your Resume", "Analyze Resume", "Fix these first", "Marks by category", "ATS checks" and "Get the new report free". None of those change.

This task also depends on the Task 9 API file (`upgradeReport` takes `resumeId`, `analyseLibraryResume` takes `targetRole`) and the Task 10 hook (`analyse(id, options)`).

- [ ] **Step 1: The resume row**

Create `frontend/src/components/resumeLibrary/ResumeSwitcher.jsx`:

```jsx
import { useId } from 'react'
import { MAX_RESUMES, resumeMeta } from './libraryFormat'

/** The Scorer's row of resumes: pick one to see its analysis. */
function ResumeSwitcher({ items, selectedId, onSelect }) {
    const labelId = useId()

    return (
        <div>
            <p id={labelId} className='mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-black/40'>
                Your resumes ({items.length} of {MAX_RESUMES})
            </p>

            <div role="radiogroup" aria-labelledby={labelId} className='flex gap-2 overflow-x-auto pb-1'>
                {items.map((item) => {
                    const selected = item._id === selectedId

                    return (
                        <button key={item._id} type="button" role="radio" aria-checked={selected} onClick={() => onSelect(item._id)}
                            className={`w-48 shrink-0 rounded-xl border-2 px-3 py-2 text-left transition ${selected ? "border-black bg-black/[0.03]" : "border-black/10 hover:border-black/30"}`}>
                            <span className='flex items-center gap-1.5'>
                                <span className='truncate text-xs font-semibold'>{item.label}</span>
                                {item.isDefault && (
                                    <span className='shrink-0 rounded bg-black/5 px-1.5 py-0.5 text-[9px] font-medium text-black/60'>Default</span>
                                )}
                            </span>
                            <span className='mt-0.5 block text-[10px] text-black/45'>{resumeMeta(item)}</span>
                        </button>
                    )
                })}
            </div>
        </div>
    )
}

export default ResumeSwitcher
```

- [ ] **Step 2: Deleting one resume**

Create `frontend/src/components/scorer/DeleteResume.jsx`. It replaces the `DeleteData` panel inside `ScorerReport.jsx`, which deleted the default resume through `DELETE /api/resume` and cleared Redux:

```jsx
import { useId, useState } from 'react'
import { FiTrash2 } from 'react-icons/fi'
import { errorMessage } from '../../utils/axios'
import { PANEL_TITLE } from './ui'

const SECONDARY = 'inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-black/15 bg-white px-3.5 text-sm font-semibold text-[#0A0A0A] transition hover:border-black/40 disabled:cursor-not-allowed disabled:opacity-60'

/**
 * Delete one resume after a confirmation step. Its saved reports and builder
 * import go with it; the other resumes and past job matches stay.
 */
function DeleteResume({ onDelete, onDeleted }) {
    const headingId = useId()
    const [confirming, setConfirming] = useState(false)
    const [deleting, setDeleting] = useState(false)
    const [error, setError] = useState("")

    const remove = async () => {
        setDeleting(true)
        setError("")

        try {
            await onDelete()
        } catch (failure) {
            setError(errorMessage(failure, "This resume couldn't be deleted. Please try again."))
            setDeleting(false)
            return
        }

        onDeleted?.()
    }

    return (
        <section aria-labelledby={headingId} className='rounded-2xl border border-black/10 bg-[#fafafa] p-4 sm:p-5'>
            <h3 id={headingId} className={PANEL_TITLE}>This resume's data</h3>
            <p className='mt-1 max-w-prose text-sm leading-6 text-black/70'>
                FresherAI keeps this resume's text and reports so interviews, roadmaps and JD Match can use them.
                Deleting removes this resume and its reports. Your other resumes and past job matches stay.
            </p>

            {confirming ? (
                <div className='mt-3 flex flex-wrap items-center gap-2'>
                    <span className='text-sm font-medium text-[#0A0A0A]'>Delete this resume and its reports?</span>
                    <button type="button" onClick={remove} disabled={deleting}
                        className='inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-red-700 px-3.5 text-sm font-semibold text-white transition hover:bg-red-800 disabled:opacity-60'>
                        {deleting ? "Deleting…" : "Yes, delete"}
                    </button>
                    <button type="button" onClick={() => setConfirming(false)} disabled={deleting} className={SECONDARY}>Keep it</button>
                </div>
            ) : (
                <button type="button" onClick={() => setConfirming(true)}
                    className='mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 text-sm font-semibold text-red-700 transition hover:border-red-400'>
                    <FiTrash2 aria-hidden="true" /> Delete this resume
                </button>
            )}

            {error && <p role="alert" className='mt-2 text-sm text-red-700'>{error}</p>}
        </section>
    )
}

export default DeleteResume
```

- [ ] **Step 3: The unscored view**

Create `frontend/src/components/scorer/UnscoredResume.jsx`:

```jsx
import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { FiLoader, FiRefreshCw } from 'react-icons/fi'
import { costLabel, usePricing } from '../../hooks/usePricing'
import { errorMessage, isInsufficientCoins } from '../../utils/axios'
import DeleteResume from './DeleteResume'
import { PANEL, PANEL_TITLE } from './ui'

const PRIMARY = 'inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-3.5 text-sm font-semibold text-white transition hover:bg-black/80 disabled:cursor-not-allowed disabled:opacity-60'
const SECONDARY = 'inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-black/15 bg-white px-3.5 text-sm font-semibold text-[#0A0A0A] transition hover:border-black/40 disabled:cursor-not-allowed disabled:opacity-60'

/**
 * A resume added from the JD Match page, which has no score yet: offer the
 * analysis (with the same optional target role as an upload), another upload,
 * or deleting it.
 */
function UnscoredResume({ item, canUploadAnother = true, onScore, onReplace, onDelete, onDeleted }) {
    const pricing = usePricing()
    const roleId = useId()

    const [targetRole, setTargetRole] = useState("")
    const [scoring, setScoring] = useState(false)
    const [error, setError] = useState(null)

    const score = async (event) => {
        event.preventDefault()
        setScoring(true)
        setError(null)

        try {
            await onScore(targetRole)
        } catch (failure) {
            setError({
                message: errorMessage(failure, "This resume couldn't be scored. Please try again."),
                needsCoins: isInsufficientCoins(failure),
            })
        } finally {
            setScoring(false)
        }
    }

    return (
        <div className='mx-auto max-w-6xl space-y-4 px-4 pb-12 pt-6 sm:px-6'>
            <header className='min-w-0'>
                <p className='text-xs font-semibold uppercase tracking-wide text-black/60'>Not scored yet</p>
                <h1 className='mt-0.5 text-2xl font-bold text-[#0A0A0A] [overflow-wrap:anywhere]'>{item.label}</h1>
            </header>

            <form onSubmit={score} noValidate className={PANEL}>
                <h2 className={PANEL_TITLE}>Get this resume's report</h2>
                <p className='mt-1 max-w-prose text-sm leading-6 text-black/70'>
                    This resume was added for job matching, so it has no report yet. Scoring marks it out of 100 with the
                    exact lines to fix, and lets you use it for interviews and roadmaps.
                </p>

                <label htmlFor={roleId} className='mt-4 block text-xs font-semibold uppercase tracking-wide text-black/70'>
                    Target role <span className='font-normal normal-case text-black/60'>(optional)</span>
                </label>
                <input
                    id={roleId}
                    value={targetRole}
                    onChange={(event) => setTargetRole(event.target.value)}
                    maxLength={120}
                    disabled={scoring}
                    autoComplete="off"
                    placeholder='e.g. Full Stack Developer'
                    className='mt-1.5 h-11 w-full max-w-sm rounded-xl border border-black/15 bg-white px-3 text-sm text-[#0A0A0A] outline-none transition focus:border-black/50 disabled:opacity-60'
                />

                {scoring && (
                    <p role="status" className='mt-3 flex items-center gap-2 text-sm text-black/60'>
                        <FiLoader className='motion-safe:animate-spin' aria-hidden="true" /> Scoring your resume. This can take up to a minute.
                    </p>
                )}

                {error && (
                    <p role="alert" className='mt-3 text-sm text-red-700'>
                        {error.message}
                        {error.needsCoins && <> <Link to="/billing" className='font-semibold underline underline-offset-2'>Buy coins</Link></>}
                    </p>
                )}

                <div className='mt-4 flex flex-wrap gap-2'>
                    <button type="submit" disabled={scoring} className={PRIMARY}>
                        {scoring ? "Scoring…" : `Score this resume${costLabel(pricing["resume-analysis"]?.coins)}`}
                    </button>
                    <button type="button" onClick={onReplace} disabled={scoring || !canUploadAnother}
                        title={canUploadAnother ? undefined : "You can keep up to 5 resumes. Delete one first."}
                        className={SECONDARY}>
                        <FiRefreshCw aria-hidden="true" /> Upload another
                    </button>
                </div>
            </form>

            <DeleteResume onDelete={onDelete} onDeleted={onDeleted} />
        </div>
    )
}

export default UnscoredResume
```

- [ ] **Step 4: The report works on the selected resume**

Replace the whole of `frontend/src/components/scorer/ScorerReport.jsx` with the version below. It differs from the scorer upgrade's file in four ways:
1. `LegacyReport` re-scores `resume._id` and hands the result to the page. The page updates Redux only when that resume is the default.
2. `DeleteData` is gone. `DeleteResume` calls the page's `onDelete`.
3. The header's "Upload new version" is now "Upload another", disabled with a hint when `canUploadAnother` is false.
4. It takes three new props: `canUploadAnother`, `onDelete` and `onRescored`.

```jsx
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FiArrowRight, FiCheckCircle, FiEdit3, FiLoader, FiRefreshCw } from 'react-icons/fi'
import { upgradeReport } from '../../apis/resume.api'
import { errorMessage } from '../../utils/axios'
import AtsChecks from './AtsChecks'
import CategoryMarks from './CategoryMarks'
import DeleteResume from './DeleteResume'
import FixList from './FixList'
import ParsedProfile from './ParsedProfile'
import Rewrites from './Rewrites'
import RoleSkills from './RoleSkills'
import ScoreHero from './ScoreHero'
import { formatDay, hasReport } from './reportView'
import { PANEL, PANEL_HEADER, PANEL_TITLE } from './ui'

const PRIMARY = 'inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-3.5 text-sm font-semibold text-white transition hover:bg-black/80 disabled:cursor-not-allowed disabled:opacity-60'
const SECONDARY = 'inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-black/15 bg-white px-3.5 text-sm font-semibold text-[#0A0A0A] transition hover:border-black/40 disabled:cursor-not-allowed disabled:opacity-60'
const NOTE = 'rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900'

function Strengths({ strengths }) {
    return (
        <section aria-labelledby="strengths-heading" className={PANEL}>
            <div className={PANEL_HEADER}>
                <h3 id="strengths-heading" className={PANEL_TITLE}>What's working</h3>
            </div>
            <ul className='mt-3 space-y-2.5'>
                {strengths.map((strength) => (
                    <li key={strength.point} className='grid grid-cols-[16px_minmax(0,1fr)] gap-2 text-sm'>
                        <FiCheckCircle className='mt-1 text-green-700' aria-hidden="true" />
                        <div>
                            <p className='text-[#0A0A0A]'>{strength.point}</p>
                            {strength.evidence && <p className='mt-0.5 font-serif text-[13px] leading-5 text-black/60'>“{strength.evidence}”</p>}
                        </div>
                    </li>
                ))}
            </ul>
        </section>
    )
}

/**
 * Analyses made before the marking scheme: offer the one free re-score from the
 * text saved at upload, or a fresh upload, and show what the old analysis had.
 */
function LegacyReport({ resume, onReplace, onUpgraded }) {
    const [upgrading, setUpgrading] = useState(false)
    const [error, setError] = useState("")

    const upgrade = async () => {
        setUpgrading(true)
        setError("")

        try {
            // This resume, not simply the default: the library can hold several.
            const result = await upgradeReport({ resumeId: resume._id })
            // The page swaps to the new report, so this component unmounts here.
            onUpgraded?.(result)
        } catch (failure) {
            setError(errorMessage(failure, "Your new report couldn't be prepared. Please try again."))
            setUpgrading(false)
        }
    }

    const lists = [
        ["Strengths", resume.strengths],
        ["Weaknesses", resume.weaknesses],
        ["Missing skills", resume.missingSkills],
        ["Recommendations", resume.recommendations],
    ].filter(([, items]) => items?.length)

    return (
        <>
            <section className={`${PANEL} flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`}>
                <div className='text-sm leading-6 text-black/75'>
                    <p>
                        <strong className='text-[#0A0A0A]'>This analysis used the old scorer{Number.isFinite(resume.score) ? ` (${resume.score}/100)` : ""}.</strong>{" "}
                        Get the new report free, with marks by category, ATS checks and the exact lines to fix, from the resume you already uploaded.
                    </p>
                    {upgrading && (
                        <p role="status" className='mt-1 flex items-center gap-2 text-black/60'>
                            <FiLoader className='motion-safe:animate-spin' aria-hidden="true" /> Re-scoring your resume. This can take up to a minute.
                        </p>
                    )}
                    {error && <p role="alert" className='mt-1 text-red-700'>{error}</p>}
                </div>
                <div className='flex shrink-0 flex-wrap gap-2'>
                    <button type="button" onClick={upgrade} disabled={upgrading} className={PRIMARY}>
                        {upgrading ? "Re-scoring…" : "Get the new report free"}
                    </button>
                    <button type="button" onClick={onReplace} disabled={upgrading} className={SECONDARY}>
                        <FiRefreshCw aria-hidden="true" /> Upload a new version
                    </button>
                </div>
            </section>

            {lists.length > 0 && (
                <div className='grid gap-4 md:grid-cols-2 md:items-start'>
                    {lists.map(([title, items]) => (
                        <section key={title} className={PANEL}>
                            <h3 className={PANEL_TITLE}>{title}</h3>
                            <ul className='mt-2.5 list-disc space-y-1 pl-4 text-sm leading-6 text-black/75'>
                                {items.map((item) => <li key={item}>{item}</li>)}
                            </ul>
                        </section>
                    ))}
                </div>
            )}
        </>
    )
}

/**
 * The analysed-resume view: the marking-scheme report, or the legacy view for
 * older analyses. The page owns the library, so uploading another resume,
 * deleting this one and showing a re-scored report are its callbacks.
 */
function ScorerReport({ resume, notice, canUploadAnother = true, onReplace, onDelete, onDeleted, onRescored, onBalance }) {
    const [upgradeNotice, setUpgradeNotice] = useState("")

    const report = hasReport(resume) ? resume.report : null
    const analysedOn = formatDay(report?.analysedAt ?? resume.updatedAt)
    const shownNotice = notice || upgradeNotice

    const showStrengths = Boolean(report?.strengths?.length)
    const showSkills = Boolean((report?.skills?.found?.length ?? 0) + (report?.skills?.missing?.length ?? 0))

    const showUpgraded = (result) => {
        setUpgradeNotice(result?.message ?? "")
        onRescored?.(result)
    }

    return (
        <div className='mx-auto max-w-6xl space-y-4 px-4 pb-12 pt-6 sm:px-6'>
            <header className='flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between'>
                <div className='min-w-0'>
                    <p className='text-xs font-semibold uppercase tracking-wide text-black/60'>
                        Resume analysis{analysedOn ? ` · ${analysedOn}` : ""}
                    </p>
                    <h1 className='mt-0.5 text-2xl font-bold text-[#0A0A0A] [overflow-wrap:anywhere]'>{resume.name || "Your resume"}</h1>
                </div>
                <div className='flex flex-wrap gap-2'>
                    <Link to="/resume" className={PRIMARY}><FiEdit3 aria-hidden="true" /> Fix in builder</Link>
                    <Link to="/jd-match" className={SECONDARY}>Match a job <FiArrowRight aria-hidden="true" /></Link>
                    <button type="button" onClick={onReplace} disabled={!canUploadAnother}
                        title={canUploadAnother ? undefined : "You can keep up to 5 resumes. Delete one first."}
                        className={SECONDARY}>
                        <FiRefreshCw aria-hidden="true" /> Upload another
                    </button>
                </div>
            </header>

            {shownNotice && (
                <p role="status" className='rounded-xl border border-green-200 bg-green-50 px-4 py-2.5 text-sm text-green-800'>{shownNotice}</p>
            )}

            {report?.truncated && (
                <p className={NOTE}>
                    Your resume is longer than 20,000 characters, so the end of it wasn't read. Shorten it to one or two pages for a complete report.
                </p>
            )}

            {report?.upgradedFromStoredText && (
                <p className={NOTE}>
                    This report was re-scored from the text saved at your earlier upload, so the page-count and clickable-link checks were skipped. Upload the PDF again to include them.
                </p>
            )}

            {report ? (
                <>
                    <ScoreHero report={report} />

                    <div className='grid gap-4 lg:grid-cols-2 lg:items-start'>
                        <CategoryMarks categories={report.categories} score={report.score} />
                        <AtsChecks checks={report.checks ?? []} />
                    </div>

                    <FixList report={report} onBalance={onBalance} />

                    {(showStrengths || showSkills) && (
                        <div className={showStrengths && showSkills ? 'grid gap-4 lg:grid-cols-2 lg:items-start' : 'grid gap-4'}>
                            {showStrengths && <Strengths strengths={report.strengths} />}
                            {showSkills && <RoleSkills skills={report.skills} targetRole={report.targetRole} />}
                        </div>
                    )}

                    <Rewrites rewrites={report.rewrites} />
                    <ParsedProfile profile={report.profile} />
                </>
            ) : (
                <LegacyReport resume={resume} onReplace={onReplace} onUpgraded={showUpgraded} />
            )}

            <DeleteResume onDelete={onDelete} onDeleted={onDeleted} />
        </div>
    )
}

export default ScorerReport
```

- [ ] **Step 5: The page**

Replace the whole of `frontend/src/pages/Scorer.jsx` with:

```jsx
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from "motion/react"
import { useDispatch, useSelector } from 'react-redux'
import { FiStar } from 'react-icons/fi'
import { getLibraryResume } from '../apis/resume.api'
import ResumeSwitcher from '../components/resumeLibrary/ResumeSwitcher'
import { MAX_RESUMES, selectedResumeId } from '../components/resumeLibrary/libraryFormat'
import { useResumeLibrary } from '../components/resumeLibrary/useResumeLibrary'
import ScorerReport from '../components/scorer/ScorerReport'
import UnscoredResume from '../components/scorer/UnscoredResume'
import UploadPanel from '../components/scorer/UploadPanel'
import { setResume } from '../redux/resumeSlice'
import { errorMessage } from '../utils/axios'

const CHIP = 'inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 text-sm'

const Navbar = ({ label }) => {
    const navigate = useNavigate()
    return (
        <motion.nav
            initial={{ y: -60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className='fixed inset-x-0 top-0 z-20 border-b border-black/8 bg-white/80 backdrop-blur-xl'>
            <div className='mx-auto flex h-12 max-w-7xl items-center justify-start px-3 sm:px-5'>
                <button type="button" onClick={() => navigate("/dashboard")}
                    className='flex cursor-pointer items-center gap-1.5'>
                    <span className='text-sm font-extrabold sm:text-base text-[#0A0A0A]'>FresherAI</span>
                    <span className='hidden rounded bg-black/5 px-1.5 py-0.5 text-[10px] text-black/50 sm:block'>{label}</span>
                </button>
            </div>
        </motion.nav>
    )
}

/**
 * The resume scorer: every resume in the library, the marking-scheme report
 * for the selected one (or the offer to score it), and the upload form. The
 * service charges analyses itself (refunding failures), reuses a saved report
 * for identical text, and returns the new balance.
 */
function Scorer({ setUser }) {
    const dispatch = useDispatch()
    const library = useResumeLibrary()
    const { resume: defaultResume } = useSelector((state) => state.resume)

    const [chosenId, setChosenId] = useState(null)
    const [replacing, setReplacing] = useState(false)
    const [notice, setNotice] = useState("")
    const [detail, setDetail] = useState({ id: null, data: null, error: null })
    const [switching, setSwitching] = useState(false)
    const [actionError, setActionError] = useState("")

    const selectedId = selectedResumeId(library.items, chosenId)
    const selectedItem = library.items.find((item) => item._id === selectedId) ?? null
    const unscored = selectedItem?.analysed === false
    const usesStore = Boolean(selectedItem) && defaultResume?._id === selectedId
    const needsDetail = Boolean(selectedItem) && !unscored && !usesStore
    const canUploadAnother = library.items.length < MAX_RESUMES

    // The default resume is already in the store; any other one is fetched when selected.
    useEffect(() => {
        if (!needsDetail) return undefined

        let cancelled = false

        getLibraryResume(selectedId)
            .then((response) => { if (!cancelled) setDetail({ id: selectedId, data: response?.data ?? null, error: null }) })
            .catch((loadError) => { if (!cancelled) setDetail({ id: selectedId, data: null, error: loadError }) })

        return () => { cancelled = true }
    }, [needsDetail, selectedId])

    const selectedResume = usesStore ? defaultResume : detail.id === selectedId ? detail.data : null
    const detailError = !usesStore && detail.id === selectedId ? detail.error : null

    const applyBalance = (interviewCoin) => {
        if (typeof interviewCoin === "number") setUser((prev) => ({ ...prev, interviewCoin }))
    }

    const refreshList = () => library.reload().catch(() => null)

    const select = (id) => {
        setChosenId(id)
        setNotice("")
        setActionError("")
    }

    const startReplacing = () => {
        setNotice("")
        setReplacing(true)
    }

    // UploadPanel has already put the uploaded resume, now the default, in the store.
    const finishUpload = (result) => {
        setReplacing(false)
        setNotice(result?.reused ? result.message ?? "" : "")
        if (result?.data?._id) setChosenId(result.data._id)
        refreshList()
    }

    // After the free re-score: keep the stored default current, or show the new report directly.
    const showRescored = (result) => {
        const rescored = result?.data

        if (!rescored?._id) return

        if (rescored._id === defaultResume?._id) dispatch(setResume(rescored))
        else setDetail({ id: rescored._id, data: rescored, error: null })

        refreshList()
    }

    const scoreSelected = async (targetRole) => {
        const response = await library.analyse(selectedId, { targetRole })

        applyBalance(response?.interviewCoin)
        setNotice(response?.reused ? response.message ?? "" : "")

        // A resume that became the default is shown from the store; any other from here.
        if (response?.data && !response.data.isDefault) setDetail({ id: selectedId, data: response.data, error: null })
    }

    const makeSelectedDefault = async () => {
        setSwitching(true)
        setActionError("")

        try {
            await library.makeDefault(selectedId)
        } catch (failure) {
            setActionError(errorMessage(failure, "Interviews and roadmaps couldn't be switched to this resume. Please try again."))
        } finally {
            setSwitching(false)
        }
    }

    const deleteSelected = async () => {
        try {
            await library.remove(selectedId)
        } catch (failure) {
            // Already deleted, from another tab perhaps: refresh the list and treat it as done.
            if (failure?.response?.status !== 404) throw failure
            await refreshList()
        }
    }

    const afterDelete = () => {
        setChosenId(null)
        setNotice("")
    }

    let content

    if (!library.loaded) {
        content = <p role="status" className='px-4 pt-10 text-center text-sm text-black/60'>Loading your resumes…</p>
    } else if (library.loadError && library.items.length === 0) {
        content = (
            <div className='mx-auto max-w-md px-4 pt-10 text-center'>
                <p role="alert" className='text-sm text-red-700'>{errorMessage(library.loadError, "Your resumes couldn't be loaded.")}</p>
                <button type="button" onClick={refreshList}
                    className='mt-3 inline-flex min-h-10 items-center rounded-lg border border-black/15 px-3.5 text-sm font-semibold transition hover:border-black/40'>
                    Try again
                </button>
            </div>
        )
    } else if (replacing || library.items.length === 0) {
        content = (
            <UploadPanel
                hasExisting={library.items.length > 0}
                defaultRole={selectedResume?.report?.requestedRole ?? ""}
                onCancel={() => setReplacing(false)}
                onUploaded={finishUpload}
                onBalance={applyBalance}
            />
        )
    } else {
        content = (
            <>
                <div className='mx-auto max-w-6xl px-4 pt-6 sm:px-6'>
                    <div className='flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between'>
                        <div className='min-w-0 flex-1'>
                            <ResumeSwitcher items={library.items} selectedId={selectedId} onSelect={select} />
                        </div>

                        {selectedItem && !unscored && (selectedItem.isDefault ? (
                            <p className={`${CHIP} bg-black/5 text-black/70`}>
                                <FiStar aria-hidden="true" /> Used for interviews and roadmaps
                            </p>
                        ) : (
                            <button type="button" onClick={makeSelectedDefault} disabled={switching}
                                className={`${CHIP} border border-black/15 bg-white font-semibold text-[#0A0A0A] transition hover:border-black/40 disabled:cursor-not-allowed disabled:opacity-60`}>
                                <FiStar aria-hidden="true" /> {switching ? "Switching…" : "Use for interviews and roadmaps"}
                            </button>
                        ))}
                    </div>

                    {actionError && <p role="alert" className='mt-2 text-sm text-red-700'>{actionError}</p>}
                </div>

                {unscored ? (
                    <UnscoredResume
                        key={selectedId}
                        item={selectedItem}
                        canUploadAnother={canUploadAnother}
                        onScore={scoreSelected}
                        onReplace={startReplacing}
                        onDelete={deleteSelected}
                        onDeleted={afterDelete}
                    />
                ) : selectedResume ? (
                    <ScorerReport
                        key={selectedId}
                        resume={selectedResume}
                        notice={notice}
                        canUploadAnother={canUploadAnother}
                        onReplace={startReplacing}
                        onDelete={deleteSelected}
                        onDeleted={afterDelete}
                        onRescored={showRescored}
                        onBalance={applyBalance}
                    />
                ) : detailError ? (
                    <p role="alert" className='mx-auto max-w-6xl px-4 pt-6 text-sm text-red-700 sm:px-6'>
                        {errorMessage(detailError, "This resume couldn't be loaded. Please try again.")}
                    </p>
                ) : (
                    <p role="status" className='mx-auto max-w-6xl px-4 pt-6 text-sm text-black/60 sm:px-6'>Loading this resume…</p>
                )}
            </>
        )
    }

    return (
        <div className='min-h-screen bg-white text-[#0A0A0A]'>
            <Navbar label="Resume Scorer" />
            <main className='pt-12'>{content}</main>
        </div>
    )
}

export default Scorer
```

What the page shows:
- **While the list loads:** "Loading your resumes…".
- **If the list failed to load and nothing is shown:** the error and "Try again".
- **With no resumes, or after "Upload another":** `UploadPanel`.
- **Otherwise:** the row, then `UnscoredResume` for an unscored resume or `ScorerReport` for an analysed one.
  - The default resume comes from Redux: App loads it at sign-in, and every library action keeps it current.
  - Any other resume is fetched with `getLibraryResume` when it is selected.
  - `key={selectedId}` resets per-resume state, such as a re-score notice, when the selection changes.

- [ ] **Step 6: Checkpoint**

Run: `cd frontend && npm run lint && npm run test:unit && npm run build`
Expected: lint reports no problems, every unit test passes, and the production build succeeds. The build also catches an import of something a module doesn't export, which lint cannot. The browser tests in Task 14 cover the behaviour.

---

### Task 14: Interview setup wording and browser tests

**Files:**
- Modify: `frontend/src/components/interview/Step1setup.jsx` (the "Resume Ready" heading and the hint under the upload box)
- Modify: `frontend/tests/ui.e2e.mjs`

- [ ] **Step 1: Say what an upload does now**

In `frontend/src/components/interview/Step1setup.jsx`, change the "Resume Ready" heading, which currently ends in `({resume?.suggestedRole})</span></h4>`, to:

```jsx
<h4 className='text-sm font-semibold text-white'>Resume Ready <span className='text-gray-400'>({resume?.label || resume?.suggestedRole})</span></h4>
```

and replace the upload hint, the `{resume ? ... : ...}` expression that currently says "Resume detected. Upload a new resume anytime to update your interview questions.", with:

```jsx
{resume
    ? "Uploading a resume adds it to your library and uses it for interviews from now on."
    : "Upload your resume to generate personalized interview questions."
}
```

- [ ] **Step 2: Extend the browser tests**

In `frontend/tests/ui.e2e.mjs`:

1. Change `import { fileURLToPath } from "node:url";` to:

```js
import { fileURLToPath, pathToFileURL } from "node:url";
```

2. Directly below `const KEEP = process.argv.includes("--keep-data");` add:

```js
/** A job the test PDF (a Node.js backend developer) shares no skill with. */
const DATA_ANALYST_JOB = [
  "Data Analyst Intern at a retail analytics team.",
  "Build dashboards in Power BI and Tableau, clean data with Python and Pandas, and analyse trends in Excel.",
  "Present insights using statistics and data visualization, and automate weekly reporting for leadership reviews.",
  "Experience with NumPy and Jupyter notebooks is a plus.",
].join(" ");

/** A job the test PDF fits well. */
const BACKEND_JOB = [
  "Backend Developer (Node.js) at a fintech startup.",
  "Build REST APIs with Node.js and Express, model data in MongoDB, cache with Redis, and ship services in Docker.",
  "Write clean JavaScript, design microservices, and use Git for version control.",
  "Experience with AWS and Kubernetes is a plus. You will work closely with frontend and product teams.",
].join(" ");
```

3. Replace the whole `runJdMatchTests` function with:

```js
const runJdMatchTests = async (page) => {
  suite("JD match");

  resetDiagnostics();
  await page.goto(`${APP}/jd-match`, { waitUntil: "networkidle" });

  await test("JD match page renders", async () => {
    await page.waitForSelector("text=/Match your resume/i", { timeout: 10000 });
  });

  await test("an account without resumes is offered a free upload", async () => {
    // The seeded dev account has never uploaded a resume.
    await page.waitForSelector("text=/No resumes yet/i", { timeout: 10000 });
    await page.waitForSelector("text=/Upload a PDF · free/i", { timeout: 5000 });
  });

  await test("the analyse button stays disabled without a resume and a full job description", async () => {
    const button = page.locator("button:has-text('Analyze Match')");
    assert(await button.isDisabled(), "the button should start disabled");

    await page.locator("textarea").first().fill("Too short to be a real job description.");
    assert(await button.isDisabled(), "a very short description must not enable the button");
  });

  await test("uploading a PDF adds it to the picker, selected, without spending coins", async () => {
    const { buildTestPdf } = await import(
      pathToFileURL(path.join(REPO, "backend", "tests", "fixtures", "build-test-pdf.mjs")).href
    );

    // Read first: earlier suites (the builder's AI tools, for one) may already have spent coins.
    const balance = async () => (await (await page.request.get(`${API}/api/me`)).json()).user?.interviewCoin ?? null;
    const before = await balance();

    await page.locator("input[type=file]").first().setInputFiles({
      name: "priya-backend.pdf",
      mimeType: "application/pdf",
      buffer: buildTestPdf(),
    });

    await page.waitForSelector("[role=radio][aria-checked=true]:has-text('priya-backend')", { timeout: 20000 });

    const after = await balance();

    assert(before !== null && after === before, `adding a resume must be free: ${before} coins before, ${after} after`);
  });

  await test("the free keyword check asks before matching an unrelated job", async () => {
    await page.locator("textarea").first().fill(DATA_ANALYST_JOB);
    await page.waitForSelector("text=/looks unrelated to the job/i", { timeout: 15000 });

    await page.locator("button:has-text('Analyze Match')").click();
    await page.waitForSelector("text=/Match an unrelated resume anyway/i", { timeout: 5000 });

    // Back out without spending anything.
    await page.locator("button:has-text('Choose another resume')").click();
    await page.waitForSelector("button:has-text('Analyze Match')", { timeout: 5000 });
  });

  await test("a fitting job shows the overlap and names the resume being matched", async () => {
    await page.locator("textarea").first().fill(BACKEND_JOB);
    await page.waitForSelector("text=/Good keyword overlap/i", { timeout: 15000 });
    await page.waitForSelector("text=/Matching against/i", { timeout: 5000 });
  });

  await test("JD match logs no errors", async () => {
    assertClean("jd match");
  });

  await shot(page, "jd-match");
};

const runScorerLibraryTests = async (page, userId) => {
  suite("Resume scorer library");

  resetDiagnostics();
  await page.goto(`${APP}/scorer`, { waitUntil: "networkidle" });

  await test("the resume added on the JD Match page is listed, unscored", async () => {
    await page.waitForSelector("text=/Your resumes \\(1 of 5\\)/i", { timeout: 10000 });
    await page.waitForSelector("button:has-text('Score this resume')", { timeout: 10000 });
  });

  await test("scorer library logs no errors", async () => {
    assertClean("scorer library");
  });

  await shot(page, "resume-scorer-library");

  // Later suites expect an account without a resume. `test` records failures
  // instead of throwing, so this runs even when a check above failed.
  if (userId) seedScorerReport(userId, { remove: true });
};
```

4. In `main`, directly below `await runJdMatchTests(page);` add:

```js
    await runScorerLibraryTests(page, userId);
```

- [ ] **Step 3: Run the browser suite**

Make sure no other e2e or UI run is in progress. Start the stack as described at the top of `frontend/tests/ui.e2e.mjs` (backend on 8000 with `FRONTEND_URL=http://localhost:5174`, Vite on 5174), then:

Run: `cd frontend && npm run test:ui`
Expected: `0 failed`. The "JD match" suite shows 7 PASS lines, "Resume scorer library" shows 2, and the scorer and interview suites still pass unchanged.

- [ ] **Step 4: Checkpoint**

Run: `cd frontend && npm run test:unit && npm run lint && npm run build`
Expected: all pass.

---

### Task 15: Documentation and final verification

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Update the introduction**

In `README.md`, replace the first two lines of the introduction:

```text
AI interview preparation: upload a resume, get it ATS-scored, match it against a
job description, run a voice-driven mock interview with an AI avatar (choose the
```

with:

```text
AI interview preparation: keep up to five resumes, get them ATS-scored, match any
of them against a job description (after a free keyword check), run a voice-driven
mock interview with an AI avatar (choose the
```

- [ ] **Step 2: Update the service table and prices**

Replace the `resume` row of the service table with:

```text
| `resume` | PDF text extraction, a resume library (up to five per account, one default), ATS analysis, job-description matching with a free keyword preview, AI writing assistant |
```

In the coin price table, directly below `| Resume analysis | 10 |`, add:

```text
| Adding a resume without analysis, JD match keyword preview | free |
```

- [ ] **Step 3: Mention the new end-to-end coverage**

In the "Testing" section, replace `analysis, the full interview lifecycle, roadmap generation and ownership,` with:

```text
analysis, the resume library (default rules, ownership, the five-resume cap and the
free keyword preview), the full interview lifecycle, roadmap generation and ownership,
```

- [ ] **Step 4: Add the "Fifth pass" section**

The roadmap session already added `## Fourth pass: roadmap builder fixes` directly above `## Third pass: audit fixes`, and other sessions may have added passes since.
- Re-read the README's headings, and leave other sessions' sections as they are.
- Insert this section directly above the newest pass.
- If "Fifth pass" is already taken, use the next free number.

~~~markdown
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
~~~

- [ ] **Step 5: Add the deployment step**

In "Deploying to AWS", below the bullet that starts with `- Set \`NODE_ENV=production\``, add:

```text
- **Run the resume library migration once**, right after deploying the resume
  service (`node scripts/migrate-resume-library.mjs` with `MONGODB_URL` pointing at
  the production database). Until it has run, a second resume per account is refused.
```

- [ ] **Step 6: Full verification**

Run each, one at a time, and make sure no other e2e or UI run is in progress:

1. `cd backend && npm run test:unit`, expecting every test to pass. Phase 1 adds 20 library tests, 17 keyword tests, 1 migration test and 3 rate-lane tests.
2. `cd backend && npm test`, expecting `0 failed`. The full run makes real model calls. If the shared Groq or Gemini quota is used up (429 responses), run `npm run test:smoke` now and the full suite once the quota resets.
3. `cd frontend && npm run test:unit && npm run lint && npm run build`, expecting every unit test to pass (Phase 1 adds 3), no lint problems and a successful build.
4. The browser suite from Task 14, Step 3, expecting `0 failed`.

- [ ] **Step 7: Acceptance check with the reported account**

With the user watching, open `/jd-match` on the account from the original bug report:
1. The esports resume is listed (the migration made it the default) and is named "Esports Content Strategist / Gaming Community Manager".
2. Upload the backend developer resume with "Upload a PDF · free". The balance does not change.
3. Paste the backend job description. With the esports resume selected, the notice says the resume looks unrelated; with the backend resume selected, it shows the keyword overlap.
4. Match with the backend resume (10 coins). The report says "Matched against: <backend resume>", and history shows both matches with their resume names.

---

## Handoff to Phase 2

Phase 2 (`2026-09-13-jd-match-2-rich-report.md`) reuses `lib/keywords.js` for a stable keyword score, `resumeLabel` for report headers, and replaces `frontend/src/components/jdMatch/MatchResult.jsx` with the richer report.
