import { test } from "node:test";
import assert from "node:assert/strict";

import {
  MAX_UPLOAD_BYTES,
  assistContextFor,
  assistSectionFor,
  checksLabel,
  deltaLabel,
  fileProblem,
  gainLabel,
  hasReport,
  placeholderParts,
  profileRows,
  scoreDelta,
  splitIssues,
  stageAt,
  summariseChecks,
} from "./reportView.js";

test("only resumes analysed with the marking scheme count as having a report", () => {
  assert.equal(hasReport(null), false);
  assert.equal(hasReport({ score: 78, strengths: ["x"] }), false, "an old analysis has no report");
  assert.equal(hasReport({ report: { categories: [] } }), false);
  assert.equal(hasReport({ report: { categories: [{ id: "ats", marks: 15, max: 15 }] } }), true);
});

test("checks are counted and labelled worst first", () => {
  const counts = summariseChecks([{ status: "fail" }, { status: "warn" }, { status: "pass" }, { status: "pass" }, { status: "odd" }]);

  assert.deepEqual(counts, { fail: 1, warn: 1, pass: 2 });
  assert.equal(checksLabel(counts), "1 to fix · 1 to check · 2 passed");
  assert.equal(checksLabel({ fail: 0, warn: 0, pass: 9 }), "9 passed");
});

test("the fix list shows the top five and keeps the rest", () => {
  const issues = Array.from({ length: 7 }, (_, index) => ({ id: String(index) }));
  const { top, more } = splitIssues(issues);

  assert.equal(top.length, 5);
  assert.deepEqual(more.map((issue) => issue.id), ["5", "6"]);
});

test("gains read as marks and zero gains stay silent", () => {
  assert.equal(gainLabel(8), "+8 marks");
  assert.equal(gainLabel(1), "+1 mark");
  assert.equal(gainLabel(0), "");
  assert.equal(gainLabel(undefined), "");
});

test("the change since the last upload is signed, and absent for a first analysis", () => {
  assert.equal(scoreDelta({ score: 56 }), null);

  const delta = scoreDelta({ score: 56, previous: { score: 48, analysedAt: "2026-09-02T10:00:00.000Z" } });
  assert.equal(delta.change, 8);
  assert.equal(deltaLabel(delta), "+8 since then");
  assert.equal(deltaLabel({ change: -3 }), "−3 since then");
  assert.equal(deltaLabel({ change: 0 }), "Same as last time");
});

test("rewrite placeholders are split out for highlighting", () => {
  assert.deepEqual(placeholderParts("Fixed [number] bugs in [weeks]."), [
    { text: "Fixed ", placeholder: false },
    { text: "[number]", placeholder: true },
    { text: " bugs in ", placeholder: false },
    { text: "[weeks]", placeholder: true },
    { text: ".", placeholder: false },
  ]);
});

test("dropped files are checked for type and size before upload", () => {
  assert.equal(fileProblem({ name: "resume.pdf", type: "application/pdf", size: 1_000 }), null);
  assert.equal(fileProblem({ name: "resume.PDF", type: "", size: 1_000 }), null, "some systems send no MIME type");
  assert.match(fileProblem({ name: "resume.docx", type: "application/msword", size: 1_000 }), /Only PDF/);
  assert.match(fileProblem({ name: "big.pdf", type: "application/pdf", size: MAX_UPLOAD_BYTES + 1 }), /20 MB/);
  assert.match(fileProblem(null), /Choose a PDF/);
});

test("progress stages advance with time and hold on the last one", () => {
  assert.equal(stageAt(0), 0);
  assert.equal(stageAt(2_000), 1);
  assert.equal(stageAt(60_000), 3);
});

test("profile rows list what was read and drop empty values", () => {
  const rows = profileRows({
    name: "Riya",
    email: "riya@example.com",
    phone: "",
    location: "Pune",
    links: [],
    education: [{ degree: "B.Tech", field: "CSE", institution: "SPPU", start: "2022", end: "2026", score: "8.1" }],
    experience: [{ role: "Intern", company: "BrightLeaf", start: "Jun 2025", end: "Aug 2025", bullets: ["a", "b", "c"] }],
    projects: [{ name: "Canteen app", stack: ["React", "Node.js"] }],
    skills: { technical: ["React"], tools: ["Git"], soft: ["Team player"] },
    certifications: ["NPTEL Java"],
    achievements: [],
  });

  const byLabel = Object.fromEntries(rows.map((row) => [row.label, row.values]));

  assert.deepEqual(byLabel.Contact, ["Riya · riya@example.com · Pune"]);
  assert.deepEqual(byLabel.Links, [], "no links means an empty row the page marks as not found");
  assert.deepEqual(byLabel.Education, ["B.Tech · CSE · SPPU · 2022–2026 · 8.1"]);
  assert.deepEqual(byLabel.Experience, ["Intern · BrightLeaf · Jun 2025–Aug 2025 · 3 bullets"]);
  assert.deepEqual(byLabel.Projects, ["Canteen app · React, Node.js"]);
  assert.deepEqual(byLabel.Skills, ["React, Git"], "soft skills aren't listed as skills");
  assert.deepEqual(byLabel.Achievements, []);
});

test("the writing assistant is offered only for quoted summary, experience or project lines", () => {
  const profile = {
    summary: "Seeking a challenging position in a reputed organization where I can utilize my skills.",
    experience: [{ role: "Intern", company: "BrightLeaf", bullets: ["Responsible for making web pages for the company website."] }],
    projects: [{ name: "Canteen app", bullets: ["I developed a web app where students can order food from the canteen."] }],
    skills: { technical: ["React"], tools: ["Git"] },
    education: [{ degree: "B.Tech", field: "CSE", institution: "SPPU" }],
  };

  assert.equal(assistSectionFor({ evidence: "Seeking a challenging position in a reputed organization" }, profile), "summary");
  assert.equal(assistSectionFor({ evidence: "Responsible for making web pages for the company website." }, profile), "experience");
  assert.equal(assistSectionFor({ evidence: "I developed a web app where students can order food from the canteen." }, profile), "project");
  assert.equal(assistSectionFor({ evidence: "Date of Birth: 14/03/2004 | Father's Name: Rajesh" }, profile), null, "not a rewritable section");
  assert.equal(assistSectionFor({ evidence: "Too short" }, profile), null);
  assert.equal(assistSectionFor({ evidence: "" }, profile), null);

  assert.deepEqual(assistContextFor(profile), {
    skills: "React, Git",
    experienceTitles: "Intern at BrightLeaf",
    projectNames: "Canteen app",
    education: "B.Tech, CSE, SPPU",
  });
});

import { bandNote, pagesLabel, passLabel, topFixCount } from "./reportView.js";

test("the checks panel heads its list with passes out of the total", () => {
  assert.equal(passLabel({ fail: 1, warn: 1, pass: 9 }), "9 of 11 pass");
  assert.equal(passLabel({ fail: 0, warn: 0, pass: 7 }), "7 of 7 pass");
});

test("the band note points at the next band, or says this is the top one", () => {
  assert.equal(bandNote("Good"), "Interview-ready starts at 85");
  assert.equal(bandNote("Needs work"), "Interview-ready starts at 85");
  assert.equal(bandNote("Interview-ready"), "The top band, from 85");
});

test("the projection counts only the fixes actually listed", () => {
  assert.equal(topFixCount([1, 2, 3]), 3);
  assert.equal(topFixCount([1, 2, 3, 4, 5, 6, 7]), 5);
  assert.equal(topFixCount([]), 0);
});

test("the page count reads as words, and disappears when it is unknown", () => {
  assert.equal(pagesLabel(1), "one page");
  assert.equal(pagesLabel(2), "two pages");
  assert.equal(pagesLabel(null), "", "a re-score from stored text has no page count");
  assert.equal(pagesLabel(0), "");
});

import { formatDay, formatLongDay } from "./reportView.js";

test("dates read '16 Sep' and '16 September', never Intl's 'Sept'", () => {
  assert.equal(formatDay("2026-09-16T12:00:00Z"), "16 Sep");
  assert.equal(formatLongDay("2026-09-16T12:00:00Z"), "16 September");
  assert.equal(formatDay("not a date"), "");
});
