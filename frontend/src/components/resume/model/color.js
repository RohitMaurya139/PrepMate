/**
 * Accent colour helpers: WCAG contrast, and preset swatches that stay readable
 * on white paper (headings and names are drawn in the accent colour).
 */

const HEX = /^#([0-9a-f]{6})$/i;

const channel = (value) => {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const luminance = (hex) => {
  const digits = HEX.exec(hex)[1];
  const [r, g, b] = [0, 2, 4].map((offset) => parseInt(digits.slice(offset, offset + 2), 16));

  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

/** WCAG 2 contrast ratio between two "#rrggbb" colours, from 1 to 21. */
export const contrastRatio = (a, b) => {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);

  return (lighter + 0.05) / (darker + 0.05);
};

/** Accent text needs the 4.5:1 contrast WCAG asks of normal text. */
export const readableOnWhite = (hex) => typeof hex === "string" && HEX.test(hex) && contrastRatio(hex, "#ffffff") >= 4.5;

export const ACCENT_SWATCHES = Object.freeze([
  Object.freeze({ value: "#1f3a8a", label: "Navy" }),
  Object.freeze({ value: "#0f766e", label: "Teal" }),
  Object.freeze({ value: "#166534", label: "Green" }),
  Object.freeze({ value: "#9f1239", label: "Maroon" }),
  Object.freeze({ value: "#6b21a8", label: "Purple" }),
  Object.freeze({ value: "#111827", label: "Charcoal" }),
]);
