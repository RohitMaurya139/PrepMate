import { test } from "node:test";
import assert from "node:assert/strict";

import { fullV2 } from "../../../../tests/fixtures/resumes.js";
import { normaliseResume } from "../model/schema.js";
import { buildDocx, docxFileName } from "./buildDocx.js";

/** The first bytes of a blob as text: a .docx file is a zip archive, which starts with "PK". */
const signatureOf = async (blob) => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return { signature: String.fromCharCode(bytes[0], bytes[1]), size: bytes.byteLength };
};

test("a resume becomes a Word document", async () => {
  const { signature, size } = await signatureOf(
    await buildDocx(normaliseResume({ ...fullV2, settings: { paper: "Letter", template: "modern" } }))
  );

  assert.equal(signature, "PK", "a .docx file is a zip archive");
  assert.ok(size > 5000, `only ${size} bytes`);
});

test("an empty resume still makes a valid document", async () => {
  const { signature } = await signatureOf(await buildDocx(normaliseResume({})));

  assert.equal(signature, "PK");
});

test("the file is named after the person", () => {
  assert.equal(docxFileName(normaliseResume(fullV2)), "Priya-Sharma-Resume.docx");
  assert.equal(docxFileName(normaliseResume({})), "Resume.docx");
});
