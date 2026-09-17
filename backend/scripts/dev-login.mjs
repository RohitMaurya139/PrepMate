/**
 * Create a signed-in session for local UI testing.
 *
 *   cd backend && node scripts/dev-login.mjs
 *   cd backend && node scripts/dev-login.mjs --cleanup
 *
 * Signing in normally needs a Google ID token minted by a browser popup, which
 * cannot be scripted. This writes the same two records a successful login
 * leaves behind -- a user document and a Redis session -- and prints the
 * session id plus a snippet to paste into the browser console.
 *
 * DEVELOPMENT ONLY. It talks straight to the database and deliberately has no
 * HTTP surface, so nothing here is reachable from a deployed environment.
 */

import crypto from "node:crypto";
import mongoose from "mongoose";
import Redis from "ioredis";

import { loadBackendEnv } from "./load-env.mjs";

loadBackendEnv();

const CLEANUP = process.argv.includes("--cleanup");
const COINS = Number(process.argv.find((a) => a.startsWith("--coins="))?.split("=")[1] ?? 500);

const TEST_EMAIL_PREFIX = "dev-login-";

const User = mongoose.model(
  "DevUser",
  new mongoose.Schema({}, { strict: false, collection: "users" })
);

await mongoose.connect(process.env.MONGODB_URL, { serverSelectionTimeoutMS: 10_000 });
const redis = new Redis(process.env.REDIS_URL ?? "redis://127.0.0.1:6379", {
  maxRetriesPerRequest: 2,
});

const finish = async (code = 0) => {
  await redis.quit().catch(() => {});
  await mongoose.disconnect().catch(() => {});
  process.exit(code);
};

if (CLEANUP) {
  const users = await User.find({ email: new RegExp(`^${TEST_EMAIL_PREFIX}`) }).lean();

  for (const user of users) {
    const sessionIds = await redis.smembers(`user-sessions:${user._id}`);

    if (sessionIds.length) {
      await redis.del(...sessionIds.map((id) => `session:${id}`));
    }

    await redis.del(
      `user-sessions:${user._id}`,
      `resume:${user._id}`,
      `interviews:${user._id}`,
      `interviews:v2:${user._id}`
    );

    for (const collection of ["interviews", "resumes", "resumeanalyses", "roadmaps", "billings", "jdmatches", "resumedrafts", "builderprofiles"]) {
      await mongoose.connection.collection(collection).deleteMany({ userId: user._id });
    }
  }

  const { deletedCount } = await User.deleteMany({
    email: new RegExp(`^${TEST_EMAIL_PREFIX}`),
  });

  console.log(`Removed ${deletedCount} dev-login user(s) and their data.`);
  await finish();
}

const suffix = crypto.randomUUID().slice(0, 8);

const user = await User.create({
  firebaseUid: `dev-login-${suffix}`,
  email: `${TEST_EMAIL_PREFIX}${suffix}@test.invalid`,
  name: "Dev Tester",
  interviewCoin: COINS,
  createdAt: new Date(),
  updatedAt: new Date(),
});

const sessionId = crypto.randomUUID();
const userId = String(user._id);

await redis.set(
  `session:${sessionId}`,
  JSON.stringify({
    userId,
    name: user.name,
    email: user.email,
    interviewCoin: user.interviewCoin,
  }),
  "EX",
  60 * 60 * 24
);

await redis.sadd(`user-sessions:${userId}`, sessionId);
await redis.expire(`user-sessions:${userId}`, 60 * 60 * 24);

console.log("");
console.log("Dev session created (valid 24h)");
console.log(`  user    ${user.name} <${user.email}>`);
console.log(`  userId  ${userId}`);
console.log(`  coins   ${COINS}`);
console.log(`  session ${sessionId}`);
console.log("");
console.log("Paste this in the browser console on the frontend origin, then reload:");
console.log(`  document.cookie = "session=${sessionId}; path=/"`);
console.log("");
console.log("Clean up afterwards with: node scripts/dev-login.mjs --cleanup");
console.log("");

await finish();
