import { test } from "node:test";
import assert from "node:assert/strict";

import { formatDate, formatRange, parseDuration } from "./dates.js";

test("formatDate prints short month names and plain years", () => {
  assert.equal(formatDate("2025-01"), "Jan 2025");
  assert.equal(formatDate("2024-09"), "Sep 2024");
  assert.equal(formatDate("2021"), "2021");
  assert.equal(formatDate("2025-13"), "");
  assert.equal(formatDate(""), "");
  assert.equal(formatDate(undefined), "");
});

test("common duration strings parse into start, end and current", () => {
  assert.deepEqual(parseDuration("Jan 2025 – Jun 2025"), { start: "2025-01", end: "2025-06", current: false });
  assert.deepEqual(parseDuration("May 2024 - Present"), { start: "2024-05", end: "", current: true });
  assert.deepEqual(parseDuration("2021 – 2025"), { start: "2021", end: "2025", current: false });
  assert.deepEqual(parseDuration("2021-2025"), { start: "2021", end: "2025", current: false });
  assert.deepEqual(parseDuration("01/2023 to 12/2024"), { start: "2023-01", end: "2024-12", current: false });
  assert.deepEqual(parseDuration("September 2022 — till date"), { start: "2022-09", end: "", current: true });
  assert.deepEqual(parseDuration("Jun 2024"), { start: "2024-06", end: "", current: false });
});

test("text that is not a date range does not parse", () => {
  for (const text of ["Summer 2024", "3 months", "", "   ", null, "2021 – sometime"]) {
    assert.equal(parseDuration(text), null, String(text));
  }
});

test("formatRange prints ranges, ongoing roles and expected graduation", () => {
  assert.equal(formatRange({ start: "2025-01", end: "2025-06" }), "Jan 2025 – Jun 2025");
  assert.equal(formatRange({ start: "2024-05", current: true }), "May 2024 – Present");
  assert.equal(formatRange({ start: "2022", end: "2026", current: true }, { education: true }), "2022 – 2026 (Expected)");
  assert.equal(formatRange({ start: "2022", current: true }, { education: true }), "2022 – Present");
  assert.equal(formatRange({ end: "2021" }), "2021");
  assert.equal(formatRange({ dateText: "Summer 2024" }), "Summer 2024");
  assert.equal(formatRange({ start: "2023-01", dateText: "ignored once dates exist" }), "Jan 2023");
  assert.equal(formatRange({}), "");
});
