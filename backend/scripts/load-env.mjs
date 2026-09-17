/**
 * Loads the services' .env files into the *tooling* process.
 *
 * Each service loads its own .env at boot, so this is only needed by the
 * runner and the test suite, which have to know things like MONGODB_URL and
 * REDIS_URL in order to seed and verify data.
 *
 * Earlier files win over later ones, and anything exported in the real shell
 * takes precedence over every file -- but a blank value never wins (see
 * mergeEnv).
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_ROOT = path.resolve(HERE, "..");

const ENV_FILES = [
  "gateway/.env",
  "services/auth/.env",
  "services/billing/.env",
  "services/interview/.env",
  "services/resume/.env",
  "services/roadmap/.env",
];

const isBlank = (value) => value === undefined || String(value).trim() === "";

/**
 * Copy one parsed .env file into `target` without overwriting a real value.
 *
 * dotenv's own loader treats an empty `KEY=` as set, so a blank placeholder in
 * an early file (the `INTERNAL_API_SECRET=` every .env.example ships) silently
 * hid the real value in a later one.
 */
export const mergeEnv = (target, parsed) => {
  for (const [key, value] of Object.entries(parsed)) {
    if (isBlank(target[key]) && !isBlank(value)) target[key] = value;
  }

  return target;
};

export const loadBackendEnv = () => {
  for (const file of ENV_FILES) {
    const fullPath = path.join(BACKEND_ROOT, file);

    if (fs.existsSync(fullPath)) {
      mergeEnv(process.env, dotenv.parse(fs.readFileSync(fullPath)));
    }
  }
};
