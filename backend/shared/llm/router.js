/**
 * Ordered LLM failover with a per-model circuit breaker.
 *
 * Each call walks the model chain (Groq first, then Gemini by default) and
 * returns the first usable answer. A failing model is kept out of rotation for
 * a while, so a rate-limited or retired model does not add latency to every
 * request. Only when the whole chain has failed does the router wait -- and
 * only for failures that waiting can fix, within the call's deadline.
 */

import { LlmError, classifyLlmError, finalAppError } from "./errors.js";
import { extractJson } from "./json.js";
import { toChatMessages } from "./messages.js";

/** How long a failed model stays out of rotation. */
const COOLDOWN_MS = {
  rate_limit: (failure) => (failure.retryAfter ?? 30) * 1000,
  unavailable: () => 20_000,
  timeout: () => 20_000,
  auth: () => 10 * 60_000,
  model: () => 10 * 60_000,
};

/** How long to wait before another round, for the failures waiting can fix. */
const RETRY_WAIT_MS = {
  rate_limit: (failure) => (failure.retryAfter ?? 5) * 1000 + 500,
  unavailable: () => 2_000,
  timeout: () => 2_000,
};

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const keyOf = (model) => `${model.provider}:${model.model}`;

const snippet = (text) => String(text ?? "").replace(/\s+/g, " ").slice(0, 200);

export const createLlmRouter = ({
  service,
  models,
  deadlineMs = 90_000,
  maxRounds = 3,
  sleep = defaultSleep,
  now = Date.now,
  log = console,
}) => {
  if (!Array.isArray(models) || models.length === 0) {
    throw new Error(`[${service}] the LLM router needs at least one model`);
  }

  const openUntil = new Map();

  /** Models whose circuit is closed; every model when all circuits are open. */
  const candidates = () => {
    const time = now();
    const closed = models.filter((model) => (openUntil.get(keyOf(model)) ?? 0) <= time);
    return closed.length ? closed : models;
  };

  const retryWait = (failures) => {
    const waits = failures.map((failure) => RETRY_WAIT_MS[failure.kind]?.(failure)).filter(Number.isFinite);
    return waits.length ? Math.min(...waits) : null;
  };

  const run = async (input, { json, schema, reasoningEffort, label, deadlineMs: callDeadlineMs, transform }) => {
    const messages = toChatMessages(input);
    const deadline = now() + (callDeadlineMs ?? deadlineMs);
    const failures = [];

    for (let round = 1; round <= maxRounds; round += 1) {
      const roundFailures = [];

      for (const model of candidates()) {
        const remaining = deadline - now();
        if (remaining <= 0) break;

        const started = now();

        try {
          const reply = await model.invoke(messages, { json, schema, reasoningEffort, timeoutMs: remaining });

          let value;
          try {
            value = transform(reply.content);
          } catch (error) {
            throw new LlmError(`unusable output (${error.message}); reply began: ${snippet(reply.content)}`, {
              kind: "bad_output",
            });
          }

          openUntil.delete(keyOf(model));

          const usage = reply.usage
            ? ` tokens in=${reply.usage.inputTokens ?? "?"} out=${reply.usage.outputTokens ?? "?"}`
            : "";
          log.log?.(`[${service}] llm ${label} served by ${keyOf(model)} in ${now() - started}ms${usage}`);

          return { value, content: reply.content, provider: model.provider, model: model.model };
        } catch (error) {
          const failure = { ...classifyLlmError(error), provider: model.provider, model: model.model };

          roundFailures.push(failure);
          failures.push(failure);

          const cooldown = COOLDOWN_MS[failure.kind]?.(failure) ?? 0;
          if (cooldown > 0) openUntil.set(keyOf(model), now() + cooldown);

          log.warn?.(
            `[${service}] llm ${keyOf(model)} failed on ${label} (${failure.kind}` +
              `${failure.retryAfter ? `, retry after ${failure.retryAfter}s` : ""}): ${failure.detail}`
          );
        }
      }

      const wait = retryWait(roundFailures);

      if (wait === null || round === maxRounds || now() + wait >= deadline) break;

      await sleep(wait);
    }

    log.warn?.(
      `[${service}] llm chain exhausted on ${label}: ` +
        (failures.map((failure) => `${failure.provider}:${failure.model}=${failure.kind}`).join(", ") || "no attempt fit the deadline")
    );

    throw finalAppError(failures);
  };

  /** Plain completion: `{ content, provider, model }`. */
  const invoke = async (input, { json = false, label = "completion", deadlineMs: callDeadlineMs } = {}) => {
    const { content, provider, model } = await run(input, {
      json,
      label,
      deadlineMs: callDeadlineMs,
      transform: (text) => text,
    });

    return { content, provider, model };
  };

  /**
   * JSON completion. `parse` receives the extracted JSON and returns the final
   * value; throwing from it marks the reply unusable, so the next model is tried.
   *
   * `schema` ({ name, schema }, a JSON Schema) is opt-in: adapters that support
   * structured output enforce it, and fall back to plain JSON mode when a model
   * rejects it. `parse` must still validate. With `meta: true` the result is
   * `{ value, provider, model }` so callers can record which model answered.
   * `reasoningEffort` ("low" | "medium" | "high") is also opt-in, and only
   * adapters for reasoning models that accept it pass it on.
   */
  const invokeJson = async (
    input,
    { parse = (value) => value, label = "json", deadlineMs: callDeadlineMs, schema, reasoningEffort, meta = false } = {}
  ) => {
    const { value, provider, model } = await run(input, {
      json: true,
      schema,
      reasoningEffort,
      label,
      deadlineMs: callDeadlineMs,
      transform: (text) => parse(extractJson(text)),
    });

    return meta ? { value, provider, model } : value;
  };

  const describe = () => models.map(keyOf).join(" -> ");

  return { invoke, invokeJson, describe };
};
