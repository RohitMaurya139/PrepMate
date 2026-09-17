import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";

import { errorHandler } from "../../../shared/http/http.js";

// multer.js creates its upload directory on import, so point it somewhere
// disposable before loading it.
const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), "fresherai-multer-"));
process.env.UPLOAD_DIR = uploadDir;

const { discardUpload, upload } = await import("./multer.js");

const PDF_BYTES = Buffer.from("%PDF-1.4\n% a tiny stand-in for a resume\n%%EOF\n");

let server;
let baseUrl;

before(async () => {
  const app = express();

  app.post("/upload", upload.single("resume"), async (req, res) => {
    await discardUpload(req.file);
    res.json({ fields: req.body, file: Boolean(req.file) });
  });

  app.use(errorHandler("resume-test"));

  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(uploadDir, { recursive: true, force: true });
});

const post = async (fields, { withFile = true } = {}) => {
  const form = new FormData();

  for (const [name, value] of fields) form.append(name, value);
  if (withFile) form.append("resume", new Blob([PDF_BYTES], { type: "application/pdf" }), "cv.pdf");

  const response = await fetch(`${baseUrl}/upload`, { method: "POST", body: form });

  return { status: response.status, body: await response.json() };
};

test("a PDF with a target role is accepted", async () => {
  const { status, body } = await post([["targetRole", "Backend Developer"]]);

  assert.equal(status, 200);
  assert.equal(body.file, true);
  assert.deepEqual(body.fields, { targetRole: "Backend Developer" });
});

test("an upload carrying more text fields than any form sends is refused", async (t) => {
  t.mock.method(console, "warn", () => {});

  const fields = Array.from({ length: 7 }, (_, index) => [`field${index}`, "x"]);
  const { status, body } = await post(fields);

  assert.equal(status, 400);
  assert.match(body.message, /too many/i);
});

test("a text field larger than 8 KB is refused", async (t) => {
  t.mock.method(console, "warn", () => {});

  const { status, body } = await post([["targetRole", "a".repeat(9 * 1024)]]);

  assert.equal(status, 400);
  assert.match(body.message, /too long/i);
});

test("refused and accepted uploads leave no files behind", () => {
  assert.deepEqual(fs.readdirSync(uploadDir), []);
});
