/**
 * The user message for roadmap generation, kept apart from the agent so it can
 * be tested without the LLM client.
 *
 * The agent used to forward seven resume fields, so the weaknesses ("No
 * testing", "Limited DSA practice") and the education that sanitizeResume keeps
 * never reached the model.
 */

export const RESUME_FIELDS = Object.freeze([
  "summary",
  "suggestedRole",
  "score",
  "education",
  "experience",
  "projects",
  "skills",
  "strengths",
  "weaknesses",
  "missingSkills",
  "recommendations",
]);

/** The resume fields the prompt uses, or null for a roadmap that is not personalised. */
export const resumeContext = (state) =>
  state.useResume && state.resume
    ? Object.fromEntries(RESUME_FIELDS.map((field) => [field, state.resume[field]]))
    : null;

export const buildRoadmapMessage = (state) =>
  [
    `Target Role:\n${state.role}`,
    `Target Package:\n${state.targetPackage}`,
    `Resume:\n${JSON.stringify(resumeContext(state), null, 2)}`,
  ].join("\n\n");
