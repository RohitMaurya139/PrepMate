/**
 * The resume as a Word (.docx) file, built in the browser.
 *
 * Content comes from model/docx.js, so the document says exactly what the
 * printed sheet says. Layout follows the chosen template loosely -- paper,
 * margins, type size, heading style -- using fonts every copy of Word has
 * (Times New Roman is metric-compatible with Tinos). The docx library is
 * loaded only when a document is made.
 */

import { docxBlocks } from "../model/docx.js";
import { resolveSettings } from "../model/print.js";

/** Word equivalents of the template fonts. */
const WORD_FONTS = Object.freeze({
  tinos: "Times New Roman",
  "source-serif-4": "Georgia",
  inter: "Arial",
  "source-sans-3": "Calibri",
});

/** Page sizes in twips (1/1440 inch). */
const PAGES = Object.freeze({
  A4: { width: 11906, height: 16838 },
  Letter: { width: 12240, height: 15840 },
});

const TWIPS_PER_MM = 1440 / 25.4;

/** "Priya Sharma" -> "Priya-Sharma-Resume.docx" */
export const docxFileName = (resume) => {
  const name = resume.contact.name
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9 _-]/g, "")
    .trim()
    .replace(/\s+/g, "-");

  return name ? `${name}-Resume.docx` : "Resume.docx";
};

export const buildDocx = async (resume) => {
  const { AlignmentType, BorderStyle, Document, ExternalHyperlink, LevelFormat, Packer, Paragraph, Tab, TabStopType, TextRun } =
    await import("docx");

  const { template, fontKey, density, paper, marginMm, accent } = resolveSettings(resume.settings);

  const size = Math.round(template.baseSizePt * density.scale * 2);
  const margin = Math.round(marginMm * TWIPS_PER_MM);
  const page = PAGES[paper.id];
  const tabStops = [{ type: TabStopType.RIGHT, position: page.width - margin * 2 }];

  const centred = template.id === "classic" || template.id === "latex";
  const headingColour = template.id === "modern" ? accent.slice(1) : "111111";

  const text = (value, options = {}) => new TextRun({ text: value, ...options });
  const link = (item) => new ExternalHyperlink({ link: item.href, children: [text(item.text, { style: "Hyperlink" })] });
  const tabbed = (value, options = {}) => new TextRun({ children: [new Tab(), value], ...options });

  const toParagraphs = (block) => {
    switch (block.type) {
      case "name":
        return [
          new Paragraph({
            alignment: centred ? AlignmentType.CENTER : AlignmentType.LEFT,
            spacing: { after: 40 },
            children: [text(block.text, { bold: true, size: size * 2, color: template.id === "modern" ? accent.slice(1) : "000000" })],
          }),
        ];

      case "contact":
        return [
          new Paragraph({
            alignment: centred ? AlignmentType.CENTER : AlignmentType.LEFT,
            spacing: { after: 120 },
            children: block.items.flatMap((item, index) => [
              ...(index ? [text("  |  ", { color: "6B7280" })] : []),
              item.href ? link(item) : text(item.text),
            ]),
          }),
        ];

      case "heading":
        return [
          new Paragraph({
            keepNext: true,
            spacing: { before: 200, after: 80 },
            border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: headingColour, space: 1 } },
            children: [
              text(block.text, {
                bold: true,
                color: headingColour,
                allCaps: template.id !== "latex",
                smallCaps: template.id === "latex",
              }),
            ],
          }),
        ];

      case "paragraph":
        return [new Paragraph({ spacing: { after: 60 }, children: [text(block.text)] })];

      case "skills":
        return [
          new Paragraph({
            spacing: { after: 20 },
            children: [...(block.label ? [text(`${block.label}: `, { bold: true })] : []), text(block.text)],
          }),
        ];

      case "entry": {
        const lines = [
          new Paragraph({
            keepNext: true,
            spacing: { before: 100 },
            tabStops,
            children: [text(block.title, { bold: true }), ...(block.dates ? [tabbed(block.dates)] : [])],
          }),
        ];

        const second = [
          ...(block.subtitle ? [text(block.subtitle, { italics: true })] : []),
          ...block.links.flatMap((item, index) => [...(index || block.subtitle ? [text("  |  ")] : []), link(item)]),
          ...(block.detail ? [tabbed(block.detail)] : []),
        ];

        if (second.length) lines.push(new Paragraph({ keepNext: true, tabStops, children: second }));

        return lines;
      }

      case "bullet":
        return [new Paragraph({ numbering: { reference: "resume-bullets", level: 0 }, spacing: { after: 20 }, children: [text(block.text)] })];

      default:
        return [];
    }
  };

  const paragraphs = docxBlocks(resume).flatMap(toParagraphs);
  const name = resume.contact.name.trim();

  const document = new Document({
    creator: "FresherAI",
    title: name ? `${name} Resume` : "Resume",
    styles: {
      default: {
        document: {
          run: { font: WORD_FONTS[fontKey] ?? "Times New Roman", size },
          paragraph: { spacing: { line: 264 } },
        },
      },
    },
    numbering: {
      config: [
        {
          reference: "resume-bullets",
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: "•",
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 360, hanging: 240 } } },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: { page: { size: page, margin: { top: margin, right: margin, bottom: margin, left: margin } } },
        children: paragraphs.length ? paragraphs : [new Paragraph({ children: [] })],
      },
    ],
  });

  return Packer.toBlob(document);
};
