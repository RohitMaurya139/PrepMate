/**
 * A tiny but genuinely valid PDF with a real text layer, built by hand.
 *
 * Shared by the backend end-to-end suite and the browser UI suite, so both
 * upload the same resume: a backend developer with Node.js, MongoDB and Redis.
 */
export const buildTestPdf = () => {
  const content = [
    "BT /F1 11 Tf 40 750 Td (Priya Sharma - Backend Developer) Tj ET",
    "BT /F1 10 Tf 40 730 Td (Email: priya.sharma@example.com  Phone: +91 90000 00000) Tj ET",
    "BT /F1 10 Tf 40 710 Td (Summary: Backend engineer with 2 years building Node.js REST APIs.) Tj ET",
    "BT /F1 10 Tf 40 690 Td (Skills: Node.js, Express, MongoDB, Redis, Docker, JavaScript, SQL) Tj ET",
    "BT /F1 10 Tf 40 670 Td (Experience: Backend Developer at Acme Tech, 2023 to 2025.) Tj ET",
    "BT /F1 10 Tf 40 650 Td (Built payment integrations and a microservice gateway in production.) Tj ET",
    "BT /F1 10 Tf 40 630 Td (Projects: URL shortener with Redis caching; realtime chat with WebSockets.) Tj ET",
    "BT /F1 10 Tf 40 610 Td (Education: B.Tech Computer Science, 2023, 8.1 CGPA.) Tj ET",
  ].join("\n");

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [];

  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });

  const xrefOffset = pdf.length;

  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, "latin1");
};
