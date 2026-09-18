import { test } from "node:test";
import assert from "node:assert/strict";

import { pageMetrics } from "../model/fit.js";
import { normaliseResume } from "../model/schema.js";
import { fitReadout, writingChecks } from "./previewReadouts.js";

const metrics = pageMetrics({});

test("the fit readout says how full one page is, or how many pages it prints on", () => {
  assert.equal(fitReadout(0, 1, metrics), "");
  assert.equal(fitReadout(2 * metrics.marginPx + metrics.usablePx * 0.94, 1, metrics), "One page, 94% full.");
  assert.equal(fitReadout(2 * metrics.marginPx + metrics.usablePx, 1, metrics), "One page, 100% full.");
  assert.equal(fitReadout(5000, 3, metrics), "Prints on 3 pages.");
});

test("writing checks name each open fault and where it is, and what passes", () => {
  const resume = normaliseResume({
    experience: [
      {
        id: "e1",
        role: "Intern",
        bullets: [
          { id: "b1", text: "Cut latency 70% with a cache" },
          { id: "b2", text: "Responsible for the reporting dashboard" },
        ],
      },
    ],
  });

  const { open, pass } = writingChecks(resume);

  assert.deepEqual(open, [
    {
      code: "weak-opener",
      ref: { section: "experience", entryId: "e1", bulletId: "b2" },
      text: "Weak opener in Experience · Intern · bullet 2",
    },
  ]);
  assert.equal(pass, "No first person, no placeholders left");
});

test("a clean resume still says what passes", () => {
  const resume = normaliseResume({ experience: [{ id: "e1", role: "Intern", bullets: [{ id: "b1", text: "Cut latency 70% with a cache" }] }] });

  assert.deepEqual(writingChecks(resume), { open: [], pass: "No first person, no placeholders left, no weak openers" });
});

test("an empty resume has nothing open and claims nothing passes", () => {
  assert.deepEqual(writingChecks(normaliseResume({})), { open: [], pass: "" });
});
