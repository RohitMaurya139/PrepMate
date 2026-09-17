/**
 * Pure helpers for the resume library: up to MAX_RESUMES resumes per account,
 * one of them the default that interviews, roadmaps and the builder import use.
 *
 * No mongoose or Redis here, so every rule can be unit tested with `node --test`.
 */

export const MAX_RESUMES = 5;

// Counted in code points. One code point can take two UTF-16 units, and a
// Mongoose `maxlength` counts units, so one on fileName would have to be 240.
const MAX_FILE_NAME = 120;
const OBJECT_ID = /^[0-9a-f]{24}$/i;

/** Far longer than any real file name; keeps normalisation fast on hostile input. */
const MAX_RAW_NAME = 1000;

/** Control characters, and the bidi embedding, override and isolate controls that can reorder a displayed name. */
const UNSAFE_CHARACTERS = /[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu;

/** Whitespace, including NEL (U+0085), which JavaScript's `\s` does not match. */
const WHITESPACE = /[\s\u0085]+/g;

/** A letter, digit, punctuation mark or symbol: without one, a name would render blank. */
const VISIBLE = /[\p{L}\p{N}\p{P}\p{S}]/u;

/** Letters and symbols that still render as blank space: Hangul fillers and the empty braille pattern. */
const BLANK_LOOKING = /[\u115F\u1160\u3164\uFFA0\u2800]/gu;

/** Splits text into characters as users see them: a flag, an emoji sequence, a conjunct. */
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** At most `max` code points, never ending partway through a character as users see it. */
const capLength = (value, max) => {
  let result = "";
  let length = 0;

  for (const { segment } of graphemes.segment(value)) {
    length += Array.from(segment).length;

    if (length > max) break;

    result += segment;
  }

  return result;
};

/** Checked before any query, so a malformed id is a clear 400 rather than a CastError. */
export const isResumeId = (value) => typeof value === "string" && OBJECT_ID.test(value);

/** Resumes stored before the library existed carry no flag, and every one of them was analysed. */
export const isAnalysed = (resume) => resume?.analysed !== false;

/**
 * Why a new resume can't be stored, as the error code to answer with, or null
 * when it can. `count` is how many resumes the account holds. `migrated` is
 * false only while the database still has the old one-resume-per-user index
 * (config/db.js): that index lets a first resume in but refuses a second, so
 * the second is refused up front, before anything is charged. Anything but an
 * explicit false counts as migrated, so nothing is refused on a guess.
 */
export const libraryRoomProblem = ({ count, migrated }) => {
  if (count >= MAX_RESUMES) return "RESUME_LIMIT";
  if (migrated === false && count > 0) return "RESUME_LIBRARY_NOT_MIGRATED";

  return null;
};

const text = (value) => (typeof value === "string" ? value.trim() : "");

/**
 * The uploaded file's name, safe to store and show. Multer is set to decode it
 * as UTF-8 (middleware/multer.js), but what arrives can still carry a path,
 * control characters, or bidi embedding, override and isolate controls (the
 * LRM, RLM and ALM marks stay, because Arabic and Hebrew names can need them).
 * Whitespace becomes single spaces, the name is NFC-normalised (macOS can send
 * it decomposed), a ".pdf" extension is dropped, the length cap never cuts
 * through a visible character, and a name with nothing visible becomes empty.
 */
export const cleanFileName = (value) => {
  if (typeof value !== "string") return "";

  const name = capLength(value.split(/[\\/]/).pop(), MAX_RAW_NAME)
    .replace(WHITESPACE, " ")
    .replace(UNSAFE_CHARACTERS, "")
    // After stripping, so an accent separated from its letter by a removed control still composes.
    .normalize("NFC")
    // Stripping can leave two spaces side by side.
    .replace(/ {2,}/g, " ")
    .trim()
    .replace(/\.pdf$/i, "")
    .trim();

  const capped = capLength(name, MAX_FILE_NAME).trim();

  // Nothing visible left (only zero-width spaces or Hangul fillers, say): no name, so the label falls back.
  return VISIBLE.test(capped.replace(BLANK_LOOKING, "")) ? capped : "";
};

/**
 * Letters, combining marks and digits only, compatibility-normalised and lower
 * case, so "Backend-Developer", "backend developer" and a decomposed or
 * full-width spelling all read the same, while vowel signs still tell words
 * apart. Only compared, never shown.
 */
const squash = (value) => value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");

/**
 * What the picker and match history call a resume. An analysed resume is named
 * by the role it suits plus its file, so two resumes tailored for the same role
 * stay distinguishable (a file already named after the role is not repeated);
 * one that was only uploaded is named by its file.
 */
export const resumeLabel = (resume) => {
  const role = isAnalysed(resume) ? text(resume?.suggestedRole) : "";
  const file = text(resume?.fileName);

  if (role && file && squash(role) !== squash(file)) return `${role} (${file})`;

  return role || file || text(resume?.name) || "Untitled resume";
};

const time = (value) => new Date(value ?? 0).getTime() || 0;

/** Plain string order, which for lowercase hex ids is MongoDB's `_id` order whatever the server's locale. */
const byIdDescending = (a, b) => (String(a._id) < String(b._id)) - (String(a._id) > String(b._id));

/** Newest first; equal times fall back to the id, so the order never depends on the input. */
const byNewest = (a, b) => time(b.updatedAt) - time(a.updatedAt) || byIdDescending(a, b);

/** The newest analysed resume: the default when none is marked, or after the default is deleted. */
export const pickFallbackDefault = (resumes) =>
  (resumes ?? []).filter((resume) => resume && isAnalysed(resume)).sort(byNewest)[0] ?? null;

/**
 * One library entry as the browser sees it: no PDF text, no analysis detail.
 * `isDefault` is the stored flag; `toLibrary` overwrites it so at most one entry is marked.
 */
export const toLibraryItem = (resume) => {
  const analysed = isAnalysed(resume);

  return {
    _id: String(resume._id),
    label: resumeLabel(resume),
    fileName: text(resume.fileName),
    suggestedRole: analysed ? text(resume.suggestedRole) : "",
    score: analysed && Number.isFinite(resume.score) ? resume.score : null,
    analysed,
    isDefault: resume.isDefault === true,
    createdAt: resume.createdAt,
    updatedAt: resume.updatedAt,
  };
};

/** The whole library: exactly one default when any resume is analysed, listed first, then newest. */
export const toLibrary = (resumes) => {
  // Sorted first, so even two stored defaults (the unique index should prevent that) resolve to the newest.
  const list = (resumes ?? []).filter(Boolean).sort(byNewest);
  const defaultResume = list.find((resume) => resume.isDefault === true) ?? pickFallbackDefault(list);
  const defaultId = defaultResume ? String(defaultResume._id) : null;

  return list
    .map((resume) => ({ ...toLibraryItem(resume), isDefault: String(resume._id) === defaultId }))
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
};

/** The full resume as the browser sees it. The raw PDF text (up to 20 KB) stays server-side. */
export const toPublicResume = (resume) => {
  if (!resume) return resume;

  const { extractedText, __v, ...rest } = typeof resume.toObject === "function" ? resume.toObject() : resume;

  return { ...rest, analysed: isAnalysed(rest), label: resumeLabel(rest) };
};
