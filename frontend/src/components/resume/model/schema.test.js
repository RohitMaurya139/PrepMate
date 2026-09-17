import { test } from "node:test";
import assert from "node:assert/strict";

import { fresherV2 } from "../../../../tests/fixtures/resumes.js";
import { CORE_SECTIONS } from "./layout.js";
import { CAPS, DEFAULT_ACCENT, emptyResume, isResumeEmpty, normaliseResume } from "./schema.js";

/** Predictable ids, so tests can tell generated ones apart. */
const idSequence = () => {
  let next = 0;
  return () => `gen-${(next += 1)}`;
};

test("an empty resume has every section and the default settings", () => {
  const resume = emptyResume();

  assert.equal(resume.contact.name, "");
  assert.deepEqual(resume.contact.links, []);

  for (const section of [
    "skillGroups",
    "experience",
    "projects",
    "education",
    "certifications",
    "achievements",
    "positions",
    "customSections",
  ]) {
    assert.deepEqual(resume[section], [], section);
  }

  assert.equal(resume.coursework, "");
  assert.deepEqual(resume.settings, {
    template: "classic",
    font: "auto",
    accent: DEFAULT_ACCENT,
    density: 0,
    paper: "A4",
    sectionOrder: CORE_SECTIONS,
    hidden: [],
    headings: {},
  });
  assert.equal(isResumeEmpty(resume), true);
});

test("unknown keys are dropped and wrongly typed values become empty", () => {
  const resume = normaliseResume(
    {
      isAdmin: true,
      contact: { name: "Priya", email: 42, extra: "x" },
      summary: ["not", "text"],
      experience: "nope",
      projects: [null, "x", { name: "Chat app", bullets: "nope", current: "yes" }],
    },
    { makeId: idSequence() }
  );

  assert.equal("isAdmin" in resume, false);
  assert.equal("extra" in resume.contact, false);
  assert.equal(resume.contact.name, "Priya");
  assert.equal(resume.contact.email, "");
  assert.equal(resume.summary, "");
  assert.deepEqual(resume.experience, []);
  assert.equal(resume.projects.length, 1);
  assert.equal(resume.projects[0].name, "Chat app");
  assert.deepEqual(resume.projects[0].bullets, []);
  assert.equal(resume.projects[0].current, false);
  assert.match(resume.projects[0].id, /^gen-\d+$/);
});

test("caps bound every list and long text", () => {
  const experience = Array.from({ length: CAPS.entries + 5 }, (_, entry) => ({
    id: `e${entry}`,
    role: "Intern",
    bullets: Array.from({ length: CAPS.bullets + 3 }, (__, bullet) => ({
      id: `b${bullet}`,
      text: "x".repeat(CAPS.bulletChars + 50),
    })),
  }));

  const resume = normaliseResume(
    {
      experience,
      summary: "s".repeat(CAPS.summaryChars + 10),
      customSections: [{ id: "c1", title: "t".repeat(CAPS.headingChars + 20) }],
      settings: { headings: { summary: "h".repeat(CAPS.headingChars + 20) } },
    },
    { makeId: idSequence() }
  );

  assert.equal(resume.experience.length, CAPS.entries);
  assert.equal(resume.experience[0].bullets.length, CAPS.bullets);
  assert.equal(resume.experience[0].bullets[0].text.length, CAPS.bulletChars);
  assert.equal(resume.summary.length, CAPS.summaryChars);
  assert.equal(resume.customSections[0].title.length, CAPS.headingChars);
  assert.equal(resume.settings.headings.summary.length, CAPS.headingChars);
});

test("missing or duplicate ids are replaced and existing ids are kept", () => {
  const resume = normaliseResume(
    { experience: [{ id: "keep", role: "A" }, { id: "keep", role: "B" }, { role: "C" }] },
    { makeId: idSequence() }
  );

  const ids = resume.experience.map((entry) => entry.id);

  assert.equal(ids[0], "keep");
  assert.equal(new Set(ids).size, 3);
});

test("dates must look like YYYY or YYYY-MM and score types come from an allow-list", () => {
  const resume = normaliseResume(
    {
      education: [{ institution: "PIE", start: "2021", end: "2025-13", scoreType: "gpa", score: "8.4" }],
      experience: [{ role: "Intern", start: "2024-05", end: "2024-07", current: true }],
    },
    { makeId: idSequence() }
  );

  const [education] = resume.education;
  assert.deepEqual([education.start, education.end, education.scoreType, education.score], ["2021", "", "", "8.4"]);

  const [experience] = resume.experience;
  assert.deepEqual([experience.start, experience.end, experience.current], ["2024-05", "2024-07", true]);
});

test("settings are repaired: template, font, accent, density, paper, order, hidden and headings", () => {
  const { settings } = normaliseResume(
    {
      customSections: [{ id: "c1", title: "Volunteering", items: [] }],
      settings: {
        template: "fancy",
        font: "comic-sans",
        accent: "red",
        density: 7.4,
        paper: "Legal",
        sectionOrder: ["projects", "bogus", "projects", "custom:c1", "custom:missing"],
        hidden: ["skills", "nope", "skills"],
        headings: { experience: "Internships", bogus: "x", summary: "" },
      },
    },
    { makeId: idSequence() }
  );

  assert.equal(settings.template, "classic");
  assert.equal(settings.font, "auto");
  assert.equal(settings.accent, DEFAULT_ACCENT);
  assert.equal(settings.density, 3);
  assert.equal(settings.paper, "A4");
  assert.deepEqual(settings.sectionOrder, ["projects", "custom:c1", "summary", "education", "skills", "experience"]);
  assert.deepEqual(settings.hidden, ["skills"]);
  assert.deepEqual(settings.headings, { experience: "Internships" });
});

test("optional sections join the order once they hold something, and stay once added", () => {
  const filled = normaliseResume(
    {
      certifications: [{ name: "AWS Certified Cloud Practitioner" }],
      coursework: "Operating Systems",
      achievements: [],
      settings: { sectionOrder: ["education", "summary"] },
    },
    { makeId: idSequence() }
  );

  assert.deepEqual(filled.settings.sectionOrder, [
    "education",
    "summary",
    "skills",
    "experience",
    "projects",
    "certifications",
    "coursework",
  ]);

  const added = normaliseResume({ settings: { sectionOrder: ["positions"], hidden: ["positions", "achievements"] } });

  assert.deepEqual(added.settings.sectionOrder, ["positions", ...CORE_SECTIONS], "an added section stays while empty");
  assert.deepEqual(added.settings.hidden, ["positions"], "a section that isn't on the resume can't be hidden");

  const blankEntry = normaliseResume({ positions: [{}] }, { makeId: idSequence() });
  assert.equal(blankEntry.settings.sectionOrder.includes("positions"), true, "an added entry counts, even while blank");

  assert.equal(normaliseResume({ coursework: "   " }).settings.sectionOrder.includes("coursework"), false);
});

test("a valid accent is kept in lower case", () => {
  assert.equal(normaliseResume({ settings: { accent: "#0F766E" } }).settings.accent, "#0f766e");
});

test("skills keep their casing and duplicates are removed case-insensitively", () => {
  const resume = normaliseResume(
    {
      skillGroups: [
        { label: "Languages", skills: ["gRPC", "npm", " Next.js ", "", 42, "GRPC"] },
        { label: "Tools", skills: ["NPM", "Git"] },
      ],
    },
    { makeId: idSequence() }
  );

  assert.deepEqual(
    resume.skillGroups.map((group) => group.skills),
    [["gRPC", "npm", "Next.js"], ["Git"]]
  );
});

test("whitespace alone is empty, while any entry or real text is not", () => {
  const makeId = idSequence();

  assert.equal(isResumeEmpty(normaliseResume({ contact: { name: "   " } }, { makeId })), true);
  assert.equal(isResumeEmpty(normaliseResume({ contact: { github: "priya" } }, { makeId })), false);
  assert.equal(isResumeEmpty(normaliseResume({ achievements: [{ text: "Won a hackathon" }] }, { makeId })), false);
  assert.equal(isResumeEmpty(normaliseResume({ education: [{}] }, { makeId })), false, "an added entry counts");
});

test("normalising is idempotent for a complete resume", () => {
  const once = normaliseResume(fresherV2);

  assert.deepEqual(normaliseResume(once), once);
  assert.equal(once.experience[0].bullets[0].id, "e1:b0");
});
