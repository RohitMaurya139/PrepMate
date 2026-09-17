import { builderLlm } from "../config/llm.js";
import { normaliseProfile } from "../lib/profile-normalise.js";
import { arrayOf, object, string, strings } from "./schema.js";

const SYSTEM_PROMPT = `
You convert the extracted text of a resume into structured JSON for a resume builder.

RULES:

1. Copy, never write. Every value must come from the resume text. Keep the
   original wording, spelling and capitalisation.
2. Leave a field as "" or [] when the resume doesn't have it. Never guess
   contact details, dates, links, scores or skills.
3. Dates: "YYYY-MM" when the resume gives a month and year, "YYYY" when it
   gives only a year, otherwise "". When a date can't be written that way, put
   the original text in dateText. current is true only when the resume says
   Present, Current, Till date or Ongoing.
4. bullets: one string per bullet point or sentence of the entry's
   description, copied word for word, without the bullet symbol.
5. skillGroups: use the resume's own skill headings as labels (for example
   "Languages"). When skills are listed without headings, use a single group
   labelled "Skills".
6. education: scoreType is "cgpa" for a CGPA or GPA out of 10 and "percentage"
   for a percentage; score is the number only.
7. Hackathon results, ranks, coding ratings and awards go in achievements;
   clubs, societies and leadership roles go in positions; certificates and
   online courses go in certifications; a list of subjects goes in coursework.
8. Return ONLY the JSON object.
`;

const dated = { start: string, end: string, current: { type: "boolean" }, dateText: string };

export const PROFILE_SCHEMA = {
  name: "resume_profile",
  schema: object({
    contact: object({
      name: string,
      email: string,
      phone: string,
      location: string,
      linkedin: string,
      github: string,
      links: arrayOf(object({ label: string, url: string })),
    }),
    summary: string,
    skillGroups: arrayOf(object({ label: string, skills: strings })),
    experience: arrayOf(object({ role: string, company: string, location: string, ...dated, bullets: strings })),
    projects: arrayOf(object({ name: string, techStack: string, repoUrl: string, liveUrl: string, ...dated, bullets: strings })),
    education: arrayOf(
      object({
        institution: string,
        degree: string,
        field: string,
        location: string,
        ...dated,
        scoreType: { type: "string", enum: ["cgpa", "percentage", ""] },
        score: string,
      })
    ),
    certifications: arrayOf(object({ name: string, issuer: string, date: string, link: string })),
    achievements: strings,
    positions: arrayOf(object({ role: string, organisation: string, ...dated, bullets: strings })),
    coursework: string,
  }),
};

/**
 * Extract a builder-ready profile from an uploaded resume's text.
 *
 * The reply is checked against the text itself (see lib/profile-normalise),
 * so nothing the resume doesn't say reaches the builder. A reply with nothing
 * usable counts as a failure, and the next model in the chain gets a turn.
 */
export const profileAgent = (extractedText) =>
  builderLlm.invokeJson(
    [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: `Resume text:\n\n${extractedText}` },
    ],
    {
      label: "builder import",
      schema: PROFILE_SCHEMA,
      reasoningEffort: "low",
      deadlineMs: 75_000,
      parse: (parsed) => {
        const profile = normaliseProfile(parsed, { sourceText: extractedText });
        const usable =
          profile.contact.name || profile.experience.length || profile.education.length || profile.projects.length;

        if (!usable) throw new Error("the reply had no details that could be found in the resume");

        return profile;
      },
    }
  );
