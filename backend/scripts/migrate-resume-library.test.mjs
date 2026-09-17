import { test } from "node:test";
import assert from "node:assert/strict";

import { fingerprint } from "../services/resume/analysis/analyse.js";
import { textFingerprint } from "./migrate-resume-library.mjs";

// Built from code points, so this file stays ASCII-only.
const ACCENTED = `r${String.fromCodePoint(0xe9)}sum${String.fromCodePoint(0xe9)}`;
const NO_BREAK_SPACE = String.fromCodePoint(0xa0);

test("the migration fingerprints resume text exactly like uploads do", () => {
  for (const text of ["", "Priya Sharma\n\nNode.js  developer", "  a\tb  ", `${ACCENTED}${NO_BREAK_SPACE}done`, null]) {
    assert.equal(textFingerprint(text), fingerprint(text));
  }
});
