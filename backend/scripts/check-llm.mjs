/**
 * Check every configured LLM provider: which models each API key can use, and
 * whether the configured models actually answer.
 *
 *   cd backend && node scripts/check-llm.mjs                    # Groq and Gemini
 *   cd backend && node scripts/check-llm.mjs --provider=gemini   # one provider
 *
 * Providers retire hosted models on a rolling basis. When AI features start
 * failing, run this first: a retired model id returns a 404 that is easy to
 * mistake for a bad prompt or a parsing problem. Transient trouble (rate limits,
 * "high demand" 503s) is reported as a warning, because the router already falls
 * through to the next model when that happens.
 */

import { loadBackendEnv } from "./load-env.mjs";
import { createGeminiModel } from "../shared/llm/gemini.js";
import { classifyLlmError } from "../shared/llm/errors.js";

loadBackendEnv();

const only = process.argv.find((arg) => arg.startsWith("--provider="))?.split("=")[1]?.toLowerCase();

const list = (value, fallback) =>
  String(value || fallback)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

const TRANSIENT = new Set(["rate_limit", "unavailable", "timeout"]);
const TEST_PROMPT = 'Reply with only this JSON: {"ok":true}';

const printModels = (ids, configured) => {
  console.log(`Models available to this key (${ids.length}), configured ones marked *:`);
  for (const id of ids) console.log(`  ${configured.includes(id) ? "*" : " "} ${id}`);
};

/** Returns true (all good), false (needs attention) or null (not configured). */
const checkGroq = async () => {
  console.log("\n== Groq ==");

  const apiKey = process.env.GROQ_API_KEY;
  const configured = list(process.env.GROQ_MODEL, "openai/gpt-oss-120b");

  if (!apiKey) {
    console.log("GROQ_API_KEY is not set; skipping.");
    return null;
  }

  const listed = await fetch("https://api.groq.com/openai/v1/models", {
    headers: { Authorization: `Bearer ${apiKey}` },
  });

  if (!listed.ok) {
    console.error(`FAIL could not list models: HTTP ${listed.status} ${(await listed.text()).slice(0, 200)}`);
    return false;
  }

  const ids = ((await listed.json()).data ?? []).map((model) => model.id).sort();
  printModels(ids, configured);

  let healthy = true;

  for (const model of configured) {
    if (!ids.includes(model)) {
      console.error(`FAIL ${model}: not available to this key (set GROQ_MODEL to a chat model above)`);
      healthy = false;
      continue;
    }

    const started = Date.now();
    const completion = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, temperature: 0, messages: [{ role: "user", content: TEST_PROMPT }] }),
    });

    if (!completion.ok) {
      const status = completion.status;
      const detail = (await completion.text()).slice(0, 200);
      const transient = status === 429 || status >= 500;

      console[transient ? "log" : "error"](`${transient ? "WARN" : "FAIL"} ${model}: HTTP ${status} ${detail}`);
      if (!transient) healthy = false;
      continue;
    }

    const content = (await completion.json()).choices?.[0]?.message?.content ?? "";
    console.log(`OK   ${model} answered in ${Date.now() - started}ms: ${content.trim().slice(0, 60)}`);
  }

  return healthy;
};

const checkGemini = async () => {
  console.log("\n== Gemini ==");

  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const configured = list(process.env.GEMINI_MODEL, "gemini-3.6-flash,gemini-flash-latest");
  const baseUrl = (process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com").replace(/\/+$/, "");

  if (!apiKey) {
    console.log("GEMINI_API_KEY / GOOGLE_API_KEY is not set; skipping.");
    return null;
  }

  const listed = await fetch(`${baseUrl}/v1beta/models?pageSize=1000`, {
    headers: { "x-goog-api-key": apiKey },
  });

  if (!listed.ok) {
    const body = await listed.json().catch(() => ({}));
    console.error(`FAIL could not list models: HTTP ${listed.status} ${body?.error?.message ?? ""}`);
    return false;
  }

  const ids = ((await listed.json()).models ?? [])
    .filter((model) => (model.supportedGenerationMethods ?? []).includes("generateContent"))
    .map((model) => model.name.replace(/^models\//, ""))
    .filter((id) => id.startsWith("gemini"))
    .sort();

  printModels(ids, configured);

  let healthy = true;

  for (const model of configured) {
    if (!ids.includes(model)) {
      console.error(`FAIL ${model}: not available to this key (set GEMINI_MODEL to models above)`);
      healthy = false;
      continue;
    }

    // Goes through the same client the services use, including the automatic
    // retry when a model rejects the configured thinking level.
    const client = createGeminiModel({
      apiKey,
      model,
      baseUrl,
      maxOutputTokens: 256,
      timeoutMs: 30_000,
      thinkingLevel: process.env.GEMINI_THINKING_LEVEL || "minimal",
      log: { warn: (message) => console.log(`     note: ${message}`) },
    });

    const started = Date.now();

    try {
      const reply = await client.invoke(TEST_PROMPT, { json: true });
      console.log(`OK   ${model} answered in ${Date.now() - started}ms: ${reply.content.trim().slice(0, 60)}`);
    } catch (error) {
      const { kind } = classifyLlmError(error);

      if (TRANSIENT.has(kind)) {
        console.log(`WARN ${model} (${kind}, usually temporary): ${error.message}`);
      } else {
        console.error(`FAIL ${model} (${kind}): ${error.message}`);
        healthy = false;
      }
    }
  }

  return healthy;
};

const CHECKS = { groq: checkGroq, gemini: checkGemini };

if (only && !CHECKS[only]) {
  console.error(`Unknown provider "${only}". Use --provider=groq or --provider=gemini.`);
  process.exit(1);
}

const outcomes = {};

for (const name of only ? [only] : Object.keys(CHECKS)) {
  outcomes[name] = await CHECKS[name]();
}

const configuredProviders = Object.entries(outcomes).filter(([, outcome]) => outcome !== null);
const failed = configuredProviders.filter(([, outcome]) => outcome === false).map(([name]) => name);

console.log(`\nFallback order (LLM_PROVIDERS): ${process.env.LLM_PROVIDERS || "groq,gemini"}`);

if (!configuredProviders.length) {
  console.error("FAIL: no LLM provider is configured. Set GROQ_API_KEY and/or GEMINI_API_KEY.\n");
  process.exit(1);
}

if (failed.length) {
  console.error(`FAIL: ${failed.join(", ")} need attention.\n`);
  process.exit(1);
}

console.log("OK: every configured provider has a working model.\n");
