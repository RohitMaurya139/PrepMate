import { test } from "node:test";
import assert from "node:assert/strict";

import { fullV2 } from "../../../../tests/fixtures/resumes.js";
import { docxBlocks } from "./docx.js";
import { normaliseResume } from "./schema.js";

const blocksOf = (raw) => docxBlocks(normaliseResume(raw));

const ofType = (blocks, type) => blocks.filter((block) => block.type === type);

test("the document follows the resume's visible sections, in order, under their printed headings", () => {
  const blocks = blocksOf({ ...fullV2, settings: { headings: { experience: "Internships" }, hidden: ["coursework"] } });

  assert.deepEqual(
    ofType(blocks, "heading").map((block) => block.text),
    [
      "Summary",
      "Education",
      "Technical Skills",
      "Internships",
      "Projects",
      "Certifications",
      "Achievements",
      "Positions of Responsibility",
      "Volunteering",
    ]
  );
});

test("the name and contact details come first, and the links work", () => {
  const blocks = blocksOf(fullV2);

  assert.deepEqual(blocks[0], { type: "name", text: "Priya Sharma" });
  assert.equal(blocks[1].type, "contact");
  assert.deepEqual(
    blocks[1].items.map((item) => item.href),
    ["mailto:priya.sharma@example.com", "tel:+919876543210", null, "https://linkedin.com/in/priya-sharma", "https://github.com/priyasharma"]
  );

  assert.equal(blocksOf({ summary: "Backend developer." })[0].type, "heading", "no name, no placeholder");
});

test("entries carry their dates, details, links and bullets as the sheet prints them", () => {
  const blocks = blocksOf(fullV2);
  const entries = ofType(blocks, "entry");

  const internship = entries.find((block) => block.title === "Software Development Intern");
  assert.deepEqual(internship, {
    type: "entry",
    title: "Software Development Intern",
    subtitle: "Acme Technologies Pvt. Ltd., Pune",
    dates: "Jan 2025 – Jun 2025",
    detail: "",
    links: [],
  });

  const afterInternship = blocks.slice(blocks.indexOf(internship) + 1, blocks.indexOf(internship) + 3);
  assert.deepEqual(
    afterInternship.map((block) => [block.type, block.text]),
    [
      ["bullet", "Built 12 REST API endpoints in Node.js and Express for the order management module"],
      ["bullet", "Reduced average API response time by 35% by adding Redis caching for product lookups"],
    ]
  );

  assert.deepEqual(entries.find((block) => block.title === "B.Tech in Computer Science and Engineering"), {
    type: "entry",
    title: "B.Tech in Computer Science and Engineering",
    subtitle: "Pune Institute of Engineering, Pune",
    dates: "2021 – 2025",
    detail: "CGPA: 8.4/10",
    links: [],
  });

  assert.deepEqual(entries.find((block) => block.title === "InterviewIQ").links, [
    { text: "github.com/priyasharma/interviewiq", href: "https://github.com/priyasharma/interviewiq" },
  ]);

  assert.deepEqual(entries.find((block) => block.title === "AWS Certified Cloud Practitioner"), {
    type: "entry",
    title: "AWS Certified Cloud Practitioner",
    subtitle: "Amazon Web Services",
    dates: "Aug 2024",
    detail: "",
    links: [{ text: "credly.com/badges/example-badge", href: "https://www.credly.com/badges/example-badge" }],
  });
});

test("skills print as labelled lines, and achievements and custom items as bullets", () => {
  const blocks = blocksOf(fullV2);

  assert.deepEqual(ofType(blocks, "skills")[0], { type: "skills", label: "Languages", text: "JavaScript, TypeScript, Python, C++" });
  assert.ok(ofType(blocks, "bullet").some((block) => block.text.startsWith("First place among 120 teams")));
  assert.ok(ofType(blocks, "bullet").some((block) => block.text.startsWith("Taught weekly coding classes")));
  assert.ok(ofType(blocks, "paragraph").some((block) => block.text.startsWith("Data Structures and Algorithms")));
});
