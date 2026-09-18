import { test } from "node:test";
import assert from "node:assert/strict";

import { ledgerRows, planFeatures, priceRows } from "./billingView.js";

const pricing = {
  "interview-start": { action: "interview-start", label: "AI interview", coinsByQuestions: { 3: 30, 6: 50, 10: 80 } },
  "jd-match": { action: "jd-match", label: "JD match analysis", coins: 10 },
};

test("the price table puts an interview's lengths on one row", () => {
  assert.deepEqual(priceRows(pricing), [
    { action: "interview-start", label: "AI interview", where: "Mock interviews · 3 / 6 / 10 questions", coins: "30 / 50 / 80" },
    { action: "jd-match", label: "JD match analysis", where: "JD match · the keyword check is free", coins: "10" },
  ]);
});

test("the plan counts interviews at today's price, and leaves the count out while prices are unknown", () => {
  assert.equal(planFeatures({ interviewCoins: 300 }, pricing)[0], "6 six-question mock interviews");
  assert.equal(planFeatures({ interviewCoins: 300 }, {})[0], "Resume analysis and JD matching");
});

test("the ledger shows credited coins, says when they are still coming, and drops unpaid orders", () => {
  const rows = ledgerRows([
    { _id: "a", planId: "starter", amount: 199, interviewCoins: 300, status: "paid", coinsCredited: true, createdAt: "2026-09-17T10:00:00Z" },
    { _id: "b", planId: "starter", amount: 199, interviewCoins: 300, status: "paid", coinsCredited: false, createdAt: "2026-09-16T10:00:00Z" },
    { _id: "c", planId: "starter", amount: 199, interviewCoins: 300, status: "created", createdAt: "2026-09-15T10:00:00Z" },
    { _id: "d", planId: "starter", amount: 199, interviewCoins: 300, status: "failed", createdAt: "2026-09-14T10:00:00Z" },
  ]);

  assert.deepEqual(rows.map(({ id, text, note, delta }) => ({ id, text, note, delta })), [
    { id: "a", text: "Starter · ₹199", note: "", delta: "+300" },
    { id: "b", text: "Starter · ₹199", note: "paid · coins on their way", delta: "" },
    { id: "d", text: "Starter · ₹199", note: "payment failed", delta: "" },
  ]);
  assert.equal(rows[0].date, "17 Sep");
});
