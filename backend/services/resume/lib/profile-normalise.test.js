import { test } from "node:test";
import assert from "node:assert/strict";

import { PROFILE_CAPS, normaliseProfile } from "./profile-normalise.js";

const SOURCE = `TEST CANDIDATE
Pune, Maharashtra | +91 90000 00000 | candidate@example.invalid | linkedin.com/in/test-candidate | github.com/testcandidate

SUMMARY
Final-year Computer Science student with two software internships, experienced in building REST APIs with Node.js and dashboards with React.

EXPERIENCE
Software Development Intern, Acme Technologies Pvt. Ltd., Pune | Jan 2025 - Jun 2025
- Built 12 REST API endpoints in Node.js and Express for the order management module
- Reduced average API response time by 35% by adding Redis caching for product lookups

PROJECTS
InterviewIQ | React, Node.js, MongoDB | github.com/testcandidate/interviewiq
- AI mock interview platform with voice answers and instant feedback

EDUCATION
B.Tech, Computer Science and Engineering, Pune Institute of Engineering | 2021 - 2025 | CGPA 8.4/10
Class XII (CBSE), Kendriya Vidyalaya Pune | 2021 | 91%

TECHNICAL SKILLS
Languages: JavaScript, TypeScript, Python, C++
Frameworks: React, Next.js, Node.js, Express

CERTIFICATIONS AND ACHIEVEMENTS
AWS Certified Cloud Practitioner (2024)
First place, inter-college hackathon 2024`;

const REPLY = {
  contact: {
    name: "Test Candidate",
    email: "candidate@example.invalid",
    phone: "+91-90000-00000",
    location: "Pune, Maharashtra",
    linkedin: "https://linkedin.com/in/test-candidate",
    github: "github.com/testcandidate",
    links: [{ label: "Portfolio", url: "candidate.dev" }],
  },
  summary:
    "Final-year Computer Science student with two software internships, experienced in building REST APIs with Node.js and dashboards with React.",
  skillGroups: [
    { label: "Languages", skills: ["JavaScript", "TypeScript", "Python", "C++", "Rust", "Go"] },
    { label: "Frameworks", skills: ["React", "Next.js", "Node.js", "Express"] },
  ],
  experience: [
    {
      role: "Software Development Intern",
      company: "Acme Technologies Pvt. Ltd.",
      location: "Pune",
      start: "2025-01",
      end: "2025-06",
      current: false,
      dateText: "",
      bullets: [
        "Built 12 REST API endpoints in Node.js and Express for the order management module",
        "- Reduced average API response time by 35% by adding Redis caching for product lookups",
        "Improved conversion by 20% for 3,000 customers",
        "Led a team of engineers at Google",
      ],
    },
  ],
  projects: [
    {
      name: "InterviewIQ",
      techStack: "React, Node.js, MongoDB, Kubernetes",
      repoUrl: "github.com/testcandidate/interviewiq",
      liveUrl: "interviewiq.app",
      bullets: ["AI mock interview platform with voice answers and instant feedback"],
    },
  ],
  education: [
    {
      institution: "Pune Institute of Engineering",
      degree: "B.Tech",
      field: "Computer Science and Engineering",
      start: "2021",
      end: "2025",
      scoreType: "cgpa",
      score: "8.4",
    },
    { institution: "Kendriya Vidyalaya Pune", degree: "Class XII (CBSE)", end: "2021", scoreType: "percentage", score: "91" },
  ],
  certifications: [{ name: "AWS Certified Cloud Practitioner", issuer: "", date: "2024" }],
  achievements: ["First place, inter-college hackathon 2024", "Won the national coding olympiad"],
  positions: [],
  coursework: "",
};

const profile = normaliseProfile(REPLY, { sourceText: SOURCE });

test("contact details are kept only when they appear in the resume", () => {
  const { links, ...contact } = profile.contact;

  assert.deepEqual(contact, {
    name: "Test Candidate",
    email: "candidate@example.invalid",
    phone: "+91-90000-00000",
    location: "Pune, Maharashtra",
    linkedin: "https://linkedin.com/in/test-candidate",
    github: "github.com/testcandidate",
  });
  assert.deepEqual(links, [], "a portfolio link that is not in the resume is dropped");
});

test("bullets with invented numbers or content are dropped; grounded ones are kept without glyphs", () => {
  const [entry] = profile.experience;

  assert.deepEqual(
    [entry.role, entry.company, entry.location, entry.start, entry.end, entry.current],
    ["Software Development Intern", "Acme Technologies Pvt. Ltd.", "Pune", "2025-01", "2025-06", false]
  );
  assert.deepEqual(entry.bullets, [
    { text: "Built 12 REST API endpoints in Node.js and Express for the order management module" },
    { text: "Reduced average API response time by 35% by adding Redis caching for product lookups" },
  ]);
});

test("skills and tech-stack items the resume never mentions are dropped, casing kept", () => {
  assert.deepEqual(
    profile.skillGroups.map((group) => [group.label, group.skills]),
    [
      ["Languages", ["JavaScript", "TypeScript", "Python", "C++"]],
      ["Frameworks", ["React", "Next.js", "Node.js", "Express"]],
    ]
  );

  const [project] = profile.projects;
  assert.equal(project.techStack, "React, Node.js, MongoDB");
  assert.equal(project.repoUrl, "github.com/testcandidate/interviewiq");
  assert.equal(project.liveUrl, "", "a live link the resume never mentions is dropped");
});

test("education, certifications and achievements come through grounded", () => {
  assert.deepEqual(
    profile.education.map((entry) => [entry.degree, entry.field, entry.start, entry.end, entry.scoreType, entry.score]),
    [
      ["B.Tech", "Computer Science and Engineering", "2021", "2025", "cgpa", "8.4"],
      ["Class XII (CBSE)", "", "", "2021", "percentage", "91"],
    ]
  );
  assert.deepEqual(profile.certifications.map((item) => [item.name, item.date]), [["AWS Certified Cloud Practitioner", "2024"]]);
  assert.deepEqual(profile.achievements, [{ text: "First place, inter-college hackathon 2024" }]);
});

test("badly formatted dates are cleared, and a score the resume doesn't show is dropped", () => {
  const reply = {
    ...REPLY,
    experience: [{ ...REPLY.experience[0], start: "January 2025", end: "2031-02", dateText: "Jan 2025 - Jun 2025" }],
    education: [{ ...REPLY.education[0], score: "9.9" }],
  };

  const { experience, education } = normaliseProfile(reply, { sourceText: SOURCE });

  assert.deepEqual([experience[0].start, experience[0].end, experience[0].dateText], ["", "", "Jan 2025 - Jun 2025"]);
  assert.equal(education[0].score, "");
});

test("malformed replies give an empty profile", () => {
  for (const bad of [null, "text", [], 42, { experience: "nope", contact: [] }]) {
    const empty = normaliseProfile(bad, { sourceText: SOURCE });

    assert.equal(empty.contact.name, "");
    assert.deepEqual(empty.experience, []);
    assert.deepEqual(empty.skillGroups, []);
  }
});

test("lists are capped", () => {
  const reply = { ...REPLY, experience: Array.from({ length: PROFILE_CAPS.entries + 8 }, () => REPLY.experience[0]) };

  assert.equal(normaliseProfile(reply, { sourceText: SOURCE }).experience.length, PROFILE_CAPS.entries);
});
