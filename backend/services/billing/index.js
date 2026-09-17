// Must be the first import: ES modules evaluate in source order, and
// shared/redis reads REDIS_URL at import time.
import "dotenv/config";

import express from "express";

import billingRouter from "./routes/billing.route.js";
import { connectDB, dbHealthy, disconnectDB } from "./configs/db.js";
import { envInt, requireEnv, requireEnvInProduction } from "../../shared/env.js";
import { errorHandler, healthHandler, notFoundHandler, startServer } from "../../shared/http/http.js";

const SERVICE = "billing";

requireEnv(["MONGODB_URL", "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"], SERVICE);
requireEnvInProduction(["AUTH_SERVICE_URL", "INTERNAL_API_SECRET"], SERVICE);

const app = express();
const PORT = envInt("PORT", 8005);

app.disable("x-powered-by");
app.use(express.json({ limit: "100kb" }));

app.get("/health", healthHandler(SERVICE, { mongodb: dbHealthy }));

app.use("/", billingRouter);

app.use(notFoundHandler);
app.use(errorHandler(SERVICE));

await connectDB();

startServer({
  app,
  service: SERVICE,
  port: PORT,
  onShutdown: () => disconnectDB(),
});
