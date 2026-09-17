// Must be the first import: ES modules evaluate in source order, and
// shared/redis reads REDIS_URL at import time.
import "dotenv/config";

import express from "express";

import roadmapRouter from "./routes/roadmap.route.js";
import llm from "./configs/llm.js";
import { connectDB, dbHealthy, disconnectDB } from "./configs/db.js";
import { envInt, requireEnv, requireEnvInProduction } from "../../shared/env.js";
import { errorHandler, healthHandler, notFoundHandler, startServer } from "../../shared/http/http.js";
import redis, { redisHealthy } from "../../shared/redis/redis.js";

const SERVICE = "roadmap";

// YOUTUBE_API_KEY is intentionally optional: without it modules simply have no
// video link, which is a degraded roadmap rather than a broken service.
requireEnv(["MONGODB_URL"], SERVICE);

// Roadmaps are paid for through the auth service's internal coin API.
requireEnvInProduction(["AUTH_SERVICE_URL", "INTERNAL_API_SECRET"], SERVICE);

// Any one configured provider is enough to boot; logs the fallback chain.
llm.assertConfigured();

const app = express();
const PORT = envInt("PORT", 8004);

app.disable("x-powered-by");
app.use(express.json({ limit: "500kb" }));

app.get("/health", healthHandler(SERVICE, { mongodb: dbHealthy, redis: redisHealthy }));

app.use("/", roadmapRouter);

app.use(notFoundHandler);
app.use(errorHandler(SERVICE));

await connectDB();

startServer({
  app,
  service: SERVICE,
  port: PORT,
  onShutdown: async () => {
    await Promise.allSettled([disconnectDB(), redis.quit()]);
  },
});
