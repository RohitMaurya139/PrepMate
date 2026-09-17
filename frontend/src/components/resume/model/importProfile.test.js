import { test } from "node:test";
import assert from "node:assert/strict";

import { resumeFromProfile } from "./importProfile.js";
import { isResumeEmpty, normaliseResume } from "./schema.js";

/** Predictable ids, so tests can tell generated ones apart. */
const idSequence = () => {
  let next = 0;
  return () => `gen-${(next += 1)}`;
};

/** What POST /api/resume/builder-import returns: the version 2 shape, without ids or settings. */
const PROFILE = {
  contact: {
    name: "Test Candidate",
    email: "candidate@example.invalid",
    phone: "+91 90000 00000",
    location: "Pune",
    linkedin: "linkedin.com/in/test-candidate",
    github: "github.com/testcandidate",
    links: [],
  },
  summary: "Final-year Computer Science student with two software internships.",
  skillGroups: [{ label: "Languages", skills: ["JavaScript", "gRPC"] }],
  experience: [
    {
      role: "Software Development Intern",
      company: "Acme Technologies",
      location: "Pune",
      start: "2025-01",
      end: "2025-06",
      current: false,
      dateText: "",
      bullets: [{ text: "Built 12 REST API endpoints in Node.js" }, { text: "Reduced response time by 35% with Redis caching" }],
    },
  ],
  projects: [
    {
      name: "InterviewIQ",
      techStack: "React, Node.js",
      repoUrl: "github.com/testcandidate/interviewiq",
      liveUrl: "",
      start: "",
      end: "",
      current: false,
      dateText: "",
      bullets: [{ text: "AI mock interview platform with voice answers" }],
    },
  ],
  education: [
    {
      institution: "Pune Institute of Engineering",
      degree: "B.Tech",
      field: "Computer Science",
      location: "",
      start: "2021",
      end: "2025",
      current: false,
      dateText: "",
      scoreType: "cgpa",
      score: "8.4",
    },
  ],
  certifications: [{ name: "AWS Certified Cloud Practitioner", issuer: "", date: "2024", link: "" }],
  achievements: [{ text: "First place, inter-college hackathon 2024" }],
  positions: [],
  coursework: "",
};

test("an imported profile becomes a builder resume, with a fresh id for every entry and bullet", () => {
  const resume = resumeFromProfile(PROFILE, { makeId: idSequence() });

  assert.equal(resume.contact.email, "candidate@example.invalid");
  assert.equal(resume.experience[0].role, "Software Development Intern");
  assert.deepEqual(
    resume.experience[0].bullets.map((bullet) => bullet.text),
    ["Built 12 REST API endpoints in Node.js", "Reduced response time by 35% with Redis caching"]
  );
  assert.equal(resume.education[0].score, "8.4");
  assert.deepEqual(resume.skillGroups[0].skills, ["JavaScript", "gRPC"], "labelled groups are kept as they are");

  const ids = [
    resume.experience[0].id,
    ...resume.experience[0].bullets.map((bullet) => bullet.id),
    resume.projects[0].id,
    resume.education[0].id,
    resume.certifications[0].id,
  ];

  assert.ok(ids.every((id) => /^gen-\d+$/.test(id)), ids.join(", "));
  assert.equal(new Set(ids).size, ids.length);
});

test("the current layout is kept, filled optional sections are added, and nothing imported is hidden", () => {
  const { settings } = normaliseResume({
    customSections: [{ id: "c1", title: "Languages" }],
    settings: {
      template: "modern",
      accent: "#0f766e",
      paper: "Letter",
      density: 2,
      hidden: ["experience"],
      headings: { experience: "Internships" },
      sectionOrder: ["projects", "custom:c1", "positions"],
    },
  });

  const resume = resumeFromProfile(PROFILE, { settings });

  assert.equal(resume.settings.template, "modern");
  assert.equal(resume.settings.accent, "#0f766e");
  assert.equal(resume.settings.paper, "Letter");
  assert.equal(resume.settings.density, 2);
  assert.deepEqual(resume.settings.headings, { experience: "Internships" });
  assert.deepEqual(resume.settings.hidden, []);
  assert.deepEqual(resume.customSections, [], "custom sections are replaced along with everything else");
  assert.deepEqual(resume.settings.sectionOrder, [
    "projects",
    "positions",
    "summary",
    "education",
    "skills",
    "experience",
    "certifications",
    "achievements",
  ]);
});

test("skills that arrive without group labels are sorted into groups", () => {
  const resume = resumeFromProfile({ skillGroups: [{ label: "", skills: ["React", "Python", "MongoDB"] }] });

  assert.deepEqual(Object.fromEntries(resume.skillGroups.map((group) => [group.label, group.skills])), {
    Languages: ["Python"],
    "Frameworks & Libraries": ["React"],
    Databases: ["MongoDB"],
  });
});

test("a malformed profile gives an empty resume, the target role is passed through, and settings never come from the server", () => {
  for (const bad of [null, "x", [], { experience: "nope" }]) {
    assert.equal(isResumeEmpty(resumeFromProfile(bad)), true, JSON.stringify(bad));
  }

  assert.equal(resumeFromProfile(PROFILE, { targetRole: "Backend Developer" }).targetRole, "Backend Developer");

  const sneaky = resumeFromProfile({ ...PROFILE, settings: { template: "compact" }, customSections: [{ title: "x" }] });
  assert.equal(sneaky.settings.template, "classic");
  assert.deepEqual(sneaky.customSections, []);
});
