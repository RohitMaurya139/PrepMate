// One-click PDF download for the resume builder. The browser sends its
// rendered sheet; every part is checked (lib/pdf/document) and Chromium prints
// it (lib/pdf/browser). Free, like printing from the browser. It has its own
// rate-limit lane at the gateway and a render queue here.

import { AppError, asyncHandler, requireUserId } from "../../../shared/http/http.js";
import { renderPdf } from "../lib/pdf/browser.js";
import { buildPrintDocument } from "../lib/pdf/document.js";
import { createSemaphore } from "../lib/semaphore.js";

const RETRY_AFTER_SECONDS = 10;

// Two renders at a time and six waiting; beyond that, ask the client to retry.
const renders = createSemaphore({
  limit: 2,
  queue: 6,
  busy: () => new AppError("Lots of PDFs are being made right now. Please try again in a few seconds.", 503, "PDF_BUSY"),
});

/** "Priya Sharma Resume" -> "Priya-Sharma-Resume.pdf": letters, digits and dashes only. */
const fileNameFor = (title) => {
  const base = (typeof title === "string" ? title : "")
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9 _-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 80);

  return `${base || "Resume"}.pdf`;
};

/** POST /pdf { html, css, vars, fonts, paper, title } -> application/pdf */
export const downloadPdf = asyncHandler(async (req, res) => {
  requireUserId(req);

  const { html, css, vars, fonts, paper, title } = req.body ?? {};
  const documentHtml = buildPrintDocument({ html, css, vars, fonts, paper, title });

  let pdf;

  try {
    pdf = await renders.run(() => renderPdf(documentHtml));
  } catch (error) {
    if (["PDF_BUSY", "PDF_UNAVAILABLE", "PDF_TIMEOUT"].includes(error?.code)) {
      res.setHeader("Retry-After", String(RETRY_AFTER_SECONDS));
    }

    throw error;
  }

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${fileNameFor(title)}"`);
  res.setHeader("Cache-Control", "no-store");
  res.status(200).send(Buffer.from(pdf));
});
