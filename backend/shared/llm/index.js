/**
 * Build a service's LLM client from the environment.
 *
 *   import { ChatGroq } from "@langchain/groq";
 *   export default createLlm({ service: "interview", ChatGroq, maxTokens: 4000 });
 *
 * `ChatGroq` is injected because `backend/shared` cannot resolve service
 * dependencies. Gemini needs no SDK. A provider without an API key is skipped,
 * so a service runs with Groq only, Gemini only, or both (the default order).
 */

import { env, envInt } from "../env.js";
import { finalAppError } from "./errors.js";
import { createGeminiModel } from "./gemini.js";
import { contentToText, toLangChainTuples, withSchemaInstructions } from "./messages.js";
import { createLlmRouter } from "./router.js";

export { extractJson } from "./json.js";
export { LlmError, classifyLlmError } from "./errors.js";

const list = (value) =>
  String(value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

const envNumber = (name, fallback) => {
  const parsed = Number.parseFloat(env(name, ""));
  return Number.isFinite(parsed) ? parsed : fallback;
};

const boundedTimeout = (requested, ceiling) => Math.max(1, Math.min(requested ?? ceiling, ceiling));

const createGroqModels = ({ ChatGroq, maxTokens, timeoutMs, maxTokensFromEnv }) => {
  const apiKey = env("GROQ_API_KEY");
  if (!apiKey || !ChatGroq) return [];

  const temperature = envNumber("GROQ_TEMPERATURE", 0.2);
  const maxOutputTokens = maxTokensFromEnv ? envInt("GROQ_MAX_TOKENS", maxTokens) : maxTokens;

  return list(env("GROQ_MODEL", "openai/gpt-oss-120b")).map((model) => {
    // maxRetries: 0 because LangChain would otherwise retry 429s itself,
    // honouring Retry-After for up to a minute, before the router could fail over.
    const chat = new ChatGroq({
      apiKey,
      model,
      temperature,
      maxTokens: maxOutputTokens,
      maxRetries: 0,
      timeout: timeoutMs,
    });

    /** Schema names this model refused; those calls use JSON mode instead. */
    const rejectedSchemas = new Set();

    return {
      provider: "groq",
      model,
      invoke: async (messages, { timeoutMs: callTimeoutMs, json = false, schema, reasoningEffort } = {}) => {
        const budget = boundedTimeout(callTimeoutMs, timeoutMs);
        const started = Date.now();

        // Opt-in, and only for reasoning models that accept it (gpt-oss): lower
        // effort cuts hidden reasoning tokens, which count against Groq's per-minute limit.
        const effort = reasoningEffort && /gpt-oss/i.test(model) ? { reasoning_effort: reasoningEffort } : {};

        // A retry only gets what is left of this call's time, not a fresh timeout.
        const call = (chatMessages, responseFormat) =>
          chat.invoke(toLangChainTuples(chatMessages), {
            signal: AbortSignal.timeout(Math.max(1, budget - (Date.now() - started))),
            ...effort,
            ...(responseFormat ? { response_format: responseFormat } : {}),
          });

        // JSON mode enforces no shape, so a schema the model refused goes into the prompt instead.
        const jsonMode = () =>
          call(schema?.schema ? withSchemaInstructions(messages, schema) : messages, { type: "json_object" });

        const schemaName = schema?.name ?? "response";
        let response;

        if (json && schema?.schema && !rejectedSchemas.has(schemaName)) {
          try {
            response = await call(messages, {
              type: "json_schema",
              json_schema: { name: schemaName, strict: true, schema: schema.schema },
            });
          } catch (error) {
            // Structured outputs are model-specific on Groq. Only a 400 about the
            // schema itself falls back; anything else is a real failure for the router.
            if (error?.status !== 400 || !/response_format|json_schema|schema|structured/i.test(String(error?.message ?? ""))) {
              throw error;
            }

            rejectedSchemas.add(schemaName);
            console.warn(`[llm] groq ${model} rejected the ${schemaName} JSON schema; using JSON mode`);
            response = await jsonMode();
          }
        } else if (json && schema) {
          // Only schema callers opt in to JSON mode; other JSON callers keep today's behaviour.
          response = await jsonMode();
        } else {
          response = await call(messages);
        }

        const usage = response?.usage_metadata;

        return {
          content: contentToText(response?.content),
          usage: usage ? { inputTokens: usage.input_tokens, outputTokens: usage.output_tokens } : undefined,
        };
      },
    };
  });
};

const createGeminiModels = ({ maxTokens, timeoutMs, maxTokensFromEnv }) => {
  // GOOGLE_API_KEY is the name Google's own SDKs read, so accept either.
  const apiKey = env("GEMINI_API_KEY") ?? env("GOOGLE_API_KEY");
  if (!apiKey) return [];

  const baseUrl = env("GEMINI_BASE_URL");

  return list(env("GEMINI_MODEL", "gemini-3.6-flash,gemini-flash-latest")).map((model) =>
    createGeminiModel({
      apiKey,
      model,
      temperature: envNumber("GEMINI_TEMPERATURE", envNumber("GROQ_TEMPERATURE", 0.2)),
      maxOutputTokens: maxTokensFromEnv ? envInt("GEMINI_MAX_TOKENS", maxTokens) : maxTokens,
      thinkingLevel: env("GEMINI_THINKING_LEVEL", "minimal"),
      timeoutMs,
      ...(baseUrl ? { baseUrl } : {}),
    })
  );
};

const PROVIDERS = { groq: createGroqModels, gemini: createGeminiModels };

/**
 * `maxTokensFromEnv: false` pins the output budget to `maxTokens`, for calls
 * that return long JSON and must not be shrunk by a service-wide
 * GROQ_MAX_TOKENS / GEMINI_MAX_TOKENS.
 */
export const createLlm = ({ service, ChatGroq, maxTokens = 4000, maxTokensFromEnv = true }) => {
  const timeoutMs = envInt("LLM_TIMEOUT_MS", 40_000);
  const order = list(env("LLM_PROVIDERS", "groq,gemini")).map((provider) => provider.toLowerCase());

  const unknown = order.filter((provider) => !PROVIDERS[provider]);
  if (unknown.length) {
    console.warn(`[${service}] ignoring unknown LLM provider(s) in LLM_PROVIDERS: ${unknown.join(", ")}`);
  }

  const models = order.flatMap(
    (provider) => PROVIDERS[provider]?.({ ChatGroq, maxTokens, timeoutMs, maxTokensFromEnv }) ?? []
  );

  if (!models.length) {
    const notConfigured = () => {
      throw new Error(
        `[${service}] No LLM provider is configured. Set GROQ_API_KEY and/or GEMINI_API_KEY ` +
          `(GOOGLE_API_KEY also works), and check LLM_PROVIDERS.`
      );
    };

    return {
      describe: () => "(none)",
      assertConfigured: notConfigured,
      invoke: async () => Promise.reject(finalAppError([{ kind: "auth" }])),
      invokeJson: async () => Promise.reject(finalAppError([{ kind: "auth" }])),
    };
  }

  const router = createLlmRouter({
    service,
    models,
    deadlineMs: envInt("LLM_DEADLINE_MS", 90_000),
    maxRounds: envInt("LLM_MAX_ATTEMPTS", 3),
  });

  return {
    ...router,

    /** Call once at boot: logs the chain and warns when there is no cross-provider fallback. */
    assertConfigured: () => {
      console.log(`[${service}] LLM chain: ${router.describe()}`);

      if (new Set(models.map((model) => model.provider)).size < 2) {
        console.warn(`[${service}] only one LLM provider is configured, so there is no cross-provider fallback`);
      }
    },
  };
};
