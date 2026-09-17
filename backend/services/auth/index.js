// Must be the first import: ES modules evaluate in source order, and
// shared/redis reads REDIS_URL at import time.
import "dotenv/config";

import express from "express";
import cookieParser from "cookie-parser";

import authRouter from "./routes/auth.route.js";
import { connectDb, dbHealthy, disconnectDb } from "./configs/db.js";
import { sweepExpiredHolds } from "./lib/coin-sweeper.js";
import { scheduleSweep, sweepIntervalMs } from "./lib/holds.js";
import { env, envInt, requireEnv, requireEnvInProduction } from "../../shared/env.js";
import { errorHandler, healthHandler, notFoundHandler, startServer } from "../../shared/http/http.js";
import redis, { redisHealthy } from "../../shared/redis/redis.js";

const SERVICE = "auth";

requireEnv(["MONGODB_URL"], SERVICE);
requireEnvInProduction(["INTERNAL_API_SECRET"], SERVICE);

const app = express();
const PORT = envInt("PORT", 8001);

app.disable("x-powered-by");

// Small cap: this service only ever receives tokens and coin amounts.
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

app.get("/health", healthHandler(SERVICE, { mongodb: dbHealthy, redis: redisHealthy }));

app.use("/", authRouter);

app.use(notFoundHandler);
app.use(errorHandler(SERVICE));

// Connect before listening so the service never reports healthy without a
// database -- an AWS target group would otherwise route traffic to it.
await connectDb();

// Refund charges whose paid work never finished: the AI service crashed, or a
// deploy stopped it mid-request. COIN_SWEEP_INTERVAL_MS=0 switches it off.
const sweeper = scheduleSweep({
  intervalMs: sweepIntervalMs(env("COIN_SWEEP_INTERVAL_MS")),
  sweep: () => sweepExpiredHolds(),
});

startServer({
  app,
  service: SERVICE,
  port: PORT,
  onShutdown: async () => {
    // Let a sweep in progress finish before its database connection closes.
    await sweeper.stop();
    await Promise.allSettled([disconnectDb(), redis.quit()]);
  },
});
