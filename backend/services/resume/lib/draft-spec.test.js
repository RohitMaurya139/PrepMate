import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { DRAFT_CAPS, MAX_DRAFT_BYTES, isDraftEmpty, sanitiseDraft } from "./draft-spec.js";

/** Predictable ids, so tests can tell generated ones apart. */
const idSequence = () => {
  let next = 0;
  return () => `gen-${(next += 1)}`;
};

const refusedWith = (statusCode, code) => (error) => error?.statusCode === statusCode && error?.code === code;

const FRONTEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../frontend");
const FRONTEND_SCHEMA = path.join(FRONTEND, "src/components/resume/model/schema.js");
const FRONTEND_FIXTURES = path.join(FRONTEND, "tests/fixtures/resumes.js");

test("unknown keys are dropped, text is clamped and lists are capped", () => {
  const draft = sanitiseDraft(
    {
      isAdmin: true,
      contact: { name: "Priya", email: 42, extra: "x" },
      summary: "s".repeat(DRAFT_CAPS.summaryChars + 10),
      experience: Array.from({ length: DRAFT_CAPS.entries + 3 }, (_, index) => ({
        id: `e${index}`,
        role: "Intern",
        bullets: Array.from({ length: DRAFT_CAPS.bullets + 2 }, () => ({ text: "x".repeat(DRAFT_CAPS.bulletChars + 5) })),
      })),
    },
    { makeId: idSequence() }
  );

  assert.equal("isAdmin" in draft, false);
  assert.equal("extra" in draft.contact, false);
  assert.equal(draft.contact.email, "");
  assert.equal(draft.summary.length, DRAFT_CAPS.summaryChars);
  assert.equal(draft.experience.length, DRAFT_CAPS.entries);
  assert.equal(draft.experience[0].bullets.length, DRAFT_CAPS.bullets);
  assert.equal(draft.experience[0].bullets[0].text.length, DRAFT_CAPS.bulletChars);
  assert.match(draft.experience[0].bullets[0].id, /^gen-\d+$/);
});

test("dates, score types, skills and links follow the builder's rules", () => {
  const draft = sanitiseDraft(
    {
      education: [{ institution: "PIE", start: "2021", end: "2025-13", scoreType: "gpa", score: "8.4" }],
      skillGroups: [
        { label: "Languages", skills: ["gRPC", " npm ", "GRPC", 42] },
        { label: "Tools", skills: ["NPM", "Git"] },
      ],
      contact: { links: [{ label: "Portfolio", url: "priya.dev" }, {}, { url: "a" }, { url: "b" }] },
    },
    { makeId: idSequence() }
  );

  const [education] = draft.education;

  assert.deepEqual([education.start, education.end, education.scoreType, education.score], ["2021", "", "", "8.4"]);
  assert.deepEqual(
    draft.skillGroups.map((group) => group.skills),
    [["gRPC", "npm"], ["Git"]]
  );
  assert.equal(draft.contact.links.length, DRAFT_CAPS.extraLinks);
});

test("settings are limited to known templates, fonts, papers and densities, with the core sections always in the order", () => {
  const { settings } = sanitiseDraft({
    settings: {
      template: "fancy",
      font: "comic-sans",
      accent: "red",
      density: 9,
      paper: "Legal",
      sectionOrder: ["bogus", "coursework"],
      hidden: ["skills", "positions"],
      headings: { experience: "Internships", bogus: "x" },
    },
  });

  assert.equal(settings.template, "classic");
  assert.equal(settings.font, "auto");
  assert.equal(settings.accent, "#1f3a8a");
  assert.equal(settings.density, 3);
  assert.equal(settings.paper, "A4");
  assert.deepEqual(settings.sectionOrder, ["coursework", "summary", "education", "skills", "experience", "projects"]);
  assert.deepEqual(settings.hidden, ["skills"]);
  assert.deepEqual(settings.headings, { experience: "Internships" });
});

test("anything but an object is refused", () => {
  for (const raw of [null, undefined, "resume", 42, []]) {
    assert.throws(() => sanitiseDraft(raw), refusedWith(400, "DRAFT_INVALID"), String(raw));
  }
});

test("a draft over 200 KB is refused before any work is done on it", () => {
  assert.equal(MAX_DRAFT_BYTES, 200_000);
  assert.throws(() => sanitiseDraft({ summary: "x".repeat(MAX_DRAFT_BYTES) }), refusedWith(413, "DRAFT_TOO_LARGE"));
});

test("a draft with nothing to score or tailor counts as empty, whatever its contact details and settings", () => {
  assert.equal(isDraftEmpty(sanitiseDraft({})), true);
  assert.equal(isDraftEmpty(sanitiseDraft({ contact: { name: "Priya", email: "priya@example.com" }, settings: { template: "modern" } })), true);
  assert.equal(isDraftEmpty(sanitiseDraft({ experience: [{}] })), true, "a blank entry has nothing in it");
  assert.equal(isDraftEmpty(sanitiseDraft({ summary: "Backend developer" })), false);
  assert.equal(isDraftEmpty(sanitiseDraft({ experience: [{ role: "Intern" }] })), false);
  assert.equal(isDraftEmpty(sanitiseDraft({ skillGroups: [{ skills: ["Go"] }] })), false);
});

test(
  "drafts are normalised exactly as the builder normalises them",
  { skip: fs.existsSync(FRONTEND_SCHEMA) && fs.existsSync(FRONTEND_FIXTURES) ? false : "the frontend is not checked out next to the backend" },
  async () => {
    const { normaliseResume } = await import(pathToFileURL(FRONTEND_SCHEMA).href);
    const fixtures = await import(pathToFileURL(FRONTEND_FIXTURES).href);

    const messy = {
      isAdmin: true,
      contact: { name: "Priya", email: 42, links: [{ label: "Site", url: "priya.dev" }, {}] },
      summary: ["not", "text"],
      skillGroups: [{ label: "Languages", skills: ["gRPC", "GRPC", " npm "] }],
      experience: [
        { id: "keep", role: "A", bullets: [{ text: "one" }, "two"] },
        { id: "keep", role: "B", current: "yes", start: "2024-13" },
      ],
      certifications: [{ name: "AWS", date: "2024-08", link: "credly.com/x" }],
      positions: [{}],
      coursework: "   ",
      customSections: [{ id: "c1", title: "Volunteering", items: [{ text: "Taught" }, null] }, "nope"],
      settings: {
        template: "modern",
        font: "inter",
        accent: "#0F766E",
        density: 2.4,
        paper: "Letter",
        sectionOrder: ["projects", "custom:c1", "bogus", "achievements"],
        hidden: ["skills", "certifications", "coursework"],
        headings: { experience: "Internships", summary: " ", "custom:c1": "Giving back" },
      },
    };

    const cases = [
      ["fresher", fixtures.fresherV2],
      ["full", fixtures.fullV2],
      ["long", fixtures.longV2],
      ["name only", fixtures.nameOnlyV2],
      ["messy", messy],
    ];

    for (const [name, raw] of cases) {
      assert.deepEqual(sanitiseDraft(raw, { makeId: idSequence() }), normaliseResume(raw, { makeId: idSequence() }), name);
    }
  }
);
