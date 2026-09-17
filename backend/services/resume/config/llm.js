import { ChatGroq } from "@langchain/groq";
import { createLlm } from "../../../shared/llm/index.js";

/**
 * Groq first, Gemini as the fallback (see backend/shared/llm).
 *
 * The chain lives in the environment -- LLM_PROVIDERS, GROQ_MODEL, GEMINI_MODEL
 * -- so a retired model is a config change, not a code change. Run
 * `node backend/scripts/check-llm.mjs` to see what each API key can use.
 */
const llm = createLlm({ service: "resume", ChatGroq, maxTokens: 4000 });

/**
 * The resume builder's calls (structured import, tailoring, scoring) return
 * long JSON, so they get a larger output budget that a service-wide
 * GROQ_MAX_TOKENS / GEMINI_MAX_TOKENS cannot shrink.
 */
export const builderLlm = createLlm({ service: "resume-builder", ChatGroq, maxTokens: 8000, maxTokensFromEnv: false });

export default llm;
