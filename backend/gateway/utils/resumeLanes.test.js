import { test } from "node:test";
import assert from "node:assert/strict";

import { resumeLane } from "./resumeLanes.js";

test("saved-resume routes share the drafts lane", () => {
  for (const path of ["/drafts", "/drafts/", "/drafts/abc", "/drafts/abc/", "/drafts/abc/duplicate", "/DRAFTS/abc"]) {
    assert.equal(resumeLane(path), "drafts", path);
  }
});

test("the PDF route has a lane of its own", () => {
  for (const path of ["/pdf", "/pdf/", "/PDF"]) {
    assert.equal(resumeLane(path), "pdf", path);
  }
});

test("everything else, lookalikes included, counts against the AI lane", () => {
  for (const path of [
    "/assist/bullet",
    "/tailor",
    "/get-resume",
    "/upload",
    "/drafts/abc/other",
    "/drafts/abc/duplicate/extra",
    "/draftsx",
    "/pdfs",
    "/pdf/extra",
    "/",
    "",
    undefined,
  ]) {
    assert.equal(resumeLane(path), "ai", String(path));
  }
});

test("reading, choosing and deleting library resumes, and the free keyword check, share the library lane", () => {
  for (const [method, path] of [
    ["GET", "/library"],
    ["GET", "/library/"],
    ["GET", "/library/64b7f9c2f1a2b3c4d5e6f7a8"],
    ["DELETE", "/library/64b7f9c2f1a2b3c4d5e6f7a8"],
    ["PUT", "/library/64b7f9c2f1a2b3c4d5e6f7a8/default"],
    ["POST", "/jd-match/preview"],
    ["post", "/JD-MATCH/preview/"],
  ]) {
    assert.equal(resumeLane(path, method), "library", `${method} ${path}`);
  }
});

test("adding or analysing a library resume, and the paid match, stay in the AI lane", () => {
  for (const [method, path] of [
    ["POST", "/library"],
    ["POST", "/library/"],
    ["POST", "/library/64b7f9c2f1a2b3c4d5e6f7a8/analyse"],
    ["GET", "/library/64b7f9c2f1a2b3c4d5e6f7a8/analyse"],
    ["GET", "/library/abc/default/extra"],
    ["GET", "/libraryx"],
    ["POST", "/jd-match"],
    ["GET", "/jd-match/preview"],
    ["POST", "/jd-match/preview/extra"],
  ]) {
    assert.equal(resumeLane(path, method), "ai", `${method} ${path}`);
  }
});

test("a path without a method is read as a GET", () => {
  assert.equal(resumeLane("/library"), "library");
  assert.equal(resumeLane("/jd-match/preview"), "ai");
  assert.equal(resumeLane("/drafts/abc"), "drafts");
});
