// Must be the first import: ES modules evaluate in source order, and
// shared/redis reads REDIS_URL at import time.
import "dotenv/config";

import express from "express";

import interviewRouter from "./routes/interview.route.js";
import llm from "./config/llm.js";
import { connectDB, dbHealthy, disconnectDB } from "./config/db.js";
import { envInt, requireEnv, requireEnvInProduction } from "../../shared/env.js";
import { errorHandler, healthHandler, notFoundHandler, startServer } from "../../shared/http/http.js";
import redis, { redisHealthy } from "../../shared/redis/redis.js";

const SERVICE = "interview";

requireEnv(["MONGODB_URL"], SERVICE);

// Interviews are paid for through the auth service's internal coin API.
requireEnvInProduction(["AUTH_SERVICE_URL", "INTERNAL_API_SECRET"], SERVICE);

// Any one configured provider is enough to boot; logs the fallback chain.
llm.assertConfigured();

const app = express();
const PORT = envInt("PORT", 8003);

app.disable("x-powered-by");

// Answers can include a pasted code solution, so allow a little more than the
// other services -- but still bounded.
app.use(express.json({ limit: "1mb" }));

app.get("/health", healthHandler(SERVICE, { mongodb: dbHealthy, redis: redisHealthy }));

app.use("/", interviewRouter);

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
