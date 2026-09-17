/**
 * Resume dates: stored as "YYYY-MM" or "YYYY", printed as "Jan 2025".
 *
 * Structured dates keep every entry formatted the same way. Free text that
 * cannot be read (like "Summer 2024") is kept in `dateText` and printed as is.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const DATE_VALUE = /^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/;

export const isDateValue = (value) => typeof value === "string" && DATE_VALUE.test(value);

export const formatDate = (value) => {
  if (!isDateValue(value)) return "";

  const [year, month] = value.split("-");

  return month ? `${MONTHS[Number(month) - 1]} ${year}` : year;
};

const PRESENT = /^(?:present|current(?:ly)?|now|ongoing|till\s+(?:date|now)|to\s+date|date)$/i;
const MONTH_NAME = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s*(\d{4})$/i;
const MONTH_THEN_YEAR = /^(\d{1,2})\s*[/.-]\s*(\d{4})$/;
const YEAR_THEN_MONTH = /^(\d{4})\s*[/.-]\s*(\d{1,2})$/;
const YEAR = /^(\d{4})$/;

/** Spaced separators first, so "2023-05 - 2024-01" splits between the dates, not inside one. */
const SEPARATORS = [/\s+(?:–|—|‒|―|-|to|till|until)\s+/i, /\s*[–—‒―-]\s*/];

const pad = (month) => String(month).padStart(2, "0");

const isMonth = (month) => month >= 1 && month <= 12;

const monthNumber = (name) => MONTHS.findIndex((month) => month.toLowerCase() === name.slice(0, 3).toLowerCase()) + 1;

/** One end of a range: `{ value }`, `{ present: true }`, or null when unreadable. */
const parsePoint = (text) => {
  const value = text.trim();

  if (PRESENT.test(value)) return { present: true };

  const named = MONTH_NAME.exec(value);
  if (named) return { value: `${named[2]}-${pad(monthNumber(named[1]))}` };

  const monthFirst = MONTH_THEN_YEAR.exec(value);
  if (monthFirst && isMonth(Number(monthFirst[1]))) return { value: `${monthFirst[2]}-${pad(monthFirst[1])}` };

  const yearFirst = YEAR_THEN_MONTH.exec(value);
  if (yearFirst && isMonth(Number(yearFirst[2]))) return { value: `${yearFirst[1]}-${pad(yearFirst[2])}` };

  const year = YEAR.exec(value);
  if (year) return { value: year[1] };

  return null;
};

/** "Jan 2025 – Jun 2025" -> { start: "2025-01", end: "2025-06", current: false }, or null. */
export const parseDuration = (text) => {
  if (typeof text !== "string" || !text.trim()) return null;

  const value = text.trim();

  for (const separator of SEPARATORS) {
    const parts = value.split(separator);

    if (parts.length !== 2) continue;

    const [from, to] = parts.map(parsePoint);

    if (from?.value && to) {
      return { start: from.value, end: to.present ? "" : to.value, current: Boolean(to.present) };
    }
  }

  const single = parsePoint(value);

  return single?.value ? { start: single.value, end: "", current: false } : null;
};

/**
 * The date column of an entry. `current` prints "Present", or "(Expected)" for
 * education that has an end year; entries with no structured dates fall back
 * to their `dateText`.
 */
export const formatRange = (entry, { education = false } = {}) => {
  const start = formatDate(entry?.start);
  const end = formatDate(entry?.end);

  if (entry?.current) {
    if (education && end) return start ? `${start} – ${end} (Expected)` : `${end} (Expected)`;

    return start ? `${start} – Present` : "Present";
  }

  if (start && end) return start === end ? start : `${start} – ${end}`;

  if (start || end) return start || end;

  return typeof entry?.dateText === "string" ? entry.dateText.trim() : "";
};
