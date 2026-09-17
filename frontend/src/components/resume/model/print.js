/**
 * How a resume sheet is sized and styled: paper, fonts, density.
 *
 * The same values drive the on-screen preview, the browser print fallback and
 * the server-side PDF, so what the user sees is what they download.
 */

import { templateFor } from "../templates/registry.js";

export const DEFAULT_ACCENT = "#1f3a8a";

export const PAPERS = Object.freeze({
  A4: Object.freeze({ id: "A4", css: "A4", widthMm: 210, heightMm: 297 }),
  Letter: Object.freeze({ id: "Letter", css: "letter", widthMm: 215.9, heightMm: 279.4 }),
});

/** Self-hosted font families (see templates/fonts.css); `stack` adds system fallbacks. */
export const FONTS = Object.freeze({
  tinos: Object.freeze({
    label: "Tinos (Times style)",
    family: "Tinos",
    stack: '"Tinos", "Times New Roman", Times, serif',
  }),
  "source-serif-4": Object.freeze({
    label: "Source Serif",
    family: "Source Serif 4",
    stack: '"Source Serif 4", Georgia, serif',
  }),
  inter: Object.freeze({
    label: "Inter",
    family: "Inter",
    stack: '"Inter", "Helvetica Neue", Arial, sans-serif',
  }),
  "source-sans-3": Object.freeze({
    label: "Source Sans",
    family: "Source Sans 3",
    stack: '"Source Sans 3", "Segoe UI", Arial, sans-serif',
  }),
});

/** Steps "Fit to one page" walks through: smaller type and slightly narrower margins. */
export const DENSITIES = Object.freeze([
  Object.freeze({ label: "Comfortable", scale: 1, marginOffsetMm: 0 }),
  Object.freeze({ label: "Snug", scale: 0.95, marginOffsetMm: -1 }),
  Object.freeze({ label: "Compact", scale: 0.9, marginOffsetMm: -2 }),
  Object.freeze({ label: "Tight", scale: 0.86, marginOffsetMm: -3 }),
]);

const ACCENT = /^#[0-9a-f]{6}$/i;

/** Printers crop the paper's edge, so "Fit to one page" never narrows a margin below this. */
export const MIN_MARGIN_MM = 8;

/** Everything the sheet's look depends on, from settings that may be partial. */
export const resolveSettings = (settings = {}) => {
  const template = templateFor(settings.template);
  const fontKey = Object.hasOwn(FONTS, settings.font) ? settings.font : template.font;
  const density = Number.isInteger(settings.density) && DENSITIES[settings.density] ? DENSITIES[settings.density] : DENSITIES[0];
  const paper = Object.hasOwn(PAPERS, settings.paper) ? PAPERS[settings.paper] : PAPERS.A4;

  return {
    template,
    fontKey,
    font: FONTS[fontKey],
    density,
    paper,
    marginMm: Math.max(MIN_MARGIN_MM, template.marginMm + density.marginOffsetMm),
    accent: typeof settings.accent === "string" && ACCENT.test(settings.accent) ? settings.accent.toLowerCase() : DEFAULT_ACCENT,
  };
};

/** CSS custom properties, set inline on `.rt-sheet` (the node that gets printed). */
export const sheetVars = (settings) => {
  const { template, font, density, paper, marginMm, accent } = resolveSettings(settings);

  return {
    "--rt-font": font.stack,
    "--rt-base": `${template.baseSizePt}pt`,
    "--rt-scale": String(density.scale),
    "--rt-margin": `${marginMm}mm`,
    "--rt-accent": accent,
    "--rt-page-width": `${paper.widthMm}mm`,
  };
};

/**
 * Page rules for printing. The page margin stays 0: a real margin brings back
 * the browser's URL header and footer. Each page gets its margin from the
 * sheet's own padding instead (`box-decoration-break: clone` in resume.css).
 */
export const printPageCss = (settings = {}) => {
  const paper = Object.hasOwn(PAPERS, settings.paper) ? PAPERS[settings.paper] : PAPERS.A4;

  return `@page { size: ${paper.css}; margin: 0; } html, body { margin: 0; padding: 0; background: #ffffff; }`;
};

/** Font faces to load before printing, in `document.fonts.load()` syntax. */
export const fontFacesFor = (settings = {}) => {
  const { family } = resolveSettings(settings).font;

  return [`400 12px "${family}"`, `700 12px "${family}"`, `italic 400 12px "${family}"`];
};
