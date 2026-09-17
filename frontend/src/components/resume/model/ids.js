/**
 * Stable ids for resume entries, bullets, skill groups and custom sections.
 *
 * The builder keys, updates and removes things by identity. Index keys let a
 * late AI suggestion land on whichever entry slid into a deleted one's place.
 */
export const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
