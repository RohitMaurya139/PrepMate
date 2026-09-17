/**
 * The candidate's own words are worth a little context, but this call runs
 * straight after the final answer's feedback, on a 45s deadline and against a
 * per-minute token budget. The reviewer's score and notes already carry the
 * judgement, so the answer is only an excerpt.
 */
const MAX_ANSWER_CHARS = 600;
const MAX_QUESTION_CHARS = 400;
const MAX_FEEDBACK_CHARS = 600;

const excerpt = (value, limit) => {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();

  return text.length > limit ? `${text.slice(0, limit)}…` : text;
};

/**
 * The transcript the report is written from.
 *
 * This used to be `JSON.stringify(questions)`: every question with its full
 * answer (capped at 12,000 characters each) and its whole feedback object,
 * including the model answer. A ten-question interview could put well over
 * 100,000 characters into one request -- on the last question, after the
 * candidate had answered everything, which is the worst place to hit a rate
 * limit. `idealAnswer` is dropped outright: it is this system's own model
 * answer and says nothing about how the candidate did.
 */
export const toTranscript = (questions) =>
  (questions ?? []).map((question, index) => ({
    number: index + 1,
    question: excerpt(question?.question, MAX_QUESTION_CHARS),
    difficulty: question?.difficulty ?? "",
    answer: excerpt(question?.userAnswer, MAX_ANSWER_CHARS),
    answered: Boolean(String(question?.userAnswer ?? "").trim()),
    score: Number(question?.feedback?.score) || 0,
    feedback: excerpt(question?.feedback?.feedback, MAX_FEEDBACK_CHARS),
    improvements: (Array.isArray(question?.feedback?.improvements) ? question.feedback.improvements : [])
      .filter((item) => typeof item === "string")
      .slice(0, 3),
  }));

const summaryPrompt = ({ role, type, questions }) => `

You are an expert technical interviewer and hiring manager.

Analyze the complete interview.

Interview Type

${type}

Target Role

${role}

Interview Questions and Feedback

Each entry carries the question, an excerpt of the candidate's answer, the
reviewer's score out of 100 and the reviewer's notes.

${JSON.stringify(toTranscript(questions))}

--------------------------------------------------

Generate a final interview report.

Rules

Use all feedback and answers.

Do not invent information.

Overall score should be between 0-100.

Strengths should contain 3-5 points.

Weaknesses should contain 3-5 points.

Recommendations should contain 5 actionable improvements.

Summary should be 80-120 words.

--------------------------------------------------

Return ONLY valid JSON.

Example

{
  "overallScore":82,

  "summary":"The candidate demonstrated strong backend development fundamentals with good understanding of REST APIs and authentication. Communication was clear but system design explanations lacked depth.",

  "strengths":[
      "Good communication",
      "Strong Node.js knowledge",
      "Clear API understanding"
  ],

  "weaknesses":[
      "Weak system design",
      "Limited optimization knowledge",
      "Need better examples"
  ],

  "recommendations":[
      "Practice system design",
      "Solve more coding problems",
      "Learn Docker",
      "Improve database optimization",
      "Use real-world examples while answering"
  ]
}

`;

export default summaryPrompt;