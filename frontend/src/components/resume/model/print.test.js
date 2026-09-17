import { test } from "node:test";
import assert from "node:assert/strict";

import { FONTS, fontFacesFor, printPageCss, sheetVars } from "./print.js";
import { normaliseResume } from "./schema.js";

const settingsOf = (settings) => normaliseResume({ settings }).settings;

test("sheet variables come from the template, the font override, the density and the paper", () => {
  const settings = settingsOf({ font: "inter", accent: "#0f766e", density: 2, paper: "Letter" });

  assert.deepEqual(sheetVars(settings), {
    "--rt-font": FONTS.inter.stack,
    "--rt-base": "10.5pt",
    "--rt-scale": "0.9",
    "--rt-margin": "12mm",
    "--rt-accent": "#0f766e",
    "--rt-page-width": "215.9mm",
  });
});

test("the default settings use Tinos, full size and A4", () => {
  assert.deepEqual(sheetVars(settingsOf({})), {
    "--rt-font": FONTS.tinos.stack,
    "--rt-base": "10.5pt",
    "--rt-scale": "1",
    "--rt-margin": "14mm",
    "--rt-accent": "#1f3a8a",
    "--rt-page-width": "210mm",
  });
});

test("each template's typography carries through, and margins never shrink below 8mm", () => {
  const modern = sheetVars(settingsOf({ template: "modern", density: 1 }));

  assert.equal(modern["--rt-font"], FONTS.inter.stack);
  assert.equal(modern["--rt-base"], "9.75pt");
  assert.equal(modern["--rt-scale"], "0.95");
  assert.equal(modern["--rt-margin"], "13mm");

  assert.equal(sheetVars(settingsOf({ template: "compact", density: 3 }))["--rt-margin"], "8mm");
  assert.equal(sheetVars(settingsOf({ template: "latex", font: "inter" }))["--rt-font"], FONTS.inter.stack);
  assert.equal(sheetVars(settingsOf({ template: "latex" }))["--rt-font"], FONTS["source-serif-4"].stack);
});

test("print page CSS sets the paper size with zero page margins", () => {
  assert.match(printPageCss({ paper: "A4" }), /@page\s*\{\s*size:\s*A4;\s*margin:\s*0;?\s*\}/);
  assert.match(printPageCss({ paper: "Letter" }), /@page\s*\{\s*size:\s*letter;\s*margin:\s*0;?\s*\}/);
  assert.match(printPageCss({}), /size:\s*A4/);
});

test("fonts to preload name the template's family unless the font is overridden", () => {
  assert.deepEqual(fontFacesFor({ template: "classic", font: "auto" }), [
    '400 12px "Tinos"',
    '700 12px "Tinos"',
    'italic 400 12px "Tinos"',
  ]);

  assert.equal(fontFacesFor({ template: "classic", font: "source-sans-3" })[0], '400 12px "Source Sans 3"');
});
