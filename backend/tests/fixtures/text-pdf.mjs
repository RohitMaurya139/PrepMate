/**
 * Build a real, text-based PDF from plain text: one line of text per line of
 * input, Helvetica 10pt, a new page every `linesPerPage` lines.
 *
 * pdf-parse (the resume service's extractor) reads each line back as its own
 * line, so tests can upload the synthetic resumes in
 * services/resume/analysis/fixtures.js exactly as written. Latin-1 only, which
 * those fixtures are.
 */

const escapePdfText = (line) => line.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");

export const buildTextPdf = (text, { linesPerPage = 48 } = {}) => {
  const lines = String(text ?? "").split(/\r?\n/);
  const pages = [];

  for (let start = 0; start < lines.length; start += linesPerPage) pages.push(lines.slice(start, start + linesPerPage));
  if (!pages.length) pages.push([""]);

  // Object numbers: 1 catalog, 2 page tree, then a page + content pair per page, then the font.
  const pageIds = pages.map((_, index) => 3 + index * 2);
  const fontId = 3 + pages.length * 2;

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`,
  ];

  pages.forEach((pageLines, index) => {
    const content = pageLines
      .map((line, row) => `BT /F1 10 Tf 40 ${760 - row * 15} Td (${escapePdfText(line)}) Tj ET`)
      .join("\n");

    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${pageIds[index] + 1} 0 R /Resources << /Font << /F1 ${fontId} 0 R >> >> >>`
    );
    objects.push(`<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`);
  });

  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");

  let pdf = "%PDF-1.4\n";
  const offsets = [];

  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });

  const xrefOffset = Buffer.byteLength(pdf, "latin1");

  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, "latin1");
};
