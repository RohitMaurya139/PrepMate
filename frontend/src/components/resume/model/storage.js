/**
 * The builder's local copy of a resume draft.
 *
 * Version 2 drafts live under a new key, so a tab still running the old
 * builder (which only reads version 1) can never overwrite one. A version 1
 * draft is migrated when read, and left in place until the server has a copy.
 *
 * Pure: the storage object is passed in, so this runs under `node --test`.
 */

import { migrateV1 } from "./migrate.js";
import { normaliseResume } from "./schema.js";
import { editorSections } from "./sections.js";

export const ENVELOPE_VERSION = 2;

/** Drafts are per user, so a shared computer never shows one person's resume to the next. */
export const draftKeyV1 = (userId) => `fresherai:resume-draft:${userId || "anonymous"}`;

export const draftKeyV2 = (userId) => `fresherai:resume-draft:v2:${userId || "anonymous"}`;

/** The old wizard's steps, mapped onto the builder's sections. */
const V1_STEP_SECTIONS = { 1: "contact", 2: "summary", 3: "skills", 4: "experience", 5: "projects", 6: "education" };

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

const sectionOrContact = (value, resume) => (editorSections(resume).includes(value) ? value : "contact");

/** Storage can be missing, blocked or full (private windows, quotas). */
const read = (storage, key) => {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
};

/** `pending` marks changes the server hasn't confirmed yet, so a reload knows to sync them. */
export const serializeEnvelope = ({
  data,
  activeSection = "contact",
  savedAt = new Date().toISOString(),
  draftId = null,
  serverVersion = null,
  pending = false,
}) => JSON.stringify({ v: ENVELOPE_VERSION, data, activeSection, savedAt, draftId, serverVersion, pending: pending === true });

/** A version 2 envelope, or null when it is corrupt or from a newer builder. */
export const parseEnvelope = (raw) => {
  if (!raw) return null;

  let parsed;

  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (parsed?.v !== ENVELOPE_VERSION || !isObject(parsed.data)) return null;

  const data = normaliseResume(parsed.data);

  return {
    data,
    activeSection: sectionOrContact(parsed.activeSection, data),
    savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : null,
    draftId: typeof parsed.draftId === "string" && parsed.draftId ? parsed.draftId : null,
    serverVersion: Number.isInteger(parsed.serverVersion) ? parsed.serverVersion : null,
    pending: parsed.pending === true,
  };
};

const parseV1 = (raw) => {
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw);
    return parsed?.v === 1 && isObject(parsed.data) ? parsed : null;
  } catch {
    return null;
  }
};

/**
 * The user's local draft: `{ source, draft }` where source is "v2", "v1"
 * (migrated), "none", or "unreadable" -- a version 2 draft exists but cannot
 * be read, so the caller must not save over it.
 */
export const readLocalDraft = (storage, userId) => {
  const rawV2 = read(storage, draftKeyV2(userId));

  if (rawV2 !== null) {
    const envelope = parseEnvelope(rawV2);
    return envelope ? { source: "v2", draft: envelope } : { source: "unreadable", draft: null };
  }

  const v1 = parseV1(read(storage, draftKeyV1(userId)));

  if (!v1) return { source: "none", draft: null };

  const data = migrateV1(v1.data);

  return {
    source: "v1",
    draft: {
      data,
      activeSection: sectionOrContact(V1_STEP_SECTIONS[v1.step], data),
      savedAt: typeof v1.savedAt === "string" ? v1.savedAt : null,
      draftId: null,
      serverVersion: null,
      pending: false,
    },
  };
};
