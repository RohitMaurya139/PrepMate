/**
 * Gemini over its REST API.
 *
 * Plain `fetch` rather than an SDK: `backend/shared` cannot resolve service
 * dependencies, and the generateContent endpoint is small and stable. The
 * returned object has the same `{ provider, model, invoke }` shape as the Groq
 * adapter, so the router treats both identically.
 */

import { LlmError, parseRetryDelay } from "./errors.js";
import { toChatMessages, withSchemaInstructions } from "./messages.js";

const DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com";

const parseRetryAfterHeader = (value) => {
  const seconds = Number.parseFloat(value);
  return Number.isFinite(seconds) ? Math.ceil(seconds) : undefined;
};

export const createGeminiModel = ({
  apiKey,
  model,
  temperature = 0.2,
  maxOutputTokens = 4000,
  thinkingLevel = "minimal",
  timeoutMs = 40_000,
  baseUrl = DEFAULT_BASE_URL,
  log = console,
}) => {
  if (!apiKey) throw new Error("createGeminiModel: apiKey is required");
  if (!model) throw new Error("createGeminiModel: model is required");

  const url = `${baseUrl.replace(/\/+$/, "")}/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  /**
   * Thinking settings to try, in order. Models disagree: gemini-3.6-flash takes
   * thinkingLevel "minimal", while gemini-3.8-flash rejects that with a 400 but
   * takes thinkingBudget 0. Sending no setting is the last resort, because a
   * model's default thinking can eat the output budget and truncate the JSON.
   * The option a model accepts is remembered, so retries happen once per process.
   */
  const thinkingOptions =
    thinkingLevel && String(thinkingLevel).toLowerCase() !== "off"
      ? [{ thinkingLevel }, { thinkingBudget: 0 }, null]
      : [null];

  let thinkingIndex = 0;

  /** Schema names this model refused; those calls use plain JSON mode instead. */
  const rejectedSchemas = new Set();

  const describeThinking = (option) => (option ? JSON.stringify(option) : "no thinking setting");

  /**
   * Whether a 400 on a schema call is Gemini refusing the schema. Some schemas
   * (the nested resume profile, in live runs) get a bare "Request contains an
   * invalid argument." that never mentions the schema, so any INVALID_ARGUMENT
   * counts. A rejected API key is excluded: retrying without the schema can't fix it.
   */
  const rejectsSchema = (payload) => {
    const error = payload?.error ?? {};
    const details = Array.isArray(error.details) ? error.details : [];

    if (details.some((detail) => detail?.reason === "API_KEY_INVALID")) return false;

    return /schema/i.test(error.message ?? "") || error.status === "INVALID_ARGUMENT";
  };

  const buildBody = (messages, json, schema = null) => {
    const system = messages
      .filter((message) => message.role === "system")
      .map((message) => message.content)
      .join("\n\n");

    const contents = messages
      .filter((message) => message.role !== "system")
      .map((message) => ({
        role: message.role === "assistant" ? "model" : "user",
        parts: [{ text: message.content }],
      }));

    const generationConfig = { temperature, maxOutputTokens };
    if (json) generationConfig.responseMimeType = "application/json";
    if (json && schema?.schema) generationConfig.responseJsonSchema = schema.schema;
    const thinking = thinkingOptions[thinkingIndex];
    if (thinking) generationConfig.thinkingConfig = thinking;

    // Gemini needs at least one content entry, so a system-only prompt is sent as user content.
    if (!contents.length) {
      return { contents: [{ role: "user", parts: [{ text: system }] }], generationConfig };
    }

    return {
      ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
      contents,
      generationConfig,
    };
  };

  const post = async (body, timeout) => {
    const signal = AbortSignal.timeout(timeout);

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify(body),
        signal,
      });

      const payload = await response.json().catch((error) => {
        if (signal.aborted) throw error;
        return {};
      });

      return { response, payload };
    } catch (error) {
      if (signal.aborted || error?.name === "TimeoutError" || error?.name === "AbortError") {
        throw new LlmError(`Gemini ${model} timed out after ${timeout}ms`, { kind: "timeout", cause: error });
      }

      throw new LlmError(`Gemini ${model} request failed: ${error.message}`, { kind: "unavailable", cause: error });
    }
  };

  const httpError = (response, payload) => {
    const error = payload?.error ?? {};
    const details = Array.isArray(error.details) ? error.details : [];
    const retryInfo = details.find((detail) => String(detail?.["@type"] ?? "").endsWith("google.rpc.RetryInfo"));
    const reason = details.find((detail) => typeof detail?.reason === "string")?.reason;

    return new LlmError(
      `Gemini ${model} HTTP ${response.status}${error.status ? ` ${error.status}` : ""}: ${error.message ?? "no message"}`,
      {
        status: response.status,
        retryAfter: parseRetryDelay(retryInfo?.retryDelay) ?? parseRetryAfterHeader(response.headers.get("retry-after")),
        reason,
      }
    );
  };

  const readReply = (payload) => {
    const candidate = payload?.candidates?.[0];

    const text = (candidate?.content?.parts ?? [])
      .filter((part) => !part?.thought && typeof part?.text === "string")
      .map((part) => part.text)
      .join("");

    if (!text.trim()) {
      const blockReason = payload?.promptFeedback?.blockReason;
      const why = blockReason
        ? `a blocked prompt (${blockReason})`
        : `no text (finishReason ${candidate?.finishReason ?? "none"})`;

      throw new LlmError(`Gemini ${model} returned ${why}`, { kind: "bad_output" });
    }

    const usage = payload?.usageMetadata;

    return {
      content: text,
      usage: usage
        ? {
            inputTokens: usage.promptTokenCount,
            outputTokens: usage.candidatesTokenCount,
            thinkingTokens: usage.thoughtsTokenCount ?? 0,
          }
        : undefined,
    };
  };

  const invoke = async (input, { json = false, schema, timeoutMs: callTimeoutMs } = {}) => {
    const messages = toChatMessages(input);
    const timeout = Math.max(1, Math.min(callTimeoutMs ?? timeoutMs, timeoutMs));
    const started = Date.now();
    const schemaName = schema?.name ?? "response";
    const activeSchema = () => (json && schema?.schema && !rejectedSchemas.has(schemaName) ? schema : null);

    // A schema sent as a setting shapes the reply; once refused, it goes into the prompt instead.
    const body = () => {
      const active = activeSchema();
      return buildBody(json && schema?.schema && !active ? withSchemaInstructions(messages, schema) : messages, json, active);
    };

    let droppedSchema = false;
    let { response, payload } = await post(body(), timeout);

    // Retry a 400 only for a setting this model is known to reject: its thinking
    // option or the JSON schema. Every retry drops one setting, so this ends.
    while (response.status === 400) {
      const message = payload?.error?.message ?? "";

      if (thinkingIndex < thinkingOptions.length - 1 && /thinking/i.test(message)) {
        const rejected = thinkingOptions[thinkingIndex];
        thinkingIndex += 1;

        log.warn?.(
          `[llm] ${model} rejected ${describeThinking(rejected)}; retrying with ${describeThinking(thinkingOptions[thinkingIndex])}`
        );
      } else if (activeSchema() && rejectsSchema(payload)) {
        rejectedSchemas.add(schemaName);
        droppedSchema = true;
        log.warn?.(`[llm] ${model} returned 400 for the ${schemaName} JSON schema; retrying in plain JSON mode`);
      } else {
        break;
      }

      // A retry only gets what is left of this call's time, not a fresh timeout.
      const remaining = timeout - (Date.now() - started);

      if (remaining <= 0) {
        throw new LlmError(`Gemini ${model} timed out after ${timeout}ms`, { kind: "timeout" });
      }

      ({ response, payload } = await post(body(), remaining));
    }

    if (!response.ok) {
      // The 400 was blamed on the schema, yet the call failed without it too, so
      // the schema was not the problem: later calls send it again.
      if (droppedSchema && response.status === 400) rejectedSchemas.delete(schemaName);
      throw httpError(response, payload);
    }

    return readReply(payload);
  };

  return { provider: "gemini", model, invoke };
};
