/**
 * One-command local development, no Docker required.
 *
 *   cd backend && npm run dev
 *
 * Starts an in-memory Redis (unless one is already listening), then every
 * service and the gateway, streaming their logs with a colour-coded prefix.
 * Ctrl+C stops everything.
 */

import { loadBackendEnv } from "./load-env.mjs";
import { startStack } from "./stack.mjs";

loadBackendEnv();

const stack = await startStack();

console.log("\n───────────────────────────────────────────────");
console.log("  FresherAI backend is running");
console.log(`  Gateway:  ${stack.gatewayUrl}`);
console.log(`  Health:   ${stack.gatewayUrl}/health`);

for (const [name, port] of Object.entries(stack.ports)) {
  console.log(`  ${name.padEnd(10)} ${port}`);
}

console.log("───────────────────────────────────────────────\n");

const shutdown = async () => {
  console.log("\nStopping services...");
  await stack.stop();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
