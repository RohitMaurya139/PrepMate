/**
 * Dependency-free environment helpers.
 *
 * `backend/shared` is imported by every service but resolves its own modules
 * from `backend/node_modules`, which only carries ioredis. Nothing in here may
 * import a third-party package.
 */

const isBlank = (value) => value === undefined || value === null || String(value).trim() === "";

/**
 * Fail fast at boot when configuration is missing, instead of surfacing the
 * problem later as a confusing runtime error (an undefined REDIS_URL silently
 * becoming "localhost", an undefined MONGODB_URL throwing inside the driver).
 */
export const requireEnv = (names, service = "service") => {
  const missing = names.filter((name) => isBlank(process.env[name]));

  if (missing.length) {
    throw new Error(
      `[${service}] Missing required environment variable(s): ${missing.join(", ")}. ` +
        `Add them to the service .env file (local) or the task definition (AWS).`
    );
  }
};

/** Read an optional variable with a fallback. */
export const env = (name, fallback = undefined) =>
  isBlank(process.env[name]) ? fallback : process.env[name].trim();

/** Read an optional integer variable with a fallback. */
export const envInt = (name, fallback) => {
  const parsed = Number.parseInt(env(name, ""), 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

/** Read an optional boolean variable ("true"/"1"/"yes") with a fallback. */
export const envBool = (name, fallback = false) => {
  const value = env(name, "");
  if (value === "") return fallback;
  return ["true", "1", "yes", "on"].includes(value.toLowerCase());
};

export const nodeEnv = () => env("NODE_ENV", "development");

export const isProduction = () => nodeEnv() === "production";

export const isTest = () => nodeEnv() === "test";

/**
 * Require variables only when running in production.
 *
 * Lets local development and the test suite boot with sensible defaults while
 * still refusing to start a production task that is missing configuration.
 */
export const requireEnvInProduction = (names, service = "service") => {
  if (isProduction()) requireEnv(names, service);
};

/** Whether service-to-service coin calls can be made, or accepted, at all. */
export const hasInternalSecret = () => Boolean(env("INTERNAL_API_SECRET"));

/**
 * Shared secret for service-to-service calls (coin spend, refund and credit).
 *
 * There is deliberately no fallback. A hardcoded development default used to
 * stand in whenever the variable was blank, so on any deployment that forgot
 * NODE_ENV=production the internal coin API answered to a key published in
 * the source. The local runner generates a real secret; anything else must set
 * one, and until it does every internal call is refused.
 */
export const internalSecret = () => {
  const secret = env("INTERNAL_API_SECRET");

  if (!secret) {
    throw new Error("INTERNAL_API_SECRET is not set, so service-to-service coin calls are disabled.");
  }

  return secret;
};
