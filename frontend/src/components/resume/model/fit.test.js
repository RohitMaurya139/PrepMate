import { test } from "node:test";
import assert from "node:assert/strict";

import { DENSITIES, MM_TO_PX, estimatePages, nextDensity, pageBreakOffsets, pageMetrics } from "./fit.js";

const A4_DEFAULT = { template: "classic", font: "auto", density: 0, paper: "A4" };

test("page metrics use the paper height and the density-adjusted margin", () => {
  const metrics = pageMetrics(A4_DEFAULT);

  assert.equal(metrics.pageHeightPx, 297 * MM_TO_PX);
  assert.equal(metrics.marginPx, 14 * MM_TO_PX);
  assert.equal(metrics.usablePx, (297 - 28) * MM_TO_PX);

  const tighterLetter = pageMetrics({ ...A4_DEFAULT, density: 3, paper: "Letter" });

  assert.equal(tighterLetter.marginPx, 11 * MM_TO_PX);
  assert.equal(tighterLetter.usablePx, (279.4 - 22) * MM_TO_PX);
});

test("estimatePages counts content against the usable height of each page", () => {
  const metrics = pageMetrics(A4_DEFAULT);
  const sheetHeight = (content) => content + 2 * metrics.marginPx;

  assert.equal(estimatePages(sheetHeight(0), metrics), 1);
  assert.equal(estimatePages(sheetHeight(metrics.usablePx), metrics), 1);
  assert.equal(estimatePages(sheetHeight(metrics.usablePx + 5), metrics), 2);
  assert.equal(estimatePages(sheetHeight(metrics.usablePx * 2 + 5), metrics), 3);
});

test("page breaks fall after the top margin plus each usable page height", () => {
  const metrics = pageMetrics(A4_DEFAULT);

  assert.deepEqual(pageBreakOffsets(1, metrics), []);
  assert.deepEqual(pageBreakOffsets(3, metrics), [
    metrics.marginPx + metrics.usablePx,
    metrics.marginPx + 2 * metrics.usablePx,
  ]);
});

test("fitting steps down one density at a time and stops at the tightest", () => {
  assert.deepEqual(DENSITIES.map((density) => density.scale), [1, 0.95, 0.9, 0.86]);

  assert.equal(nextDensity(0, 2), 1);
  assert.equal(nextDensity(2, 3), 3);
  assert.equal(nextDensity(3, 2), null, "nothing tighter to try");
  assert.equal(nextDensity(1, 1), null, "it already fits");
});
