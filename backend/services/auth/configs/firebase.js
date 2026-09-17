import { readFileSync } from "node:fs";
import { initializeApp, cert, getApps } from "firebase-admin/app";
import { env } from "../../../shared/env.js";

/**
 * Firebase Admin credentials.
 *
 * Order of preference:
 *   1. FIREBASE_SERVICE_ACCOUNT        - raw JSON (or base64 of it)
 *   2. GOOGLE_APPLICATION_CREDENTIALS  - path to a key file
 *   3. ./serviceAccountKey.json        - local development fallback
 *
 * A private key must never be committed, so on AWS supply (1) from Secrets
 * Manager / SSM and keep the file out of the image entirely.
 */
const loadServiceAccount = () => {
  const inline = env("FIREBASE_SERVICE_ACCOUNT");

  if (inline) {
    const json = inline.trim().startsWith("{")
      ? inline
      : Buffer.from(inline, "base64").toString("utf8");

    return JSON.parse(json);
  }

  const path = env("GOOGLE_APPLICATION_CREDENTIALS", "./serviceAccountKey.json");

  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new Error(
      `[auth] Unable to load Firebase credentials. Set FIREBASE_SERVICE_ACCOUNT ` +
        `or provide a key file at ${path}. (${error.message})`
    );
  }
};

// getApps() guard keeps nodemon restarts from throwing "app already exists".
export const app = getApps().length
  ? getApps()[0]
  : initializeApp({ credential: cert(loadServiceAccount()) });
