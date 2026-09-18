import { test } from "node:test";
import assert from "node:assert/strict";

import { INTERVIEW_PRICES, PRICES } from "../../../../backend/shared/pricing.js";
import { interviewRange, priceTables, toolPrices } from "./landingPrices.js";

test("every paid row carries the price the server charges", () => {
  const [paid, smaller] = priceTables();

  assert.deepEqual(
    paid.slice(0, 3).map((row) => row.price),
    [INTERVIEW_PRICES[3], INTERVIEW_PRICES[6], INTERVIEW_PRICES[10]],
    "interview rows, shortest first"
  );
  assert.equal(paid.find((row) => row.label === "Resume analysis").price, PRICES["resume-analysis"]);
  assert.equal(smaller.find((row) => row.label === "Rewrite one bullet").price, PRICES["resume-bullet"]);
});

test("no paid row is left without a price", () => {
  const rows = priceTables().flat();
  const free = rows.filter((row) => row.price === null).map((row) => row.label);

  assert.deepEqual(free, ["JD keyword check · saved resumes · downloads", "Re-scoring identical text"]);
  assert.ok(rows.filter((row) => row.price !== null).every((row) => Number.isInteger(row.price) && row.price > 0));
});

test("the tool captions read the same prices", () => {
  assert.equal(interviewRange(), `${INTERVIEW_PRICES[3]}, ${INTERVIEW_PRICES[6]} or ${INTERVIEW_PRICES[10]} coins`);
  assert.equal(toolPrices().roadmap, `${PRICES["roadmap-generate"]} coins`);
});
