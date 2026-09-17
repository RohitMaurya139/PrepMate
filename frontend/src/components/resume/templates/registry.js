/**
 * Resume templates: the typography and spacing each one starts from.
 *
 * Pure data, so the model, the builder and the tests can all read it. Every
 * template is a single column of real text, headings and links, which is what
 * applicant tracking systems parse reliably.
 *
 * `entryLayout` decides how an experience or education entry's details are
 * arranged:
 *   - "split":   role and dates, then organisation and location
 *   - "stacked": organisation and location, then role and dates (LaTeX style)
 *   - "inline":  "Role — Organisation, Location" and dates on one line
 */

export const DEFAULT_TEMPLATE = "classic";

export const TEMPLATES = Object.freeze({
  classic: Object.freeze({
    id: "classic",
    label: "Classic",
    description: "Traditional serif layout with a centred name and ruled section headings.",
    font: "tinos",
    baseSizePt: 10.5,
    marginMm: 14,
    entryLayout: "split",
  }),
  latex: Object.freeze({
    id: "latex",
    label: "LaTeX style",
    description: "The clean academic look of LaTeX resumes that engineering students use.",
    font: "source-serif-4",
    baseSizePt: 10.5,
    marginMm: 13,
    entryLayout: "stacked",
  }),
  modern: Object.freeze({
    id: "modern",
    label: "Modern",
    description: "Sans-serif and left-aligned, with your accent colour on the name and headings.",
    font: "inter",
    baseSizePt: 9.75,
    marginMm: 14,
    entryLayout: "split",
  }),
  compact: Object.freeze({
    id: "compact",
    label: "Compact",
    description: "Dense one-line entries and slim margins that fit the most on a page.",
    font: "source-sans-3",
    baseSizePt: 9.5,
    marginMm: 10,
    entryLayout: "inline",
  }),
});

export const TEMPLATE_IDS = Object.freeze(Object.keys(TEMPLATES));

export const templateFor = (id) => (Object.hasOwn(TEMPLATES, id) ? TEMPLATES[id] : TEMPLATES[DEFAULT_TEMPLATE]);
