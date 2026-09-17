import { ChatGroq } from "@langchain/groq";
import { createLlm } from "../../../shared/llm/index.js";

/**
 * Groq first, Gemini as the fallback (see backend/shared/llm).
 *
 * The chain lives in the environment -- LLM_PROVIDERS, GROQ_MODEL, GEMINI_MODEL
 * -- so a retired model is a config change, not a code change. Run
 * `node backend/scripts/check-llm.mjs` to see what each API key can use.
 * Roadmaps are long, hence the larger output budget.
 */
const llm = createLlm({ service: "roadmap", ChatGroq, maxTokens: 6000 });

export default llm;
