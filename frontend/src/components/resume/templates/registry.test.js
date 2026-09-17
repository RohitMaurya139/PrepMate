import { test } from "node:test";
import assert from "node:assert/strict";

import { FONTS } from "../model/print.js";
import { DEFAULT_TEMPLATE, TEMPLATES, TEMPLATE_IDS, templateFor } from "./registry.js";

test("four single-column templates, each with its own typography and margins", () => {
  assert.deepEqual(TEMPLATE_IDS, ["classic", "latex", "modern", "compact"]);

  assert.deepEqual(
    TEMPLATE_IDS.map((id) => [TEMPLATES[id].font, TEMPLATES[id].baseSizePt, TEMPLATES[id].marginMm]),
    [
      ["tinos", 10.5, 14],
      ["source-serif-4", 10.5, 13],
      ["inter", 9.75, 14],
      ["source-sans-3", 9.5, 10],
    ]
  );

  for (const id of TEMPLATE_IDS) {
    assert.ok(FONTS[TEMPLATES[id].font], `${id} uses a font that is bundled`);
    assert.ok(TEMPLATES[id].label && TEMPLATES[id].description, `${id} has a label and a description`);
  }
});

test("unknown template ids fall back to the default template", () => {
  assert.equal(templateFor("modern").id, "modern");
  assert.equal(templateFor("fancy").id, DEFAULT_TEMPLATE);
  assert.equal(templateFor("toString").id, DEFAULT_TEMPLATE);
  assert.equal(templateFor(undefined).id, DEFAULT_TEMPLATE);
});
