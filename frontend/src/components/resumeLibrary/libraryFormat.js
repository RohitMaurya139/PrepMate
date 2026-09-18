/**
 * Display rules for the resume library, shared by the JD Match picker and the
 * Scorer. Pure (no React, no window), so they run under `node --test`.
 */

/** Mirrors MAX_RESUMES in the resume service. */
export const MAX_RESUMES = 5;

import { formatDay } from "../scorer/reportView.js";

/**
 * "18 Sep", the same as every other date in the app. The browser locale used to
 * decide here, so the picker read "Sep 18" beside "18 Sep" everywhere else.
 */
const shortDate = formatDay;

/** The line under a resume's name: its score, or that it has none yet, and when it changed. */
export const resumeMeta = (item) =>
  [
    item?.analysed === false ? "Not scored yet" : Number.isFinite(item?.score) ? `${item.score}/100` : "Scored",
    shortDate(item?.updatedAt ?? item?.createdAt),
  ]
    .filter(Boolean)
    .join(" · ");

/**
 * Which resume a picker shows as selected: the user's choice while it still
 * exists, otherwise the default, otherwise the first.
 */
export const selectedResumeId = (items, chosenId) => {
  if (!Array.isArray(items) || items.length === 0) return null;
  if (chosenId && items.some((item) => item._id === chosenId)) return chosenId;
  return (items.find((item) => item.isDefault) ?? items[0])._id;
};

/** How to present the free keyword check, or null when it has nothing useful to say. */
export const describeFit = (preview) => {
  if (!preview) return null;

  const matched = preview.matched?.length ?? 0;
  const total = preview.jdSkills?.length ?? 0;

  if (preview.fit === "unrelated") {
    return {
      tone: "warning",
      title: "This resume looks unrelated to the job",
      detail: `None of the ${total} skills the job asks for appear in it. Pick another resume, or match anyway.`,
    };
  }

  if (preview.fit === "low") {
    return {
      tone: "caution",
      title: "Low keyword overlap",
      detail: `${matched} of ${total} skills from the job appear in this resume.`,
    };
  }

  if (preview.fit === "good") {
    return {
      tone: "ok",
      title: "Good keyword overlap",
      detail: `${matched} of ${total} skills from the job appear in this resume.`,
    };
  }

  return null;
};
