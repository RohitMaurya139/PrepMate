import { test } from "node:test";
import assert from "node:assert/strict";

import {
  MAX_RESUMES,
  cleanFileName,
  isAnalysed,
  isResumeId,
  libraryRoomProblem,
  pickFallbackDefault,
  resumeLabel,
  toLibrary,
  toLibraryItem,
  toPublicResume,
} from "./library.js";

const id = (n) => String(n).padStart(24, "0");

test("an account keeps up to five resumes", () => {
  assert.equal(MAX_RESUMES, 5);
});

test("a new resume fits until the library is full", () => {
  for (let count = 0; count < MAX_RESUMES; count += 1) {
    assert.equal(libraryRoomProblem({ count, migrated: true }), null, `${count} resumes stored`);
  }

  assert.equal(libraryRoomProblem({ count: MAX_RESUMES, migrated: true }), "RESUME_LIMIT");
  assert.equal(libraryRoomProblem({ count: MAX_RESUMES + 1, migrated: true }), "RESUME_LIMIT");
});

test("before the migration a first resume still fits, but a second is refused up front", () => {
  assert.equal(libraryRoomProblem({ count: 0, migrated: false }), null);
  assert.equal(libraryRoomProblem({ count: 1, migrated: false }), "RESUME_LIBRARY_NOT_MIGRATED");
  // A full library says so, whatever the migration state.
  assert.equal(libraryRoomProblem({ count: MAX_RESUMES, migrated: false }), "RESUME_LIMIT");
});

test("an unknown migration state counts as migrated, so nothing is refused on a guess", () => {
  assert.equal(libraryRoomProblem({ count: 1 }), null);
  assert.equal(libraryRoomProblem({ count: 1, migrated: undefined }), null);
  assert.equal(libraryRoomProblem({ count: 1, migrated: null }), null);
});

test("resume ids are 24 hex characters", () => {
  assert.equal(isResumeId("64b7f9c2f1a2b3c4d5e6f7a8"), true);

  for (const value of ["", "123", "64b7f9c2f1a2b3c4d5e6f7az", 42, null, { $ne: 1 }, ["64b7f9c2f1a2b3c4d5e6f7a8"]]) {
    assert.equal(isResumeId(value), false, `${JSON.stringify(value)} should be refused`);
  }
});

test("file names lose their path, extension and control characters", () => {
  assert.equal(cleanFileName("C:\\Users\\me\\Priya  Sharma.PDF"), "Priya Sharma");
  assert.equal(cleanFileName("../../etc/resume.pdf"), "resume");
  assert.equal(cleanFileName("bad\u0000name\u0007.pdf"), "badname");
  assert.equal(cleanFileName("x".repeat(300)).length, 120);
  // The extension goes before the cap, so a long name never ends in a stub such as ".p".
  assert.equal(cleanFileName(`${"x".repeat(118)}.pdf`), "x".repeat(118));
  assert.equal(cleanFileName(undefined), "");
});

test("file names keep readable spacing and composed characters", () => {
  assert.equal(cleanFileName("Priya\tSharma.pdf"), "Priya Sharma");
  // NEL is whitespace, although JavaScript's \s does not match it.
  assert.equal(cleanFileName("Priya\u0085Sharma.pdf"), "Priya Sharma");
  assert.equal(cleanFileName("cv.pdf "), "cv");
  assert.equal(cleanFileName(".pdf"), "");
  assert.equal(cleanFileName("Re\u0301sume\u0301.pdf"), "R\u00e9sum\u00e9");
  // A removed control between a letter and its accent must not stop them composing.
  assert.equal(cleanFileName("Re\u202E\u0301sume.pdf"), "R\u00e9sume");
  // Removing a control can leave two spaces side by side.
  assert.equal(cleanFileName("a \u202E b.pdf"), "a b");
});

test("bidi embedding, override and isolate controls, and C1 controls, cannot reorder or hide part of a name", () => {
  assert.equal(cleanFileName("res\u202Eume\u009B.pdf"), "resume");
  assert.equal(cleanFileName("cv\u2066final\u2069.pdf"), "cvfinal");
});

test("the length cap never cuts through a visible character", () => {
  const capped = cleanFileName(`${"x".repeat(119)}\u{1F600}more`);

  assert.equal(Array.from(capped).length, 120);
  assert.equal(capped.isWellFormed(), true);
  assert.ok(capped.endsWith("\u{1F600}"));

  // A flag is two code points; when it does not fit whole it is left out, not halved.
  assert.equal(cleanFileName(`${"x".repeat(119)}\u{1F1EE}\u{1F1F3}`), "x".repeat(119));

  // A family emoji is seven code points held together by zero-width joiners.
  const family = "\u{1F469}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F466}";
  assert.equal(cleanFileName(`${"x".repeat(116)}${family}`), "x".repeat(116));

  // A space left at the cap is trimmed.
  assert.equal(cleanFileName(`${"x".repeat(119)} tail`), "x".repeat(119));

  // The first cut, on the raw name, keeps characters whole too, even when most of what precedes them is removed later.
  const technologist = "\u{1F469}\u200D\u{1F4BB}";
  assert.equal(cleanFileName(`${" ".repeat(998)}${technologist}`), "");
});

test("resumes stored before the library count as analysed", () => {
  assert.equal(isAnalysed({}), true);
  assert.equal(isAnalysed({ analysed: false }), false);
});

test("an analysed resume is named by its role and file, an uploaded one by its file", () => {
  assert.equal(
    resumeLabel({ suggestedRole: "Backend Developer", fileName: "priya-amazon" }),
    "Backend Developer (priya-amazon)"
  );
  assert.equal(resumeLabel({ suggestedRole: "QA Engineer" }), "QA Engineer");
  // A role left on a resume that was never analysed is ignored.
  assert.equal(
    resumeLabel({ analysed: false, suggestedRole: "Backend Developer", fileName: "priya-backend" }),
    "priya-backend"
  );
  // Without a role, the file name comes before the candidate's name.
  assert.equal(resumeLabel({ suggestedRole: "", fileName: "cv", name: "Priya Sharma" }), "cv");
  assert.equal(resumeLabel({ suggestedRole: "", fileName: "", name: "Priya Sharma" }), "Priya Sharma");
  assert.equal(resumeLabel({ analysed: false }), "Untitled resume");
});

test("two resumes tailored for the same role get different labels", () => {
  assert.notEqual(
    resumeLabel({ suggestedRole: "Backend Developer", fileName: "priya-amazon" }),
    resumeLabel({ suggestedRole: "Backend Developer", fileName: "priya-startup" })
  );
});

test("a file named after its role is not repeated in the label", () => {
  assert.equal(resumeLabel({ suggestedRole: "Backend Developer", fileName: "backend-developer" }), "Backend Developer");
  assert.equal(resumeLabel({ suggestedRole: "Backend Developer", fileName: "Backend Developer" }), "Backend Developer");
  // A decomposed accent in the role still matches the composed file name.
  assert.equal(
    resumeLabel({ suggestedRole: "Re\u0301sume\u0301 Writer", fileName: "r\u00e9sum\u00e9-writer" }),
    "Re\u0301sume\u0301 Writer"
  );
});

test("the stored default is listed first, then the newest", () => {
  const library = toLibrary([
    { _id: id(1), suggestedRole: "Old", isDefault: false, updatedAt: "2026-09-01" },
    { _id: id(2), suggestedRole: "Chosen", isDefault: true, updatedAt: "2026-08-01" },
    { _id: id(3), analysed: false, fileName: "new-upload", isDefault: false, updatedAt: "2026-09-10" },
  ]);

  assert.deepEqual(library.map((item) => item._id), [id(2), id(3), id(1)]);
  assert.deepEqual(library.map((item) => item.isDefault), [true, false, false]);
  assert.equal(library[1].score, null, "an unscored resume has no score");
});

test("without a stored default the newest analysed resume is shown as the default", () => {
  const library = toLibrary([
    { _id: id(1), suggestedRole: "Older", updatedAt: "2026-09-01" },
    { _id: id(2), analysed: false, fileName: "newest-but-unscored", updatedAt: "2026-09-12" },
    { _id: id(3), suggestedRole: "Newer", updatedAt: "2026-09-05" },
  ]);

  assert.deepEqual(library.filter((item) => item.isDefault).map((item) => item._id), [id(3)]);
});

test("equal update times are ordered by id, newest first, and empty entries are ignored", () => {
  const library = toLibrary([
    { _id: id(1), suggestedRole: "A", updatedAt: "2026-09-01" },
    null,
    { _id: id(2), suggestedRole: "B", updatedAt: "2026-09-01" },
  ]);

  assert.deepEqual(library.map((item) => item._id), [id(2), id(1)]);
  assert.equal(library[0].isDefault, true);
});

test("two stored defaults resolve to the newest, whatever the input order", () => {
  const older = { _id: id(1), suggestedRole: "A", isDefault: true, updatedAt: "2026-09-01" };
  const newer = { _id: id(2), suggestedRole: "B", isDefault: true, updatedAt: "2026-09-05" };

  for (const input of [[older, newer], [newer, older]]) {
    assert.deepEqual(
      toLibrary(input).filter((item) => item.isDefault).map((item) => item._id),
      [id(2)]
    );
  }
});

test("listing a library leaves the caller's array and resumes untouched", () => {
  const input = [
    { _id: id(1), suggestedRole: "A", isDefault: false, updatedAt: "2026-09-01" },
    { _id: id(2), suggestedRole: "B", isDefault: false, updatedAt: "2026-09-05" },
  ];
  const before = structuredClone(input);

  toLibrary(input);

  assert.deepEqual(input, before);
});

test("a library with nothing analysed has no default", () => {
  const library = toLibrary([
    { _id: id(1), analysed: false, fileName: "a" },
    { _id: id(2), analysed: false, fileName: "b" },
  ]);

  assert.equal(library.some((item) => item.isDefault), false);
});

test("scores and roles pass through for analysed resumes only", () => {
  const [scored, zero, unscored] = toLibrary([
    { _id: id(3), suggestedRole: "A", score: 78, updatedAt: "2026-09-03" },
    { _id: id(2), suggestedRole: "B", score: 0, updatedAt: "2026-09-02" },
    { _id: id(1), analysed: false, suggestedRole: "Stale", score: 0, fileName: "c", updatedAt: "2026-09-01" },
  ]);

  assert.equal(scored.score, 78);
  assert.equal(zero.score, 0);
  assert.equal(unscored.score, null);
  assert.equal(unscored.suggestedRole, "");
});

test("the fallback default is the newest analysed resume", () => {
  const resumes = [
    { _id: id(1), updatedAt: "2026-09-01" },
    { _id: id(2), updatedAt: "2026-09-05" },
    { _id: id(3), analysed: false, updatedAt: "2026-09-09" },
  ];

  assert.equal(pickFallbackDefault(resumes)._id, id(2));
  assert.equal(pickFallbackDefault([{ _id: id(4), analysed: false }]), null);
  assert.equal(pickFallbackDefault([null, { _id: id(5), updatedAt: "2026-09-01" }])._id, id(5));
  assert.equal(pickFallbackDefault(undefined), null);
});

test("the public resume never carries the PDF text", () => {
  const resume = toPublicResume({ _id: id(1), extractedText: "secret", __v: 3, suggestedRole: "QA Engineer" });

  assert.equal("extractedText" in resume, false);
  assert.equal("__v" in resume, false);
  assert.equal(resume.analysed, true);
  assert.equal(resume.label, "QA Engineer");
  assert.equal(toPublicResume(null), null);
});

test("a mongoose document is converted before its text is dropped", () => {
  const resume = toPublicResume({
    _doc: { extractedText: "secret" },
    toObject: () => ({ _id: id(1), extractedText: "secret", analysed: false, fileName: "cv" }),
  });

  assert.equal("extractedText" in resume, false);
  assert.equal("_doc" in resume, false, "the document's internals must not leak");
  assert.equal(resume.analysed, false);
  assert.equal(resume.label, "cv");
});

test("a library item has exactly the list fields and the stored default flag, never the PDF text", () => {
  const item = toLibraryItem({
    _id: id(1),
    fileName: " priya-backend ",
    suggestedRole: "Backend Developer",
    score: 78,
    isDefault: true,
    extractedText: "secret",
    createdAt: "2026-09-01",
    updatedAt: "2026-09-02",
  });

  assert.deepEqual(item, {
    _id: id(1),
    label: "Backend Developer (priya-backend)",
    fileName: "priya-backend",
    suggestedRole: "Backend Developer",
    score: 78,
    analysed: true,
    isDefault: true,
    createdAt: "2026-09-01",
    updatedAt: "2026-09-02",
  });
  assert.equal(toLibraryItem({ _id: id(2) }).score, null);
  assert.equal(toLibraryItem({ _id: id(3), isDefault: "true" }).isDefault, false);
});

test("every blank-looking letter or symbol on its own is no name", () => {
  for (const codePoint of [0x115f, 0x1160, 0x3164, 0xffa0, 0x2800]) {
    assert.equal(cleanFileName(`${String.fromCodePoint(codePoint)}.pdf`), "", `U+${codePoint.toString(16).toUpperCase()}`);
  }
});

test("a full-width file name reads the same as its role", () => {
  const fullWidth = Array.from("Backend Developer", (character) =>
    String.fromCodePoint(character === " " ? 0x3000 : character.codePointAt(0) + 0xfee0)
  ).join("");

  assert.equal(resumeLabel({ suggestedRole: "Backend Developer", fileName: fullWidth }), "Backend Developer");
});

test("a name with nothing visible in it is empty, so the label falls back", () => {
  assert.equal(cleanFileName("\u200B.pdf"), "");
  assert.equal(cleanFileName("\u2060\u200E"), "");
  // Hangul fillers are letters and the empty braille pattern is a symbol, but both render blank.
  assert.equal(cleanFileName("\u3164\u3164.pdf"), "");
  assert.equal(cleanFileName("\u2800"), "");
  assert.equal(resumeLabel({ fileName: cleanFileName("\u200B.pdf"), name: "Priya Sharma" }), "Priya Sharma");
});

test("words that differ only in a vowel sign keep both parts of the label", () => {
  assert.equal(
    resumeLabel({ suggestedRole: "\u0915\u093E\u092E", fileName: "\u0915\u092E" }),
    "\u0915\u093E\u092E (\u0915\u092E)"
  );
});
