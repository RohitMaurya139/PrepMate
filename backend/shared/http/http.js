/**
 * Shared HTTP plumbing: error types, async wrapper, 404/error handlers,
 * health checks and graceful shutdown.
 *
 * Express-free on purpose -- `backend/shared` cannot resolve express from its
 * own node_modules, so everything here is plain functions the services wire up.
 */

import { envInt, isProduction } from "../env.js";

/** An error with an intended HTTP status code. Anything else becomes a 500. */
export class AppError extends Error {
  constructor(message, statusCode = 500, code = undefined) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.expected = true;
    Error.captureStackTrace?.(this, AppError);
  }
}

export const badRequest = (message, code) => new AppError(message, 400, code);
export const unauthorized = (message = "Unauthorized", code) => new AppError(message, 401, code);
export const forbidden = (message = "Forbidden", code) => new AppError(message, 403, code);
export const notFound = (message = "Not found", code) => new AppError(message, 404, code);
export const conflict = (message, code) => new AppError(message, 409, code);
export const badGateway = (message, code) => new AppError(message, 502, code);

/**
 * Paid AI work whose result the database refused to store. The request was
 * validated before the model ran, so this is the model's malformed output --
 * not the caller's input, and not a 400.
 */
export const aiResultInvalid = ({ refunded = false } = {}) =>
  new AppError(
    `The AI returned an incomplete result.${refunded ? " Your coins were refunded." : ""} Please try again.`,
    502,
    "AI_RESULT_INVALID"
  );

/** Mongoose refusing a document: a schema validation failure, or a value that cannot be cast. */
export const isStoredShapeError = (error) => error?.name === "ValidationError" || error?.name === "CastError";

/**
 * Wrap an async route handler so a rejected promise reaches the error
 * middleware instead of hanging the request. Express 5 forwards rejections
 * automatically, but wrapping keeps the intent explicit and version-proof.
 */
export const asyncHandler = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

/** Pull the caller's id injected by the gateway, or fail closed. */
export const requireUserId = (req) => {
  const userId = req.headers["x-user-id"];

  if (!userId || typeof userId !== "string") {
    throw unauthorized("Missing authenticated user context");
  }

  return userId;
};

export const notFoundHandler = (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
};

const GENERIC_FAILURE = "Something went wrong. Please try again.";
const INVALID_DATA = "Some of the data sent is invalid.";

/**
 * Central error handler. Turns thrown/rejected errors into a consistent JSON
 * shape, logs the full detail server-side, and never leaks internals to the
 * client: third-party errors (Mongoose, the Mongo driver) get a curated
 * message, and only our own errors carry an error `code`.
 */
export const errorHandler = (service) => (error, req, res, _next) => {
  const { status, message } = describeError(error);

  // Log everything; 5xx with the stack, 4xx as a one-liner.
  if (status >= 500) {
    console.error(`[${service}] ${req.method} ${req.originalUrl} -> ${status}`, error);
  } else {
    console.warn(`[${service}] ${req.method} ${req.originalUrl} -> ${status}: ${error?.message}`);
  }

  // Tell the client how long to wait instead of making it guess.
  if (status === 429 && error?.retryAfter) {
    res.setHeader("Retry-After", error.retryAfter);
  }

  res.status(status).json({
    success: false,
    message,
    ...(error?.expected === true && error.code ? { code: error.code } : {}),
  });
};

const hiddenFailure = (error) =>
  isProduction() ? GENERIC_FAILURE : `${error?.name || "Error"}: ${error?.message || "unknown error"}`;

/** The status code and the client-safe message for anything thrown. */
const describeError = (error) => {
  // body-parser sets its own statusCode, so recognise its type first.
  if (error?.type === "entity.too.large") {
    return { status: 413, message: "The request is too large." };
  }

  if (Number.isInteger(error?.statusCode)) {
    const status = error.statusCode;
    const safeToExpose = status < 500 || error.expected === true;

    return { status, message: safeToExpose && error.message ? error.message : hiddenFailure(error) };
  }

  // Mongoose's own messages name the model, the path and the offending value
  // ("Cast to ObjectId failed for value ... for model Roadmap").
  if (error?.name === "CastError") {
    return { status: 400, message: error.kind === "ObjectId" ? "That id is not valid." : INVALID_DATA };
  }

  if (error?.name === "ValidationError") return { status: 400, message: INVALID_DATA };

  // The driver's message carries the index name and the duplicated value.
  if (error?.code === 11000) return { status: 409, message: "That record already exists." };

  // Multer writes its messages for people ("File too large").
  if (error?.name === "MulterError") return { status: 400, message: error.message || "The upload was refused." };

  return { status: 500, message: hiddenFailure(error) };
};

/**
 * Health endpoint handler. Returns 200 only when every dependency check passes,
 * so an AWS target group pulls an unhealthy task out of rotation.
 * `checks` is an object of { name: () => Promise<boolean> }.
 */
export const healthHandler = (service, checks = {}) => async (_req, res) => {
  const names = Object.keys(checks);

  const results = await Promise.all(
    names.map(async (name) => {
      try {
        return [name, (await checks[name]()) ? "up" : "down"];
      } catch {
        return [name, "down"];
      }
    })
  );

  const dependencies = Object.fromEntries(results);
  const healthy = results.every(([, state]) => state === "up");

  res.status(healthy ? 200 : 503).json({
    service,
    status: healthy ? "ok" : "degraded",
    uptime: Math.round(process.uptime()),
    dependencies,
  });
};

/**
 * How long an idle keep-alive connection stays open, and the headers timeout
 * that must sit above it.
 *
 * A proxy in front (an ALB, nginx) reuses idle connections, so this must be
 * longer than that proxy's own idle timeout, or it sends a request down a
 * socket the server is closing and answers 502. The default suits an ALB left
 * at 60s. AI routes run for up to two minutes, so a load balancer in front of
 * them has its idle timeout raised -- raise KEEP_ALIVE_TIMEOUT_MS above it.
 */
export const keepAliveTimeouts = () => {
  const keepAliveTimeout = Math.max(1_000, envInt("KEEP_ALIVE_TIMEOUT_MS", 65_000));

  return { keepAliveTimeout, headersTimeout: keepAliveTimeout + 5_000 };
};

/**
 * Start an Express app with graceful shutdown.
 *
 * ECS/Elastic Beanstalk send SIGTERM before replacing a task. Without this the
 * process dies mid-request and in-flight work is lost; with it we stop
 * accepting connections, drain, close dependencies, then exit.
 */
export const startServer = ({ app, service, port, onReady, onShutdown }) => {
  const server = app.listen(port, () => {
    console.log(`[${service}] listening on ${port}`);
    onReady?.();
  });

  Object.assign(server, keepAliveTimeouts());

  let shuttingDown = false;

  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;

    console.log(`[${service}] ${signal} received, shutting down gracefully`);

    // Hard limit: never hang a deployment waiting for a stuck connection. AI
    // requests can run for up to two minutes, so SHUTDOWN_TIMEOUT_MS can raise
    // it; the orchestrator's own stop timeout (ECS `stopTimeout`) must be at
    // least as long, or it kills the task first. Paid work cut short either way
    // is refunded by the auth service's sweep.
    const forceExit = setTimeout(() => {
      console.error(`[${service}] graceful shutdown timed out, forcing exit`);
      process.exit(1);
    }, envInt("SHUTDOWN_TIMEOUT_MS", 15_000));
    forceExit.unref();

    server.close(async (error) => {
      if (error) console.error(`[${service}] error closing server`, error);

      try {
        await onShutdown?.();
      } catch (shutdownError) {
        console.error(`[${service}] error during shutdown hooks`, shutdownError);
      }

      clearTimeout(forceExit);
      console.log(`[${service}] shutdown complete`);
      process.exit(error ? 1 : 0);
    });
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));

  process.on("unhandledRejection", (reason) => {
    console.error(`[${service}] unhandled promise rejection`, reason);
  });

  process.on("uncaughtException", (error) => {
    console.error(`[${service}] uncaught exception`, error);
    shutdown("uncaughtException");
  });

  return server;
};
