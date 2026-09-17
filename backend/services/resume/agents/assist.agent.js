import llm from "../config/llm.js";
import { bulletOptions, sectionOptions, tipsFrom } from "../lib/bullet-options.js";
import { object, strings } from "./schema.js";

const SECTION_GUIDES = {
  summary:
    "Write a professional summary of 2-4 sentences (40-80 words), without first-person pronouns " +
    '(for example "Backend developer with..."). Lead with the strongest relevant skills and ' +
    "say what kind of role the candidate is looking for.",
  experience:
    "Rewrite this work experience description as 3-5 resume bullet points. Start each with a " +
    "strong action verb and focus on impact and the technologies used.",
  project:
    "Rewrite this project description as 2-4 resume bullet points. Explain what was built, " +
    "with which technologies, and what the candidate personally did.",
};

export const ASSIST_SECTIONS = Object.keys(SECTION_GUIDES);

const REWRITE_SCHEMA = { name: "resume_rewrite", schema: object({ options: strings, tips: strings }) };

const systemPrompt = (section) => `
You are an expert resume writer for early-career candidates.

${SECTION_GUIDES[section]}

RULES:

1. Stay truthful. Use only facts from the provided text and context. Never
   invent employers, metrics, numbers, awards or technologies.
2. Keep numbers that appear in the input; never add new ones.
3. Tailor the wording to the target role when one is given.
4. Plain text only. For bullet points, put each bullet on its own line
   starting with "• ".
5. Write 2-3 alternative versions in "options", best first. Make them
   genuinely different, for example in emphasis or wording.
6. Also return 2-3 short tips for improving this section further.
7. Return ONLY valid JSON: {"options": ["", ""], "tips": []}
`;

const CONTEXT_LABELS = {
  role: "Role",
  company: "Company",
  techStack: "Tech stack",
  skills: "Skills",
  experienceTitles: "Experience",
  projectNames: "Projects",
  education: "Education",
};

const contextLinesOf = (context, labels) =>
  Object.entries(labels)
    .filter(([field]) => context?.[field])
    .map(([field, label]) => `${label}: ${context[field]}`);

/**
 * Suggest better versions of one resume section. Nothing is stored.
 * `improved` is the first option, for callers that show a single suggestion.
 */
export const assistAgent = ({ section, text, targetRole, context }) => {
  const contextLines = contextLinesOf(context, CONTEXT_LABELS);

  // What a rewrite may take its numbers from: the text itself and the context sent with it.
  const source = [text, ...contextLines].join("\n");

  return llm.invokeJson(
    [
      { role: "system", content: systemPrompt(section) },
      {
        role: "user",
        content: [
          `Section: ${section}`,
          `Target role: ${targetRole || "Not specified"}`,
          "",
          "Current text:",
          text || "(empty)",
          "",
          "Context from the rest of the resume:",
          contextLines.join("\n") || "None provided",
        ].join("\n"),
      },
    ],
    {
      label: `resume assist (${section})`,
      deadlineMs: 45_000,
      schema: REWRITE_SCHEMA,
      parse: (parsed) => {
        const options = sectionOptions(parsed, { source });
        return { improved: options[0], options, tips: tipsFrom(parsed) };
      },
    }
  );
};

const BULLET_GUIDES = {
  improve:
    "Rewrite this resume bullet so it starts with a strong action verb, says specifically what was built " +
    "or done and with which tools, and reads clearly. Keep each version under 200 characters.",
  shorten: "Rewrite this resume bullet to be clearly shorter and tighter, keeping its key facts, tools and numbers.",
  impact:
    "Rewrite this resume bullet to show the result or impact of the work, not just the task. Where a number " +
    "would make the impact concrete but the bullet doesn't give one, write [X] as a placeholder for the " +
    "candidate to fill in.",
};

const BULLET_CONTEXT_LABELS = {
  role: "Role",
  company: "Organisation",
  projectName: "Project",
  techStack: "Tech stack",
  skills: "Skills",
};

const bulletPrompt = (mode) => `
You are an expert resume writer for early-career candidates.

${BULLET_GUIDES[mode]}

RULES:

1. Stay truthful. Use only facts from the bullet and its context. Never invent
   employers, technologies, awards, responsibilities or results.
2. Keep the bullet's numbers. Never add a new number${mode === "impact" ? "; write [X] instead" : ""}.
3. Write 2-3 genuinely different versions in "options", best first. Each is a
   single line with no bullet symbol and no "I" or "my".
4. Tailor the wording to the target role when one is given.
5. Also return 1-2 short tips for making this bullet stronger.
6. Return ONLY valid JSON: {"options": ["", ""], "tips": []}
`;

/** 2-3 rewrites of one bullet: improved, shorter, or showing its impact. Nothing is stored. */
export const bulletAssistAgent = ({ mode, text, targetRole, context }) =>
  llm.invokeJson(
    [
      { role: "system", content: bulletPrompt(mode) },
      {
        role: "user",
        content: [
          `Target role: ${targetRole || "Not specified"}`,
          "",
          "Bullet:",
          text,
          "",
          "Context:",
          contextLinesOf(context, BULLET_CONTEXT_LABELS).join("\n") || "None provided",
        ].join("\n"),
      },
    ],
    {
      label: `resume bullet (${mode})`,
      deadlineMs: 30_000,
      schema: REWRITE_SCHEMA,
      parse: (parsed) => ({ options: bulletOptions(parsed, { original: text, mode }), tips: tipsFrom(parsed).slice(0, 2) }),
    }
  );
