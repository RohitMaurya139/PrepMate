// Must be the first import: ES modules evaluate in source order, and
// shared/redis reads REDIS_URL at import time.
import "dotenv/config";

import express from "express";

import builderRouter from "./routes/builder.route.js";
import resumeRouter from "./routes/resume.route.js";
import llm from "./config/llm.js";
import { connectDB, dbHealthy, disconnectDB, warnIfResumeLibraryNotMigrated } from "./config/db.js";
import { closeBrowser } from "./lib/pdf/browser.js";
import { envInt, requireEnv, requireEnvInProduction } from "../../shared/env.js";
import { errorHandler, healthHandler, notFoundHandler, startServer } from "../../shared/http/http.js";
import redis, { redisHealthy } from "../../shared/redis/redis.js";

const SERVICE = "resume";

requireEnv(["MONGODB_URL"], SERVICE);

// Analyses are paid for through the auth service's internal coin API.
requireEnvInProduction(["AUTH_SERVICE_URL", "INTERNAL_API_SECRET"], SERVICE);

// Any one configured provider is enough to boot; logs the fallback chain.
llm.assertConfigured();

const app = express();
const PORT = envInt("PORT", 8002);

app.disable("x-powered-by");

// The upload route is multipart and handled by multer; this only covers the
// small JSON bodies on the other routes. Saving, scoring and tailoring send a
// whole builder draft, so they get more room; lib/draft-spec caps drafts at 200 KB.
// A PDF request carries the rendered sheet and its stylesheet (lib/pdf/document caps those).
app.use("/pdf", express.json({ limit: "512kb" }));
app.use(["/builder-score", "/tailor", "/drafts"], express.json({ limit: "300kb" }));
app.use(express.json({ limit: "100kb" }));

app.get("/health", healthHandler(SERVICE, { mongodb: dbHealthy, redis: redisHealthy }));

app.use("/", resumeRouter);
app.use("/", builderRouter);

app.use(notFoundHandler);
app.use(errorHandler(SERVICE));

await connectDB();
await warnIfResumeLibraryNotMigrated();

startServer({
  app,
  service: SERVICE,
  port: PORT,
  onShutdown: async () => {
    await Promise.allSettled([disconnectDB(), redis.quit(), closeBrowser()]);
  },
});
