import llm from "../config/llm.js";
import { clampText } from "../../../shared/prompt-input.js";

const SYSTEM_PROMPT = `
You are an expert technical recruiter and ATS specialist.

Compare the candidate's resume with the job description.

RULES:

1. Base every statement on the resume and the job description. Never invent
   experience, employers, metrics, degrees or skills the resume does not show.
2. matchScore (0-100) reflects how well the resume fits the role today.
3. matchedSkills: skills, tools or qualifications from the job description
   that the resume clearly demonstrates.
4. missingKeywords: important job description keywords, tools or
   qualifications that are absent from the resume.
5. strengths: 3-5 reasons the candidate fits this role.
6. gaps: 3-5 concrete shortfalls against the job description.
7. tailoredBullets: 3-6 resume bullet points rewritten from the candidate's
   real experience and projects to mirror the job description's language.
   Start each with an action verb. Only use numbers that appear in the resume.
8. recommendations: 3-5 specific actions to improve the match before applying.
9. verdict: one sentence summarising the fit.
10. Return ONLY valid JSON. No markdown. No extra text.

Response format:

{
  "matchScore": 0,
  "verdict": "",
  "matchedSkills": [],
  "missingKeywords": [],
  "strengths": [],
  "gaps": [],
  "tailoredBullets": [],
  "recommendations": []
}
`;

/** The stored text is capped at 20k; the job description needs room too. */
const MAX_RESUME_CHARS = 12_000;

const stringList = (value, { max, maxChars }) =>
  Array.isArray(value)
    ? value
        .filter((item) => typeof item === "string")
        .map((item) => clampText(item, maxChars))
        .filter(Boolean)
        .slice(0, max)
    : [];

/**
 * Score a stored resume against a pasted job description.
 *
 * The resume is read server-side (the controller passes the stored document),
 * so the analysis sees the full extracted PDF text rather than whatever the
 * browser chose to send.
 */
export const jdMatchAgent = ({ resume, jobDescription, jobTitle, company }) =>
  llm.invokeJson(
    [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: [
          `Job title: ${jobTitle || "Not specified"}`,
          `Company: ${company || "Not specified"}`,
          "",
          "Job description:",
          jobDescription,
          "",
          "Candidate resume (extracted text):",
          clampText(resume?.extractedText, MAX_RESUME_CHARS) || "Not available",
          "",
          "Skills parsed from the resume:",
          (resume?.skills ?? []).join(", ") || "Not available",
        ].join("\n"),
      },
    ],
    {
      label: "jd match",
      parse: (parsed) => {
        const score = Number(parsed?.matchScore);

        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || !Number.isFinite(score)) {
          throw new Error("expected an object with a numeric matchScore");
        }

        return {
          matchScore: Math.min(100, Math.max(0, Math.round(score))),
          verdict: clampText(parsed.verdict, 400),
          matchedSkills: stringList(parsed.matchedSkills, { max: 25, maxChars: 80 }),
          missingKeywords: stringList(parsed.missingKeywords, { max: 25, maxChars: 80 }),
          strengths: stringList(parsed.strengths, { max: 6, maxChars: 300 }),
          gaps: stringList(parsed.gaps, { max: 6, maxChars: 300 }),
          tailoredBullets: stringList(parsed.tailoredBullets, { max: 6, maxChars: 400 }),
          recommendations: stringList(parsed.recommendations, { max: 6, maxChars: 300 }),
        };
      },
    }
  );
