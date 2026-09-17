import { builderLlm } from "../config/llm.js";
import { describeDraft } from "../lib/draft-handles.js";
import { SCORE_CATEGORIES, SEVERITIES, normaliseScoreReply } from "../lib/draft-score.js";
import { arrayOf, integer, object, oneOf, string, strings } from "./schema.js";

const CATEGORY_GUIDES = {
  impact: "bullets show results, scale or outcomes rather than duties",
  clarity: "specific, concise wording that starts with strong action verbs",
  relevance: "the content fits the target role, or an entry-level software role when none is given",
  skills: "the skills and keywords that role needs are present and backed up by the entries",
  structure: "the sections a fresher needs are present, complete and consistent",
};

const SYSTEM_PROMPT = `
You review the resumes of students and recent graduates applying for their first jobs.

Mark the resume out of 10 in each category:
${SCORE_CATEGORIES.map(({ key }) => `- ${key}: ${CATEGORY_GUIDES[key]}`).join("\n")}

Then list up to 8 specific issues, most important first. Point each at the
part of the resume it is about with the handle shown in square brackets, such
as "E1.B2" for a bullet or "SUMMARY", and say in one sentence what the
candidate should change. Finally, list 2-3 strengths.

RULES:

1. Judge only what is written; don't assume anything the resume doesn't say.
2. Use only handles that appear in the resume.
3. severity is "high", "medium" or "low".
4. Return ONLY the JSON object.
`;

const SCORE_SCHEMA = {
  name: "resume_review",
  schema: object({
    breakdown: arrayOf(object({ category: oneOf(SCORE_CATEGORIES.map(({ key }) => key)), score: integer, comment: string })),
    issues: arrayOf(object({ handle: string, severity: oneOf(SEVERITIES), message: string })),
    strengths: strings,
  }),
};

/**
 * The model's review of a builder draft: a rubric, issues and strengths.
 * The final score is combined with the checks in lib/draft-score, not taken from here.
 */
export const draftScoreAgent = ({ draft, handles }) =>
  builderLlm.invokeJson(
    [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: `Resume:\n\n${describeDraft(draft, handles)}` },
    ],
    {
      label: "builder score",
      schema: SCORE_SCHEMA,
      reasoningEffort: "low",
      deadlineMs: 60_000,
      parse: (parsed) => normaliseScoreReply(parsed, { handles }),
    }
  );
