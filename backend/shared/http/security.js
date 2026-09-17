/**
 * Security middleware, written without extra dependencies so it can live in
 * `backend/shared` (which only resolves ioredis).
 */

import redis from "../redis/redis.js";
import { isProduction } from "../env.js";
import { rateLimitIdentity } from "./client-identity.js";

/**
 * The handful of hardening headers that actually matter for a JSON API.
 * (A browser never renders these responses, so a full CSP belongs on the
 * frontend host, not here.)
 */
export const securityHeaders = (_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");
  res.removeHeader("X-Powered-By");

  if (isProduction()) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }

  next();
};

/**
 * Fixed-window rate limiter backed by Redis.
 *
 * Redis-backed rather than in-memory on purpose: behind an AWS load balancer
 * an in-memory counter only limits a single task, so the real limit silently
 * becomes `limit x instance count`.
 *
 * Fails open -- if Redis is unavailable we would rather serve traffic than
 * reject every request.
 *
 * `skip(req)` lets several limiters share one route, each counting only its
 * own requests (see gateway/utils/resumeLanes.js).
 */
export const rateLimit = ({ windowSeconds = 60, max = 120, keyPrefix = "rl", skip } = {}) =>
  async (req, res, next) => {
    if (skip?.(req)) return next();

    try {
      const identity = rateLimitIdentity(req);
      const window = Math.floor(Date.now() / 1000 / windowSeconds);
      const key = `${keyPrefix}:${identity}:${window}`;

      const [[, hits]] = await redis
        .multi()
        .incr(key)
        .expire(key, windowSeconds)
        .exec();

      const remaining = Math.max(0, max - hits);

      res.setHeader("RateLimit-Limit", max);
      res.setHeader("RateLimit-Remaining", remaining);

      if (hits > max) {
        res.setHeader("Retry-After", windowSeconds);
        return res.status(429).json({
          success: false,
          message: "Too many requests. Please slow down and try again shortly.",
        });
      }

      return next();
    } catch (error) {
      console.error(`[rate-limit] bypassed: ${error.message}`);
      return next();
    }
  };

/**
 * Strip client-supplied copies of headers the gateway injects itself.
 *
 * Without this a caller could send `x-user-id: <someone else>` and, on any path
 * where the header is not overwritten, impersonate that user downstream.
 */
export const stripSpoofedHeaders = (headers) => (req, _res, next) => {
  for (const header of headers) delete req.headers[header];
  next();
};

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Refuse cookie-authenticated writes that a browser sent from another site.
 *
 * In production the session cookie is SameSite=None (frontend and API may live
 * on different sites), so a browser attaches it to cross-site form posts too --
 * a multipart form could, for example, replace someone's resume. Browsers send
 * Origin on those requests, so a write from an origin outside FRONTEND_URL is
 * refused. Requests with no Origin at all (curl, server-to-server calls, the
 * test suite) are not browser CSRF and pass through.
 */
export const rejectCrossSiteMutations = (allowedOrigins) => {
  const allowed = new Set(allowedOrigins);

  return (req, res, next) => {
    const origin = req.headers.origin;

    if (SAFE_METHODS.has(req.method) || !origin || allowed.has(origin)) return next();

    console.warn(`[security] refused cross-site ${req.method} ${req.originalUrl} from ${origin}`);

    return res.status(403).json({
      success: false,
      message: "Cross-site request refused.",
      code: "CROSS_SITE_REQUEST",
    });
  };
};
