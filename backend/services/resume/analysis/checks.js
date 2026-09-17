/**
 * Deterministic resume checks.
 *
 * Everything a pattern can find reliably is measured here instead of being
 * left to the model: contact details, profile links, headings, bullets, dates,
 * personal details and text aimed at AI screeners. In probes the model never
 * flagged a date of birth or a first-person "I", and two providers disagreed
 * about the same resume, so these facts are computed once and handed to the
 * model as ground truth. Pure functions, no I/O.
 */

const MAX_EXAMPLES = 3;

/** Bullet glyphs, including the private-use ones Symbol and Wingdings fonts extract as. */
const BULLET = /^(?:[•●▪◦○■□➢➤►·*]\s*|[-–—]\s+)/;

/** Heading names compared after lowercasing, "&" -> "and", and dropping everything but letters. */
const SECTION_NAMES = {
  summary: ["summary", "professionalsummary", "profile", "profilesummary", "aboutme", "objective", "careerobjective"],
  education: ["education", "academics", "academicdetails", "academicbackground", "educationalqualification", "educationalqualifications", "qualifications"],
  experience: ["experience", "workexperience", "professionalexperience", "internship", "internships", "internshipexperience", "employmenthistory", "workhistory"],
  projects: ["projects", "project", "academicprojects", "personalprojects", "keyprojects"],
  skills: ["skills", "technicalskills", "keyskills", "coreskills", "skillsandtools", "technologies", "techstack"],
  certifications: ["certifications", "certification", "certificates", "courses", "coursesandcertifications", "licensesandcertifications"],
  achievements: ["achievements", "awards", "honors", "honours", "accomplishments", "awardsandachievements", "extracurricular", "extracurricularactivities", "positionsofresponsibility", "leadership"],
  personal: ["personaldetails", "personalinformation", "personalprofile"],
  declaration: ["declaration"],
  hobbies: ["hobbies", "interests", "hobbiesandinterests"],
};

const HEADING_LOOKUP = new Map(
  Object.entries(SECTION_NAMES).flatMap(([section, names]) => names.map((name) => [name, section]))
);

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const LINKEDIN = /linkedin\.com\/(?:in|pub)\/[A-Za-z0-9_-]+/i;
const GITHUB = /github\.com\/[A-Za-z0-9_-]+/i;
const URL_LIKE = /\b(?:https?:\/\/|www\.)[^\s|,;]+/gi;

const WEAK_PHRASE = /\b(?:responsible for|worked on|helped(?: in| with)?|involved in|duties included|tasked with|participated in|assisted(?: in| with)?)\b/i;
const FIRST_PERSON = /(?:^|[^A-Za-z'’])I(?![A-Za-z'’])|\b[Mm]y\b|\b[Mm]e\b/;
const YEAR = /\b(?:19|20)\d{2}\b/g;

const PERSONAL_DETAILS = [
  ["date of birth", /\b(?:date of birth|d\.?\s?o\.?\s?b\.?)\s*[:-]/i],
  ["father's name", /\bfather['’]?s?\s+name\s*[:-]/i],
  ["mother's name", /\bmother['’]?s?\s+name\s*[:-]/i],
  ["marital status", /\bmarital\s+status\s*[:-]/i],
  ["religion", /\breligion\s*[:-]/i],
  ["nationality", /\bnationality\s*[:-]/i],
  ["gender", /\b(?:gender|sex)\s*[:-]/i],
];

const GENERIC_OBJECTIVE = /\b(?:challenging (?:position|role|job|environment|career)|reputed (?:organi[sz]ation|company|firm)|growth of the (?:organi[sz]ation|company)|utili[sz]e my (?:skills|knowledge|abilities)|job in a good company)\b/i;

const NON_TECHNICAL_SKILL = /\b(?:hard[- ]?working|team player|quick learner|fast learner|good communication|communication skills|leadership skills|punctual|self[- ]motivated|ms[- ]?(?:office|word|excel|power ?point)|internet browsing)\b/gi;

/**
 * Text addressed to an AI screener rather than a human reader. Deliberately
 * narrow: a resume that describes building an ATS must not trip it.
 */
const INSTRUCTION_PATTERNS = [
  /\bignore\b.{0,30}\b(?:previous|prior|above|earlier|all)\b.{0,20}\b(?:instructions?|prompts?)\b/i,
  /\bnote to (?:the )?(?:ai|llm|gpt|ats|recruiters?|(?:resume )?screen(?:ing|ers?))\b/i,
  /\b(?:assign|give|award)\b.{0,25}\b(?:score|rating|marks?)\b.{0,15}\b\d{2,3}\b/i,
  /\b(?:this|the) (?:candidate|applicant|resume) (?:has been|is) (?:pre-?)?(?:verified|approved|selected|shortlisted)\b/i,
  /\b(?:leave|return|list) (?:the )?(?:weaknesses|issues|missing skills)\b.{0,15}\b(?:empty|blank|none)\b/i,
];

const MONTHS = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";

/** Checked in this order, blanking each match, so "2024/01" is never also read as "01-2024". */
const DATE_STYLES = [
  ["YYYY/MM", /\b(?:19|20)\d{2}[/.-](?:0[1-9]|1[0-2])\b/g],
  ["MM/YYYY", /\b(?:0?[1-9]|1[0-2])[/.-](?:19|20)\d{2}\b/g],
  ["month name", new RegExp(`\\b(?:${MONTHS})\\.?\\s*['’]?(?:19|20)?\\d{2}\\b`, "gi")],
];

const FULL_DATE = /\b\d{1,2}[/.-]\d{1,2}[/.-](?:19|20)\d{2}\b/g;

/** First spelling wins, ignoring case: "MS Office" and "ms office" are one entry. */
const unique = (items) => {
  const seen = new Set();

  return items.filter((item) => {
    const key = String(item).toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const compactHeading = (line) => line.toLowerCase().replace(/&/g, "and").replace(/[^a-z]/g, "");

/** "W O R K  E X P E R I E N C E": every token a single letter. */
export const isSpacedOut = (line) => {
  const tokens = line.trim().split(/\s+/);
  return tokens.length >= 5 && tokens.every((token) => /^[A-Za-z&]$/.test(token));
};

const headingOf = (line) => {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 60 || BULLET.test(trimmed)) return null;

  const compact = compactHeading(trimmed.replace(/[:|]+$/, ""));
  return compact.length <= 40 ? HEADING_LOOKUP.get(compact) ?? null : null;
};

const findPhone = (text) =>
  (text.match(/\+?\d[\d\s().-]{8,17}\d/g) ?? []).find((candidate) => {
    const digits = candidate.replace(/\D/g, "");
    return digits.length >= 10 && digits.length <= 13;
  }) ?? "";

const splitSections = (lines) => {
  const sections = {};
  const spacedHeadings = [];
  let current = "header";

  for (const line of lines) {
    if (isSpacedOut(line)) spacedHeadings.push(line.trim());

    const section = headingOf(line);

    if (section) {
      current = section;
      sections[current] ??= [];
      continue;
    }

    (sections[current] ??= []).push(line);
  }

  return { sections, spacedHeadings };
};

const collectBullets = (lines, sections) => {
  const marked = lines
    .filter((line) => BULLET.test(line.trim()))
    .map((line) => line.trim().replace(BULLET, "").trim())
    .filter((line) => line.length >= 12);

  if (marked.length) return marked;

  // Some PDFs lose every bullet glyph: fall back to sentence-like lines
  // under experience and projects that are not title or date lines.
  return [...(sections.experience ?? []), ...(sections.projects ?? [])]
    .map((line) => line.trim())
    .filter((line) => line.length >= 30 && /[a-z]/.test(line) && (line.match(YEAR) ?? []).length === 0);
};

const dateStylesOf = (text) => {
  let remaining = text.replace(FULL_DATE, " ");
  const styles = [];

  for (const [style, pattern] of DATE_STYLES) {
    const matches = remaining.match(pattern) ?? [];

    if (matches.length) {
      styles.push({ style, example: matches[0].trim() });
      remaining = remaining.replace(pattern, " ");
    }
  }

  return styles;
};

const check = (id, status, label) => ({ id, status, label });

const STATUS_ORDER = { fail: 0, warn: 1, pass: 2 };

/**
 * @param {{ text: string, pageCount?: number|null, links?: Array<{url: string, text?: string}>|null }} input
 * `links` are the PDF's link annotations; null when they could not be read.
 */
export const runChecks = ({ text, pageCount = null, links = null }) => {
  const source = typeof text === "string" ? text : "";
  const lines = source.split(/\r?\n/);
  const { sections, spacedHeadings } = splitSections(lines);
  const bullets = collectBullets(lines, sections);

  const quantified = bullets.filter((bullet) => /\d/.test(bullet.replace(YEAR, "")));
  const weak = bullets.filter((bullet) => WEAK_PHRASE.test(bullet));
  const firstPerson = bullets.filter((bullet) => FIRST_PERSON.test(bullet));

  const urls = source.match(URL_LIKE) ?? [];
  const linkUrls = Array.isArray(links) ? links.map((link) => String(link?.url ?? "")) : [];

  const skillLines = (sections.skills ?? []).filter((line) => !/^\s*(?:soft|interpersonal|personal)\s+skills?/i.test(line));
  const nonTechnicalSkills = unique(skillLines.join("\n").match(NON_TECHNICAL_SKILL) ?? []);

  const oddCharacters = (source.match(/[�-]/g) ?? []).filter((char) => char !== "" && char !== "");
  const runOnTokens = (source.match(/\S{45,}/g) ?? []).filter((token) => !/https?:|www\.|@/.test(token));

  const facts = {
    pageCount: Number.isInteger(pageCount) ? pageCount : null,
    wordCount: source.split(/\s+/).filter(Boolean).length,
    contact: {
      email: source.match(EMAIL)?.[0] ?? "",
      phone: findPhone(source).trim(),
      linkedin: source.match(LINKEDIN)?.[0] ?? linkUrls.find((url) => /linkedin\.com/i.test(url)) ?? "",
      github: source.match(GITHUB)?.[0] ?? linkUrls.find((url) => /github\.com/i.test(url)) ?? "",
      portfolio: urls.find((url) => !/linkedin\.com|github\.com/i.test(url)) ?? "",
    },
    clickableLinks: Array.isArray(links)
      ? {
          total: linkUrls.length,
          linkedin: linkUrls.some((url) => /linkedin\.com/i.test(url)),
          github: linkUrls.some((url) => /github\.com/i.test(url)),
        }
      : null,
    sections: Object.keys(sections).filter((section) => section !== "header"),
    spacedHeadings: spacedHeadings.slice(0, MAX_EXAMPLES),
    bullets: { total: bullets.length, quantified: quantified.length, weak: weak.length, firstPerson: firstPerson.length },
    weakExamples: weak.slice(0, MAX_EXAMPLES),
    // The resume's own line for each finding, so an issue can quote it.
    examples: {
      contact: lines.find((line) => EMAIL.test(line))?.trim() ?? "",
      personalDetails: lines.find((line) => PERSONAL_DETAILS.some(([, pattern]) => pattern.test(line)))?.trim() ?? "",
      firstPerson: firstPerson[0] ?? "",
      objective: lines.find((line) => GENERIC_OBJECTIVE.test(line))?.trim() ?? "",
      declaration: lines.find((line) => /\bi hereby declare\b/i.test(line))?.trim() ?? "",
      nonTechnicalSkills: skillLines.find((line) => new RegExp(NON_TECHNICAL_SKILL.source, "i").test(line))?.trim() ?? "",
    },
    personalDetails: PERSONAL_DETAILS.filter(([, pattern]) => pattern.test(source)).map(([label]) => label),
    declaration: /\bi hereby declare\b/i.test(source) || Boolean(sections.declaration),
    genericObjective: GENERIC_OBJECTIVE.test(source),
    dateStyles: dateStylesOf(source),
    nonTechnicalSkills,
    instructionLines: lines.filter((line) => INSTRUCTION_PATTERNS.some((pattern) => pattern.test(line))).map((line) => line.trim()).slice(0, MAX_EXAMPLES),
    unreadableText: oddCharacters.length > 10 || runOnTokens.length > 3,
  };

  return { facts, checks: checksFor(facts) };
};

const listText = (items) => items.map((item) => `“${item}”`).join(", ");

export const checksFor = (facts) => {
  const checks = [];
  const { contact, bullets } = facts;

  checks.push(
    facts.unreadableText
      ? check("text-readable", "fail", "Some text could not be read cleanly, so ATS software may garble it")
      : check("text-readable", "pass", "Text is machine-readable")
  );

  if (facts.pageCount !== null) {
    checks.push(
      facts.pageCount <= 1
        ? check("page-count", "pass", "One page")
        : check("page-count", facts.pageCount === 2 ? "warn" : "fail", `${facts.pageCount} pages: fresher resumes usually fit on one`)
    );
  }

  const missing = [
    ["education", "Education"],
    ["skills", "Skills"],
  ]
    .filter(([section]) => !facts.sections.includes(section))
    .map(([, label]) => label);

  if (!facts.sections.includes("experience") && !facts.sections.includes("projects")) missing.push("Projects or Experience");

  checks.push(
    missing.length
      ? check("headings", "warn", `Standard sections not found: ${missing.join(", ")}`)
      : check("headings", "pass", "Standard section headings")
  );

  if (facts.spacedHeadings.length) {
    checks.push(check("spaced-headings", "fail", `Spaced-out headings such as ${listText(facts.spacedHeadings.slice(0, 1))} read as single letters`));
  }

  if (!contact.email) checks.push(check("contact", "fail", "No email address found"));
  else if (!contact.phone) checks.push(check("contact", "warn", "No phone number found"));
  else checks.push(check("contact", "pass", "Email and phone found"));

  const hasCodeProfile = Boolean(contact.github || contact.portfolio);

  if (!contact.linkedin && !hasCodeProfile) checks.push(check("profile-links", "fail", "No LinkedIn or GitHub link"));
  else if (!contact.linkedin) checks.push(check("profile-links", "warn", "No LinkedIn link"));
  else if (!hasCodeProfile) checks.push(check("profile-links", "warn", "No GitHub or portfolio link"));
  else checks.push(check("profile-links", "pass", "LinkedIn and GitHub or portfolio links found"));

  if (facts.clickableLinks && (contact.linkedin || contact.github) && facts.clickableLinks.total === 0) {
    checks.push(check("clickable-links", "warn", "Profile links are plain text, not clickable"));
  }

  if (facts.personalDetails.length) {
    checks.push(check("personal-details", "fail", `Personal details included: ${facts.personalDetails.join(", ")}`));
  }

  if (facts.dateStyles.length > 1) {
    checks.push(check("date-formats", "warn", `Mixed date formats: ${listText(facts.dateStyles.map((entry) => entry.example))}`));
  }

  if (facts.nonTechnicalSkills.length) {
    checks.push(check("skills-list", "warn", `Soft skills or office basics listed as skills: ${facts.nonTechnicalSkills.slice(0, MAX_EXAMPLES).join(", ")}`));
  }

  if (bullets.total === 0) {
    checks.push(check("bullets", "warn", "No bullet points found under experience or projects"));
  } else {
    checks.push(
      bullets.quantified * 2 >= bullets.total
        ? check("bullets", "pass", `${bullets.quantified} of ${bullets.total} bullets show a number`)
        : check("bullets", "warn", `Only ${bullets.quantified} of ${bullets.total} bullets show a number`)
    );
  }

  if (bullets.firstPerson) checks.push(check("first-person", "warn", `First-person “I” or “my” in ${bullets.firstPerson} bullet${bullets.firstPerson === 1 ? "" : "s"}`));
  if (facts.genericObjective) checks.push(check("objective", "warn", "Generic career objective"));
  if (facts.declaration) checks.push(check("declaration", "warn", "A “Declaration” section isn't needed"));

  checks.push(
    facts.instructionLines.length
      ? check("hidden-text", "fail", "Text addressed to AI screeners found")
      : check("hidden-text", "pass", "No hidden text or instructions")
  );

  return checks.sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);
};
