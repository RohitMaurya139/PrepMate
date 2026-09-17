/**
 * Coerce the model's roadmap reply into the Roadmap schema's shape.
 *
 * The schema has required fields and strict enums, so a lowercase "medium", a
 * missing duration or a module without a description used to fail the whole
 * save after the model had already been paid for. Kept free of the LLM client
 * so it can be unit tested.
 *
 * Anything that can be computed is no longer taken from the model. Left to
 * itself it labelled a from-scratch plan "Advanced" and put "12 months" over
 * modules that added up to 36 weeks.
 */

const DIFFICULTIES = new Set(["Easy", "Medium", "Hard"]);
const DIFFICULTY_SCORE = { Easy: 0, Medium: 1, Hard: 2 };

/** Each module costs a video search and a link check, so the count is capped. */
export const MAX_MODULES = 15;

const MIN_WEEKS = 0.5;
const MAX_WEEKS = 12;
const WEEKS_PER_MONTH = 4.345;

const LIMITS = { title: 120, moduleTitle: 90, description: 500, videoQuery: 60 };

const capitalize = (value = "") =>
  String(value).charAt(0).toUpperCase() + String(value).slice(1).toLowerCase();

const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max).trim() : "");

/**
 * A module's length in weeks, from a number or from text such as "2 weeks",
 * "2-3 weeks", "10 days" or "1 month". Null when there is nothing usable.
 */
export const parseWeeks = (value) => {
  if (typeof value === "number") return Number.isFinite(value) && value > 0 ? value : null;

  const match = /(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?))?\s*(day|week|month)?/i.exec(
    String(value ?? "")
  );

  if (!match) return null;

  const low = Number(match[1]);
  const high = match[2] ? Number(match[2]) : low;
  const average = (low + high) / 2;

  if (!(average > 0)) return null;

  const unit = match[3]?.toLowerCase();

  if (unit === "day") return average / 7;
  if (unit === "month") return average * WEEKS_PER_MONTH;

  return average;
};

/** Clamped to a sensible range and rounded to the nearest half week. */
const roundWeeks = (weeks) => Math.min(MAX_WEEKS, Math.max(MIN_WEEKS, Math.round(weeks * 2) / 2));

export const formatWeeks = (weeks) => `${weeks} ${weeks === 1 ? "week" : "weeks"}`;

/** "6 weeks", or "36 weeks (~8 months)" once months read more naturally. */
export const formatTotalDuration = (weeks) =>
  weeks >= 8 ? `${formatWeeks(weeks)} (~${Math.round(weeks / WEEKS_PER_MONTH)} months)` : formatWeeks(weeks);

/**
 * Where the plan starts. Without a resume the prompt asks for a roadmap from
 * the beginning; a personalised one starts wherever its opening modules do.
 */
export const deriveLevel = (modules, { useResume } = {}) => {
  if (!useResume) return "Beginner";

  const opening = modules.slice(0, 2).map((module) => DIFFICULTY_SCORE[module.difficulty] ?? 1);

  if (!opening.length) return "Beginner";

  const average = opening.reduce((sum, score) => sum + score, 0) / opening.length;

  if (average <= 0.5) return "Beginner";
  if (average < 1.5) return "Intermediate";
  return "Advanced";
};

export const normaliseRoadmap = (parsed, state) => {
  const modules = (Array.isArray(parsed?.modules) ? parsed.modules : [])
    .filter((module) => text(module?.title, LIMITS.moduleTitle))
    .slice(0, MAX_MODULES)
    .map((module) => {
      const title = text(module.title, LIMITS.moduleTitle);
      const difficulty = capitalize(module.difficulty);
      const weeks = roundWeeks(parseWeeks(module.weeks) ?? parseWeeks(module.duration) ?? 1);

      return {
        title,
        weeks,
        duration: formatWeeks(weeks),
        difficulty: DIFFICULTIES.has(difficulty) ? difficulty : "Medium",
        // Required by the schema, which rejects an empty string.
        description:
          text(module.description, LIMITS.description) || `Study ${title} and practise it in a small project.`,
        // Not stored: the phrase the tutorial search uses.
        videoQuery: text(module.videoQuery, LIMITS.videoQuery) || title,
      };
    });

  const totalWeeks = modules.reduce((sum, module) => sum + module.weeks, 0);

  return {
    title: text(parsed?.title, LIMITS.title) || `${state.role} Roadmap`,
    totalWeeks,
    duration: formatTotalDuration(totalWeeks),
    level: deriveLevel(modules, state),
    modules,
  };
};
