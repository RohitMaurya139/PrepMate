// Must be the first import: ES modules evaluate in source order, and
// shared/redis reads REDIS_URL at import time.
import "dotenv/config";

import express from "express";
import cors from "cors";
import morgan from "morgan";
import cookieParser from "cookie-parser";

import { getCurrentUser } from "./controllers/user.controller.js";
import { isAuth } from "./middleware/isAuth.js";
import { proxyWithHeaders } from "./utils/proxyWithHeaders.js";
import { RESUME_LANES, resumeLane } from "./utils/resumeLanes.js";
import { requireEnv, env, envInt, isProduction } from "../shared/env.js";
import { errorHandler, healthHandler, notFoundHandler, startServer } from "../shared/http/http.js";
import {
  rateLimit,
  rejectCrossSiteMutations,
  securityHeaders,
  stripSpoofedHeaders,
} from "../shared/http/security.js";
import redis, { redisHealthy } from "../shared/redis/redis.js";

const SERVICE = "gateway";

requireEnv(
  [
    "FRONTEND_URL",
    "AUTH_SERVICE_URL",
    "RESUME_SERVICE_URL",
    "INTERVIEW_SERVICE_URL",
    "ROADMAP_SERVICE_URL",
    "BILLING_SERVICE_URL",
  ],
  SERVICE
);

const app = express();
const PORT = envInt("PORT", 8000);

// Behind an ALB/CloudFront, req.ip and secure-cookie handling depend on this.
app.set("trust proxy", envInt("TRUST_PROXY_HOPS", isProduction() ? 1 : 0));
app.disable("x-powered-by");

app.use(securityHeaders);

// Never let a client supply headers the gateway is responsible for minting.
app.use(stripSpoofedHeaders(["x-user-id", "x-user-email", "x-internal-key"]));

// Browsers send Origin without a trailing slash, so normalise the configured list.
const FRONTEND_ORIGINS = env("FRONTEND_URL")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin: FRONTEND_ORIGINS,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// CORS only stops a foreign site from reading responses; this stops it from
// making cookie-authenticated writes in the first place.
app.use(rejectCrossSiteMutations(FRONTEND_ORIGINS));

app.use(morgan(isProduction() ? "combined" : "dev"));
app.use(cookieParser());

// NOTE: no express.json() here on purpose. The gateway only proxies, and the
// proxies stream raw bodies through (see proxyWithHeaders). Parsing here would
// buffer every 20MB resume upload into the gateway's heap for no benefit.

app.get("/health", healthHandler(SERVICE, { redis: redisHealthy }));
app.get("/", (_req, res) => res.json({ service: SERVICE, status: "ok" }));

const AUTH_SERVICE_URL = env("AUTH_SERVICE_URL");

/**
 * Auth routes.
 *
 * The public edge exposes exactly two, both anonymous: `/login` and `/logout`.
 * Everything else under /api/auth -- above all the internal coin API -- is
 * refused here. It is an allowlist, compared case-insensitively with repeated
 * and trailing slashes collapsed, because Express routing downstream is
 * case-insensitive: a prefix check on the raw path let `/api/auth/INTERNAL/...`
 * through to the auth service.
 */
const PUBLIC_AUTH_PATHS = new Set(["/login", "/logout"]);

const normaliseAuthPath = (path) =>
  path.toLowerCase().replace(/\/{2,}/g, "/").replace(/(.)\/+$/, "$1");

app.use(
  "/api/auth",
  (req, res, next) =>
    PUBLIC_AUTH_PATHS.has(normaliseAuthPath(req.path))
      ? next()
      : res.status(404).json({ success: false, message: "Not found" }),
  // Anonymous routes, so the limit is per client IP.
  rateLimit({ windowSeconds: 60, max: 60, keyPrefix: "rl:auth" }),
  proxyWithHeaders(AUTH_SERVICE_URL, { name: "auth" })
);

// Resume analysis and roadmap/interview generation call an LLM, so they need a
// far longer timeout than a normal CRUD request.
const LLM_TIMEOUT_MS = envInt("LLM_PROXY_TIMEOUT_MS", 120_000);

// Saving resume drafts, downloading PDFs and browsing the resume library get
// their own allowances, so autosave or the free keyword check can't use up the
// AI limit, and a busy AI minute can't block them.
const resumeLaneLimit = (lane) =>
  rateLimit({ windowSeconds: 60, ...RESUME_LANES[lane], skip: (req) => resumeLane(req.path, req.method) !== lane });

app.use(
  "/api/resume",
  isAuth,
  resumeLaneLimit("drafts"),
  resumeLaneLimit("pdf"),
  resumeLaneLimit("library"),
  resumeLaneLimit("ai"),
  proxyWithHeaders(env("RESUME_SERVICE_URL"), { name: "resume", timeout: LLM_TIMEOUT_MS })
);

app.use(
  "/api/interview",
  isAuth,
  rateLimit({ windowSeconds: 60, max: 60, keyPrefix: "rl:interview" }),
  proxyWithHeaders(env("INTERVIEW_SERVICE_URL"), { name: "interview", timeout: LLM_TIMEOUT_MS })
);

app.use(
  "/api/roadmap",
  isAuth,
  rateLimit({ windowSeconds: 60, max: 20, keyPrefix: "rl:roadmap" }),
  proxyWithHeaders(env("ROADMAP_SERVICE_URL"), { name: "roadmap", timeout: LLM_TIMEOUT_MS })
);

app.use(
  "/api/billing",
  isAuth,
  rateLimit({ windowSeconds: 60, max: 20, keyPrefix: "rl:billing" }),
  proxyWithHeaders(env("BILLING_SERVICE_URL"), { name: "billing" })
);

app.get("/api/me", isAuth, getCurrentUser);

app.use(notFoundHandler);
app.use(errorHandler(SERVICE));

startServer({
  app,
  service: SERVICE,
  port: PORT,
  onShutdown: async () => {
    await redis.quit().catch(() => {});
  },
});
