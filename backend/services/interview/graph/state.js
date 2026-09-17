import { Annotation } from "@langchain/langgraph";

const InterviewState = Annotation.Root({
  action: Annotation(),

  type: Annotation(),

  role: Annotation(),

  useResume: Annotation(),

  resume: Annotation(),

  /**
   * Start only: interview length, the difficulty mode ("mixed" or a fixed
   * level) and an optional target company. Kept apart from `difficulty`, which
   * is the difficulty of the single question being scored.
   */
  questionCount: Annotation(),

  difficultyMode: Annotation(),

  company: Annotation(),

  questions: Annotation(),

  question: Annotation(),

  answer: Annotation(),

  difficulty: Annotation(),

  /**
   * Index of the question being answered. The summary node needs it to fold the
   * just-produced feedback into the transcript before writing the report --
   * without it the final answer was summarised as if it had no feedback.
   */
  currentIndex: Annotation(),

  feedback: Annotation(),

  report: Annotation(),

  completed: Annotation(),
});

export default InterviewState;
