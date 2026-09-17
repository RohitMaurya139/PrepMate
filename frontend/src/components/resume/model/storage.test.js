import { test } from "node:test";
import assert from "node:assert/strict";

import { fresherV1, fresherV2 } from "../../../../tests/fixtures/resumes.js";
import { draftKeyV1, draftKeyV2, parseEnvelope, readLocalDraft, serializeEnvelope } from "./storage.js";
import { normaliseResume } from "./schema.js";

/** A localStorage stand-in backed by a Map. */
const memoryStorage = (entries = {}) => {
  const map = new Map(Object.entries(entries));

  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
};

const v1Envelope = (step) => JSON.stringify({ v: 1, data: fresherV1, step, savedAt: "2026-09-13T10:00:00.000Z" });

test("a v2 envelope round-trips with its active section and server metadata", () => {
  const data = normaliseResume(fresherV2);
  const raw = serializeEnvelope({ data, activeSection: "projects", draftId: "draft-1", serverVersion: 4 });
  const envelope = parseEnvelope(raw);

  assert.deepEqual(envelope.data, data);
  assert.equal(envelope.activeSection, "projects");
  assert.equal(envelope.draftId, "draft-1");
  assert.equal(envelope.serverVersion, 4);
  assert.equal(typeof envelope.savedAt, "string");
});

test("a v1 draft is migrated, its step becomes the active section, and it is left in place", () => {
  const storage = memoryStorage({ [draftKeyV1("user-1")]: v1Envelope(4) });

  const { source, draft } = readLocalDraft(storage, "user-1");

  assert.equal(source, "v1");
  assert.equal(draft.activeSection, "experience");
  assert.equal(draft.savedAt, "2026-09-13T10:00:00.000Z");
  assert.equal(draft.data.experience[0].bullets.length, 4);
  assert.equal(draft.draftId, null);
  assert.ok(storage.map.has(draftKeyV1("user-1")), "the v1 draft stays until the server has a copy");
});

test("a v2 draft wins over an older v1 draft", () => {
  const data = normaliseResume({ contact: { name: "From v2" } });
  const storage = memoryStorage({
    [draftKeyV1("user-1")]: v1Envelope(2),
    [draftKeyV2("user-1")]: serializeEnvelope({ data, activeSection: "summary" }),
  });

  const { source, draft } = readLocalDraft(storage, "user-1");

  assert.equal(source, "v2");
  assert.equal(draft.data.contact.name, "From v2");
});

test("a corrupt or newer v2 draft is reported as unreadable, so it is never overwritten", () => {
  for (const raw of ["{not json", JSON.stringify({ v: 3, data: {} }), JSON.stringify({ v: 2, data: "nope" })]) {
    const storage = memoryStorage({ [draftKeyV2("user-1")]: raw, [draftKeyV1("user-1")]: v1Envelope(1) });

    assert.deepEqual(readLocalDraft(storage, "user-1"), { source: "unreadable", draft: null }, raw);
    assert.equal(parseEnvelope(raw), null, raw);
  }
});

test("no draft, a corrupt v1 draft, or storage that throws all read as none", () => {
  assert.deepEqual(readLocalDraft(memoryStorage(), "user-1"), { source: "none", draft: null });
  assert.deepEqual(readLocalDraft(memoryStorage({ [draftKeyV1("user-1")]: "{oops" }), "user-1"), { source: "none", draft: null });

  const blocked = {
    getItem: () => {
      throw new Error("SecurityError");
    },
  };

  assert.deepEqual(readLocalDraft(blocked, "user-1"), { source: "none", draft: null });
});

test("an unknown active section falls back to contact, and a custom section is kept when it exists", () => {
  const data = normaliseResume({ customSections: [{ id: "c1", title: "Volunteering" }] });

  assert.equal(parseEnvelope(serializeEnvelope({ data, activeSection: "bogus" })).activeSection, "contact");
  assert.equal(parseEnvelope(serializeEnvelope({ data, activeSection: "custom:c1" })).activeSection, "custom:c1");
  assert.equal(parseEnvelope(serializeEnvelope({ data, activeSection: "custom:gone" })).activeSection, "contact");
});

test("whether this device has unsaved changes survives a reload", () => {
  const data = normaliseResume(fresherV2);

  assert.equal(parseEnvelope(serializeEnvelope({ data, draftId: "d1", serverVersion: 3, pending: true })).pending, true);
  assert.equal(parseEnvelope(serializeEnvelope({ data })).pending, false);
  assert.equal(parseEnvelope(JSON.stringify({ v: 2, data: {}, pending: "yes" })).pending, false);
});

test("drafts are stored per user, under a key the old builder never reads", () => {
  assert.notEqual(draftKeyV2("user-1"), draftKeyV2("user-2"));
  assert.notEqual(draftKeyV2("user-1"), draftKeyV1("user-1"));
  assert.equal(draftKeyV1("user-1"), "fresherai:resume-draft:user-1");
});
