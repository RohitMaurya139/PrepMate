import { test } from "node:test";
import assert from "node:assert/strict";

import { ACCENT_SWATCHES, contrastRatio, readableOnWhite } from "./color.js";

test("contrast ratios follow the WCAG formula", () => {
  assert.equal(contrastRatio("#000000", "#ffffff").toFixed(1), "21.0");
  assert.equal(contrastRatio("#ffffff", "#ffffff").toFixed(1), "1.0");
  assert.equal(contrastRatio("#767676", "#ffffff").toFixed(1), "4.5");
});

test("pale or invalid accents are flagged as hard to read on white paper", () => {
  assert.equal(readableOnWhite("#1f3a8a"), true);
  assert.equal(readableOnWhite("#facc15"), false);
  assert.equal(readableOnWhite("#FACC15"), false);
  assert.equal(readableOnWhite("red"), false);
  assert.equal(readableOnWhite(undefined), false);
});

test("every preset accent is readable, and the first is the default navy", () => {
  assert.equal(ACCENT_SWATCHES[0].value, "#1f3a8a");

  for (const swatch of ACCENT_SWATCHES) {
    assert.ok(readableOnWhite(swatch.value), `${swatch.label} ${swatch.value}`);
  }
});
