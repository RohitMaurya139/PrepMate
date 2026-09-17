import { test } from "node:test";
import assert from "node:assert/strict";

import { lintBullet, lintResume, placeholderCount } from "./lint.js";
import { normaliseResume } from "./schema.js";

const codes = (findings) => findings.map((finding) => finding.code);

test("weak openers are flagged, whatever their case or bullet glyph", () => {
  for (const text of ["Worked on the payments API", "responsible for testing the app", "• Helped with the release", "Involved in code reviews"]) {
    assert.ok(codes(lintBullet(text)).includes("weak-opener"), text);
  }

  assert.ok(!codes(lintBullet("Built the payments API used by 3 teams")).includes("weak-opener"));
});

test("first person, long bullets and [X] placeholders are flagged, and a missing number is only a hint", () => {
  const firstPerson = lintBullet("I built the payments API for 3 teams");
  assert.ok(codes(firstPerson).includes("first-person"));
  assert.ok(!codes(lintBullet("Optimised disk I/O for 2 iOS apps")).includes("first-person"));

  const long = lintBullet(`Built ${"a very detailed and thorough ".repeat(8)}payments API for 3 teams`);
  assert.ok(codes(long).includes("too-long"));

  const placeholder = lintBullet("Reduced latency by [X]% with Redis caching");
  assert.equal(placeholder.find((finding) => finding.code === "placeholder")?.severity, "error");

  const noNumber = lintBullet("Built the payments API with Node.js");
  assert.equal(noNumber.find((finding) => finding.code === "no-number")?.severity, "info");
  assert.ok(noNumber.every((finding) => finding.message));
});

test("an empty bullet has no findings, and a strong one has none either", () => {
  assert.deepEqual(lintBullet(""), []);
  assert.deepEqual(lintBullet("   "), []);
  assert.deepEqual(lintBullet("Reduced average response time by 35% with Redis caching"), []);
});

test("the resume's findings point at each bullet, and placeholders are counted for the download warning", () => {
  const resume = normaliseResume({
    summary: "Backend developer who ships [X] APIs a month.",
    experience: [
      {
        id: "e1",
        role: "Intern",
        bullets: [
          { id: "b1", text: "Worked on backend APIs" },
          { id: "b2", text: "Reduced latency by [X]% with caching" },
        ],
      },
    ],
    achievements: [{ id: "a1", text: "Ranked [X] in a national coding contest" }],
    customSections: [{ id: "x1", title: "Volunteering", items: [{ id: "i1", text: "Taught 30 students" }] }],
  });

  const findings = lintResume(resume);

  assert.ok(findings.some((finding) => finding.code === "weak-opener" && finding.ref.entryId === "e1" && finding.ref.bulletId === "b1"));
  assert.ok(findings.some((finding) => finding.code === "placeholder" && finding.ref.section === "summary"));
  assert.ok(findings.some((finding) => finding.code === "placeholder" && finding.ref.section === "achievements" && finding.ref.entryId === "a1"));
  assert.equal(placeholderCount(resume), 3);
  assert.equal(placeholderCount(normaliseResume({ summary: "Backend developer." })), 0);
});
