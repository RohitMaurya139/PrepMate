/**
 * What each AI action costs, in interview coins.
 *
 * Server-side and in one place: the AI services charge these amounts
 * themselves and the billing service publishes them for the UI, so the browser
 * can never choose a price. (It used to send its own amount to /use-coins.)
 */

export const PRICES = Object.freeze({
  "resume-analysis": 10,
  "roadmap-generate": 20,
  "jd-match": 10,
  "resume-assist": 5,
  // The resume builder: a one-bullet rewrite is a small call; tailoring reads a whole job description.
  "resume-bullet": 2,
  "resume-draft-score": 5,
  "resume-tailor": 10,
});

/** Interviews are priced by length: every question is another scoring call. */
export const INTERVIEW_PRICES = Object.freeze({ 3: 30, 6: 50, 10: 80 });

export const INTERVIEW_QUESTION_COUNTS = Object.keys(INTERVIEW_PRICES).map(Number);

export const DEFAULT_QUESTION_COUNT = 6;

const LABELS = {
  "interview-start": "AI interview",
  "resume-analysis": "Resume analysis",
  "roadmap-generate": "Roadmap generator",
  "jd-match": "JD match analysis",
  "resume-assist": "AI writing assistant",
  "resume-bullet": "AI bullet rewrite",
  "resume-draft-score": "Resume builder score",
  "resume-tailor": "Tailor resume to a job",
};

export const priceFor = (action, { questionCount = DEFAULT_QUESTION_COUNT } = {}) => {
  if (action === "interview-start") {
    const price = INTERVIEW_PRICES[questionCount];
    if (!price) throw new Error(`No interview price for ${questionCount} questions`);
    return price;
  }

  const price = PRICES[action];
  if (!price) throw new Error(`Unknown priced action "${action}"`);
  return price;
};

/** The public price list, as served by GET /api/billing/plans. */
export const pricingCatalogue = () => [
  { action: "interview-start", label: LABELS["interview-start"], coinsByQuestions: { ...INTERVIEW_PRICES } },
  ...Object.entries(PRICES).map(([action, coins]) => ({ action, label: LABELS[action], coins })),
];
