import llm from "../config/llm.js";

/**
 * Shared helper for "ask the LLM for JSON and use it".
 *
 * Provider failover, rate-limit waits and JSON extraction live in the shared
 * router (backend/shared/llm). `parse` receives the extracted JSON and returns
 * the value the caller wants; throwing from it marks the reply unusable, so the
 * next model in the chain gets a chance before the candidate sees an error.
 * When every model fails, the router raises an AppError whose message is safe
 * to show in production.
 */
export const invokeJsonAgent = (prompt, { agent, parse, deadlineMs }) =>
  llm.invokeJson(prompt, { label: agent, parse, deadlineMs });
