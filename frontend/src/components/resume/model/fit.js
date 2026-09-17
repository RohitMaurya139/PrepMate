/**
 * Page maths for the preview: how many pages a sheet will print on, and where
 * the breaks fall. An estimate from the measured height -- the PDF itself is
 * the source of truth, and the template test checks the two agree.
 */

import { DENSITIES, resolveSettings } from "./print.js";

export { DENSITIES };

/** CSS pixels per millimetre (96 px per inch). */
export const MM_TO_PX = 96 / 25.4;

/** Rounding slack, so content that exactly fills a page counts as one page. */
const SLACK_PX = 1;

export const pageMetrics = (settings) => {
  const { paper, marginMm } = resolveSettings(settings);

  return {
    pageHeightPx: paper.heightMm * MM_TO_PX,
    pageWidthPx: paper.widthMm * MM_TO_PX,
    marginPx: marginMm * MM_TO_PX,
    usablePx: (paper.heightMm - 2 * marginMm) * MM_TO_PX,
  };
};

/**
 * Every printed page repeats the sheet's top and bottom padding, so only the
 * height between the margins holds content.
 */
export const estimatePages = (sheetHeightPx, metrics) => {
  const content = Math.max(0, sheetHeightPx - 2 * metrics.marginPx);

  return Math.max(1, Math.ceil((content - SLACK_PX) / metrics.usablePx));
};

/** The next density "Fit to one page" should try, or null when it fits or nothing tighter is left. */
export const nextDensity = (current, pages) => (pages > 1 && current < DENSITIES.length - 1 ? current + 1 : null);

/** Offsets from the top of the on-screen sheet where each page break falls. */
export const pageBreakOffsets = (pages, metrics) =>
  Array.from({ length: Math.max(0, pages - 1) }, (_, index) => metrics.marginPx + (index + 1) * metrics.usablePx);
