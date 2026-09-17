/**
 * Which rate-limit lane a request under /api/resume counts against.
 *
 * Saving a resume while typing (drafts), downloading a PDF, and browsing the
 * resume library are frequent, cheap requests. They must neither use up the
 * 20-a-minute allowance that protects the AI endpoints nor be blocked by it,
 * so the one mount runs four limiters, each skipping requests that belong to
 * another lane.
 *
 * Paths are relative to the /api/resume mount, as Express gives them to it.
 */

const DRAFTS = /^\/drafts(?:\/[^/]+(?:\/duplicate)?)?\/?$/i;
const PDF = /^\/pdf\/?$/i;

// The library list, one resume, choosing the default and deleting. A POST to
// the list adds a PDF, which is parsed server-side, so it stays in the AI lane,
// as does POST .../analyse, whose path doesn't match.
const LIBRARY = /^\/library(?:\/[^/]+(?:\/default)?)?\/?$/i;

// JD Match's free keyword check: no model call, sent while the user types.
const JD_PREVIEW = /^\/jd-match\/preview\/?$/i;

export const RESUME_LANES = Object.freeze({
  drafts: Object.freeze({ max: 120, keyPrefix: "rl:resume-drafts" }),
  pdf: Object.freeze({ max: 10, keyPrefix: "rl:resume-pdf" }),
  library: Object.freeze({ max: 120, keyPrefix: "rl:resume-library" }),
  // The original limiter's key, so its counters carry on across a deploy.
  ai: Object.freeze({ max: 20, keyPrefix: "rl:resume" }),
});

export const resumeLane = (path, method = "GET") => {
  const value = typeof path === "string" ? path : "";
  const verb = typeof method === "string" ? method.toUpperCase() : "GET";

  if (DRAFTS.test(value)) return "drafts";
  if (PDF.test(value)) return "pdf";
  if (LIBRARY.test(value) && verb !== "POST") return "library";
  if (JD_PREVIEW.test(value) && verb === "POST") return "library";

  return "ai";
};
