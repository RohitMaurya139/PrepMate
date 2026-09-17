/**
 * Rules for keeping this device's copy of a resume and its saved copy in step.
 *
 * Pure, so the decisions are tested without a browser or a server; the
 * builder's hooks carry them out.
 */

/**
 * What to open when the builder loads.
 *
 * `local` describes this device's copy: `{ draftId, serverVersion, pending, empty }`,
 * where `pending` means it has changes the server hasn't confirmed. `drafts`
 * is the account's saved resumes, most recently edited first.
 */
export const bootPlan = ({ local, drafts }) => {
  const saved = Array.isArray(drafts) ? drafts : [];
  const known = local?.draftId ? saved.find((draft) => draft.id === local.draftId) : undefined;

  if (known) {
    if (known.version === local.serverVersion) return { type: "keep-local", id: known.id, version: known.version };
    if (local.pending) return { type: "conflict", id: known.id, currentVersion: known.version };

    return { type: "load", id: known.id };
  }

  // Work that exists only here: never saved, or saved to a resume since deleted elsewhere.
  if (local && !local.empty && (!local.draftId || local.pending)) return { type: "create-from-local" };

  return saved.length ? { type: "load", id: saved[0].id } : { type: "none" };
};

/** Worth retrying later: the network, rate limits and server hiccups. */
const RETRY_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);

/**
 * How to handle a failed save: `conflict` (saved elsewhere since),
 * `retry` (try again after a while), `missing` (deleted elsewhere) or
 * `refused` (this save will never succeed as it is).
 */
export const syncFailure = (error) => {
  const status = error?.response?.status;
  const data = error?.response?.data ?? {};

  if (status === 409 && data.code === "DRAFT_CONFLICT") return { kind: "conflict", currentVersion: data.currentVersion };
  if (!status || RETRY_STATUSES.has(status)) return { kind: "retry" };
  if (status === 404) return { kind: "missing" };

  return {
    kind: "refused",
    message: typeof data.message === "string" && data.message ? data.message : "This resume couldn't be saved.",
  };
};

/** 1 s, 2 s, 4 s ... capped at 30 s. */
export const retryDelay = (attempt) => Math.min(30_000, 1000 * 2 ** Math.max(0, attempt));
