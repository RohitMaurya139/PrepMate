/**
 * Pure helpers behind the resume report page.
 *
 * No React and no browser APIs, so they run under `node --test`. The report
 * shape comes from the resume service (backend/services/resume/analysis/analyse.js).
 */

/** Analyses made before the marking scheme have no report: the page shows a simpler view for those. */
export const hasReport = (resume) =>
  Boolean(resume?.report && Array.isArray(resume.report.categories) && resume.report.categories.length);

export const summariseChecks = (checks = []) => {
  const counts = { fail: 0, warn: 0, pass: 0 };

  for (const check of checks) {
    if (check?.status in counts) counts[check.status] += 1;
  }

  return counts;
};

/** "9 of 11 pass", as the margin panel heads its list. */
export const passLabel = ({ fail, warn, pass }) => `${pass} of ${fail + warn + pass} pass`;

export const checksLabel = ({ fail, warn, pass }) =>
  [fail && `${fail} to fix`, warn && `${warn} to check`, pass && `${pass} passed`].filter(Boolean).join(" · ");

export const TOP_FIXES = 5;

export const splitIssues = (issues = [], top = TOP_FIXES) => ({ top: issues.slice(0, top), more: issues.slice(top) });

export const gainLabel = (gain) => (Number.isFinite(gain) && gain > 0 ? `+${gain} mark${gain === 1 ? "" : "s"}` : "");

export const SEVERITY_LABELS = Object.freeze({ high: "High", medium: "Medium", low: "Low" });

/** Where the next band starts, under the band name. Bands begin at 85, 70 and 50. */
export const bandNote = (band) => (band === "Interview-ready" ? "The top band, from 85" : "Interview-ready starts at 85");

/** How many of the listed fixes the projected score assumes. */
export const topFixCount = (issues = [], top = TOP_FIXES) => Math.min(top, issues.length);

/** "one page" / "two pages" for the header, or "" when the page count is unknown. */
export const pagesLabel = (pageCount) => {
  if (!Number.isFinite(pageCount) || pageCount < 1) return "";
  const words = ["", "one", "two", "three", "four", "five"];
  return `${words[pageCount] ?? pageCount} page${pageCount === 1 ? "" : "s"}`;
};

/** Change since the previous analysis, or null when this is the first one. */
export const scoreDelta = (report) => {
  const previous = report?.previous;

  if (!previous || !Number.isFinite(previous.score) || !Number.isFinite(report?.score)) return null;

  return { change: report.score - previous.score, previousScore: previous.score, analysedAt: previous.analysedAt };
};

export const deltaLabel = ({ change }) =>
  change === 0 ? "Same as last time" : `${change > 0 ? "+" : "−"}${Math.abs(change)} since then`;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/**
 * "16 Sep". Built by hand: Intl's en-IN and en-GB both spell September "Sept",
 * which the rest of the app does not.
 */
export const formatDay = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : `${date.getDate()} ${MONTHS[date.getMonth()].slice(0, 3)}`;
};

/** "16 September", for the report's kicker. */
export const formatLongDay = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : `${date.getDate()} ${MONTHS[date.getMonth()]}`;
};

/** "Fixed [number] bugs" -> parts, so the page can highlight what the candidate must fill in. */
export const placeholderParts = (text = "") =>
  String(text)
    .split(/(\[[^\]]+\])/g)
    .filter(Boolean)
    .map((part) => ({ text: part, placeholder: /^\[[^\]]+\]$/.test(part) }));

/** Mirrors the resume service's upload limit. */
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

/**
 * Why a chosen or dropped file can't be uploaded, or null when it can.
 * Dropping a file skips the input's accept filter, so this is the only check before upload.
 */
export const fileProblem = (file) => {
  if (!file) return "Choose a PDF first.";

  const looksLikePdf = file.type === "application/pdf" || /\.pdf$/i.test(String(file.name ?? ""));

  if (!looksLikePdf) return "Only PDF files can be analysed. Export your resume as a PDF and try again.";
  if (file.size > MAX_UPLOAD_BYTES) return "This PDF is larger than 20 MB. Export a smaller copy and try again.";

  return null;
};

/**
 * Progress shown while an analysis runs. Timings are rough; the last stage holds
 * until the reply arrives. The design's copy said "the eleven structural checks",
 * but most checks are only added when they find something, so the count varies
 * from resume to resume and is not claimed here.
 */
export const ANALYSIS_STAGES = Object.freeze([
  { label: "Read the PDF and its links", afterMs: 0 },
  { label: "Ran the structural checks", afterMs: 1_500 },
  { label: "Rating impact, projects and skills", afterMs: 4_000 },
  { label: "Adding up the marks", afterMs: 9_000 },
]);

export const stageAt = (elapsedMs) =>
  ANALYSIS_STAGES.reduce((current, stage, index) => (elapsedMs >= stage.afterMs ? index : current), 0);

const comparable = (value) => String(value ?? "").toLowerCase().replace(/\s+/g, " ").trim();

const containsLine = (candidate, quote) => {
  const text = comparable(candidate);
  return text.length >= 10 && (text.includes(quote) || quote.includes(text));
};

/** The writing assistant needs at least this much real text to rewrite (the resume service's minimum). */
export const ASSIST_MIN_CHARS = 20;

/**
 * Which writing-assistant section can rewrite an issue's quoted line: "summary",
 * "experience", "project", or null when the quote is too short or not from those sections.
 */
export const assistSectionFor = (issue, profile) => {
  const quote = comparable(issue?.evidence);

  if (quote.length < ASSIST_MIN_CHARS || !profile) return null;
  if (containsLine(profile.summary, quote)) return "summary";

  const inBullets = (entries) => (entries ?? []).some((entry) => (entry?.bullets ?? []).some((bullet) => containsLine(bullet, quote)));

  if (inBullets(profile.experience)) return "experience";
  if (inBullets(profile.projects)) return "project";

  return null;
};

const clip = (value) => value.slice(0, 300);

/** The short, flat context the writing assistant accepts, built from the parsed profile. */
export const assistContextFor = (profile) => ({
  skills: clip([...(profile?.skills?.technical ?? []), ...(profile?.skills?.tools ?? [])].join(", ")),
  experienceTitles: clip((profile?.experience ?? []).map((entry) => [entry.role, entry.company].filter(Boolean).join(" at ")).filter(Boolean).join("; ")),
  projectNames: clip((profile?.projects ?? []).map((project) => project.name).filter(Boolean).join(", ")),
  education: clip((profile?.education ?? []).map((entry) => [entry.degree, entry.field, entry.institution].filter(Boolean).join(", ")).filter(Boolean).join("; ")),
});

const joined = (parts, separator = " · ") =>
  parts.filter((part) => typeof part === "string" && part.trim()).map((part) => part.trim()).join(separator);

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** Rows for "What the ATS read": what the scorer extracted, so a misread resume is noticed. */
export const profileRows = (profile) => {
  if (!profile) return [];

  const rows = [
    { label: "Contact", values: [joined([profile.name, profile.email, profile.phone, profile.location])] },
    { label: "Links", values: (profile.links ?? []).map((link) => link?.url) },
    {
      label: "Education",
      values: (profile.education ?? []).map((entry) =>
        joined([entry.degree, entry.field, entry.institution, joined([entry.start, entry.end], "–"), entry.score])
      ),
    },
    {
      label: "Experience",
      values: (profile.experience ?? []).map((entry) =>
        joined([entry.role, entry.company, joined([entry.start, entry.end], "–"), entry.bullets?.length ? plural(entry.bullets.length, "bullet") : ""])
      ),
    },
    {
      label: "Projects",
      values: (profile.projects ?? []).map((project) => joined([project.name, (project.stack ?? []).join(", ")])),
    },
    { label: "Skills", values: [joined([...(profile.skills?.technical ?? []), ...(profile.skills?.tools ?? [])], ", ")] },
    { label: "Certifications", values: profile.certifications ?? [] },
    { label: "Achievements", values: profile.achievements ?? [] },
  ];

  return rows.map((row) => ({ label: row.label, values: row.values.filter((value) => typeof value === "string" && value.trim()) }));
};
