import { END, START, StateGraph } from "@langchain/langgraph";
import InterviewState from "./state.js";
import { feedbackNode, interviewNode, summaryNode } from "./nodes.js";

/** Entry router: which agent handles this invocation. */
function router(state) {
  switch (state.action) {
    case "start":
      return "interviewAgent";

    case "feedback":
      return "feedbackAgent";

    default:
      return END;
  }
}

/** After scoring an answer, write the final report only on the last question. */
function feedbackRouter(state) {
  return state.completed ? "summaryAgent" : END;
}

const graph = new StateGraph(InterviewState)
  .addNode("interviewAgent", interviewNode)
  .addNode("feedbackAgent", feedbackNode)
  .addNode("summaryAgent", summaryNode)
  .addConditionalEdges(START, router, {
    interviewAgent: "interviewAgent",
    feedbackAgent: "feedbackAgent",
    // router can return END for an unrecognised action; without this entry
    // LangGraph throws on the missing branch instead of ending cleanly.
    [END]: END,
  })
  .addEdge("interviewAgent", END)
  .addConditionalEdges("feedbackAgent", feedbackRouter, {
    summaryAgent: "summaryAgent",
    [END]: END,
  })
  .addEdge("summaryAgent", END)
  .compile();

export default graph;
