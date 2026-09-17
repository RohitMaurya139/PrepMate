/**
 * Immutable edits addressed by id: a section, an entry in it, or a bullet in
 * that entry.
 *
 * A ref that no longer exists -- an entry deleted while an AI suggestion for
 * it was loading, say -- changes nothing, instead of landing on whatever slid
 * into its place. Untouched parts keep their identity, so React skips them.
 */

/** The list inside an entry that holds its bullet-like children. */
const CHILD_LISTS = Object.freeze({
  experience: "bullets",
  projects: "bullets",
  positions: "bullets",
  customSections: "items",
});

/** A stable string for a ref, e.g. "experience:<entryId>:<bulletId>". */
export const refKey = ({ section, entryId, bulletId } = {}) => [section, entryId, bulletId].filter(Boolean).join(":");

const findById = (list, id) => (Array.isArray(list) ? list.find((item) => item.id === id) : undefined);

export const getAt = (resume, ref = {}) => {
  const { section, entryId, bulletId } = ref;

  if (!section || !Object.hasOwn(resume, section)) return undefined;
  if (!entryId) return resume[section];

  const entry = findById(resume[section], entryId);

  if (!entry || !bulletId) return entry;

  return Object.hasOwn(CHILD_LISTS, section) ? findById(entry[CHILD_LISTS[section]], bulletId) : undefined;
};

const replaceById = (list, id, updater) => {
  const index = list.findIndex((item) => item.id === id);

  if (index === -1) return list;

  const updated = updater(list[index]);

  if (updated === list[index]) return list;

  const next = list.slice();
  next[index] = updated;

  return next;
};

/** Apply `updater` to the value at `ref`, returning a new resume (or the same one if nothing changed). */
export const updateAt = (resume, ref, updater) => {
  const { section, entryId, bulletId } = ref ?? {};

  if (!section || !Object.hasOwn(resume, section)) return resume;

  if (!entryId) {
    const next = updater(resume[section]);
    return next === resume[section] ? resume : { ...resume, [section]: next };
  }

  if (!Array.isArray(resume[section])) return resume;
  if (bulletId && !Object.hasOwn(CHILD_LISTS, section)) return resume;

  const list = replaceById(resume[section], entryId, (entry) => {
    if (!bulletId) return updater(entry);

    const childKey = CHILD_LISTS[section];
    const children = replaceById(entry[childKey], bulletId, updater);

    return children === entry[childKey] ? entry : { ...entry, [childKey]: children };
  });

  return list === resume[section] ? resume : { ...resume, [section]: list };
};

const move = (list, from, delta) => {
  const to = from + delta;

  if (from === -1 || to < 0 || to >= list.length) return list;

  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);

  return next;
};

/** Move an item up (-1) or down (+1); at either end the list is returned unchanged. */
export const moveById = (list, id, delta) => move(list, list.findIndex((item) => item.id === id), delta);

/** Move a plain value, such as a section key in the section order. */
export const moveValue = (list, value, delta) => move(list, list.indexOf(value), delta);

/**
 * Move `value` past its neighbour among `visible` (the keys the user can see),
 * leaving every other key where it is. Moving "Education" up in the section
 * list must not merely swap it with a hidden section in between.
 */
export const moveAmong = (list, value, visible, delta) => {
  const shown = visible.filter((key) => list.includes(key));
  const position = shown.indexOf(value);
  const neighbour = shown[position + delta];

  if (position === -1 || neighbour === undefined) return list;

  const next = list.slice();
  const from = next.indexOf(value);
  const to = next.indexOf(neighbour);

  [next[from], next[to]] = [next[to], next[from]];

  return next;
};

export const removeById = (list, id) => {
  const next = list.filter((item) => item.id !== id);
  return next.length === list.length ? list : next;
};
