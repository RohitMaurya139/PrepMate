import { test } from "node:test";
import assert from "node:assert/strict";

import { FONT_KEYS, fontFaceCss } from "./fonts.js";

const facesOf = (css) => css.match(/@font-face\s*{[^}]*}/g) ?? [];

test("a requested font is inlined as latin and latin-ext data URIs, in the weights the templates use", () => {
  const css = fontFaceCss(["tinos"]);
  const faces = facesOf(css);

  assert.equal(faces.length, 6, "400, 700 and 400 italic, each in latin and latin-ext");
  assert.ok(faces.every((face) => /font-family:\s*['"]Tinos['"]/.test(face)));
  assert.ok(faces.every((face) => face.includes("url(data:font/woff2;base64,")));
  assert.deepEqual([...new Set(faces.map((face) => /font-weight:\s*(\d+)/.exec(face)?.[1]))].sort(), ["400", "700"]);
  assert.ok(faces.some((face) => /font-style:\s*italic/.test(face)));
  assert.ok(!css.includes("./files/"), "no file references are left");
  assert.ok(!/cyrillic|greek|vietnamese/i.test(css), "only the latin subsets");
});

test("unknown and repeated font keys are ignored", () => {
  assert.equal(fontFaceCss(["bogus", "tinos", "tinos"]), fontFaceCss(["tinos"]));
  assert.equal(fontFaceCss([]), "");
  assert.equal(fontFaceCss("tinos"), "");
  assert.equal(fontFaceCss(undefined), "");
});

test("every font the builder offers can be inlined", () => {
  assert.deepEqual(FONT_KEYS, ["tinos", "source-serif-4", "inter", "source-sans-3"]);

  for (const key of FONT_KEYS) {
    assert.ok(facesOf(fontFaceCss([key])).length >= 4, key);
  }
});
