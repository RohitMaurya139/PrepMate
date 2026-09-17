import fs from "node:fs/promises";
import { PDFParse } from "pdf-parse";
import { AppError } from "../../../shared/http/http.js";

/** Below this we assume the PDF is a scan with no extractable text layer. */
const MIN_USEFUL_CHARS = 80;

/** Model context is finite and a resume never legitimately needs more. */
export const MAX_CHARS = 20000;

/** The PDF header must appear within the first 1024 bytes of the file. */
const PDF_MAGIC = Buffer.from("%PDF-");
const HEADER_WINDOW = 1024;

/**
 * 422s, not 500s: these are problems with the file the user chose, and the
 * message is what tells them how to fix it. A plain Error became a 500 whose
 * message was hidden in production.
 */
const unprocessable = (message, code) => new AppError(message, 422, code);

/**
 * The PDF's link annotations, for the "are profile links clickable" check.
 * Null when they cannot be read: a missing check must never fail an upload.
 */
const readLinks = async (parser) => {
  try {
    const info = await parser.getInfo({ parsePageInfo: true });

    return (info?.pages ?? [])
      .flatMap((page) => page?.links ?? [])
      .map((link) => ({ url: String(link?.url ?? ""), text: String(link?.text ?? "") }))
      .filter((link) => link.url);
  } catch (error) {
    console.warn(`[resume] PDF links could not be read: ${error.message}`);
    return null;
  }
};

/**
 * Read an uploaded PDF.
 *
 * @returns {Promise<{ text: string, truncated: boolean, pageCount: number|null, links: Array<{url: string, text: string}>|null }>}
 * `text` keeps its long-standing meaning (the raw extracted text, capped at
 * 20,000 characters): the builder import and JD Match read it from the Resume document.
 */
const extractPdf = async (filePath) => {
  const buffer = await fs.readFile(filePath);

  // The upload filter only sees the MIME type the client claims; check the bytes.
  if (!buffer.subarray(0, HEADER_WINDOW).includes(PDF_MAGIC)) {
    throw unprocessable("This file is not a PDF. Please upload your resume as a PDF.", "INVALID_PDF");
  }

  const parser = new PDFParse({ data: buffer });

  try {
    let result;

    try {
      result = await parser.getText();
    } catch (error) {
      console.warn(`[resume] PDF could not be parsed: ${error.message}`);
      throw unprocessable(
        "This PDF could not be read. It may be damaged or password-protected.",
        "INVALID_PDF"
      );
    }

    const text = (result?.text ?? "").trim();

    if (text.length < MIN_USEFUL_CHARS) {
      // A scanned/image-only CV would otherwise reach the model as an empty
      // string and come back as a confidently invented resume.
      throw unprocessable(
        "No readable text found in this PDF. If it is a scan or an image, please upload a text-based PDF.",
        "PDF_NO_TEXT"
      );
    }

    return {
      text: text.slice(0, MAX_CHARS),
      truncated: text.length > MAX_CHARS,
      pageCount: Number.isInteger(result?.total) ? result.total : null,
      links: await readLinks(parser),
    };
  } finally {
    // pdf-parse keeps the parsed document alive until it is destroyed.
    await parser.destroy().catch(() => {});
  }
};

export default extractPdf;
