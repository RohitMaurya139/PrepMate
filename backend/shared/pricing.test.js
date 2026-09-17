import { test } from "node:test";
import assert from "node:assert/strict";

import { INTERVIEW_PRICES, PRICES, pricingCatalogue, priceFor } from "./pricing.js";

test("flat-priced actions come from the price table", () => {
  assert.equal(priceFor("resume-analysis"), 10);
  assert.equal(priceFor("roadmap-generate"), 20);
  assert.equal(priceFor("jd-match"), 10);
  assert.equal(priceFor("resume-assist"), 5);
});

test("the resume builder's AI actions have their own prices and labels", () => {
  assert.equal(priceFor("resume-tailor"), 10);
  assert.equal(priceFor("resume-bullet"), 2);
  assert.equal(priceFor("resume-draft-score"), 5);

  const catalogue = pricingCatalogue();

  for (const action of ["resume-tailor", "resume-bullet", "resume-draft-score"]) {
    assert.ok(catalogue.find((item) => item.action === action)?.label, `${action} has a label`);
  }
});

test("interviews are priced by question count, defaulting to six questions", () => {
  assert.equal(priceFor("interview-start", { questionCount: 3 }), 30);
  assert.equal(priceFor("interview-start", { questionCount: 10 }), 80);
  assert.equal(priceFor("interview-start"), 50);
});

test("unknown actions and unsupported question counts are refused", () => {
  assert.throws(() => priceFor("free-money"), /Unknown priced action/);
  assert.throws(() => priceFor("interview-start", { questionCount: 7 }), /No interview price/);
});

test("the catalogue lists every action with a label and its price", () => {
  const catalogue = pricingCatalogue();

  assert.equal(catalogue.length, Object.keys(PRICES).length + 1);
  assert.ok(catalogue.every((item) => typeof item.label === "string" && item.label.length > 0));

  const interview = catalogue.find((item) => item.action === "interview-start");
  assert.deepEqual(interview.coinsByQuestions, INTERVIEW_PRICES);

  const roadmap = catalogue.find((item) => item.action === "roadmap-generate");
  assert.equal(roadmap.coins, 20);
});
