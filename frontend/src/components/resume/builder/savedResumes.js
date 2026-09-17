/**
 * Words for the builder's saved resumes: what the header says about saving,
 * and how long ago a resume was edited.
 */

export const SAVE_STATUSES = Object.freeze(["unreadable", "loading", "offline", "error", "conflict", "saving", "idle", "pending", "saved"]);

export const SAVE_STATUS_TEXT = Object.freeze({
  unreadable: "Not saving",
  loading: "Loading your saved resumes…",
  offline: "Not saved yet · kept on this device",
  error: "Not saved",
  conflict: "Changed somewhere else",
  saving: "Saving…",
  pending: "Saving…",
  idle: "Changes save automatically",
  saved: "All changes saved",
});

/** Sync states shown as they are; the others depend on whether anything is waiting to be saved. */
const AS_IS = new Set(["loading", "offline", "error", "conflict", "saving"]);

/**
 * One status for the header and banners. `sync` is the last save's state,
 * `hasCurrent` whether a saved resume is open, `empty` whether the resume has
 * any content, and `dirty` whether it differs from what the account last confirmed.
 */
export const saveStatus = ({ unreadable, sync, hasCurrent, empty, dirty }) => {
  if (unreadable) return "unreadable";
  if (AS_IS.has(sync)) return sync;
  if (!hasCurrent) return empty ? "idle" : "pending";

  return dirty ? "pending" : "saved";
};

/** "Edited 5 min ago", or the date once it's a day old. `now` is a Date or a timestamp. */
export const editedLabel = (iso, now = Date.now()) => {
  const time = typeof iso === "string" ? Date.parse(iso) : Number.NaN;

  if (Number.isNaN(time)) return "";

  const minutes = Math.floor((Number(now) - time) / 60_000);

  if (minutes < 1) return "Edited just now";
  if (minutes < 60) return `Edited ${minutes} min ago`;

  const hours = Math.floor(minutes / 60);

  if (hours < 24) return `Edited ${hours} h ago`;

  return `Edited ${new Date(time).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;
};
