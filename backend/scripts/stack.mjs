/**
 * Starts the whole backend locally without Docker.
 *
 * Used by `npm run dev` (streams logs, stays up) and by the end-to-end suite
 * (starts, waits for readiness, tears down). Everything runs as ordinary Node
 * child processes, so no container runtime is required.
 */

import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const BACKEND_ROOT = path.resolve(HERE, "..");

/**
 * Variables that must NOT be inherited by the children.
 *
 * The runner loads every service .env so it can see MONGODB_URL and REDIS_URL,
 * but that also picks up one service's PORT. dotenv never overwrites an
 * existing variable, so an inherited PORT would win in the child and every
 * service would fight over the same port.
 */
const PER_SERVICE_VARS = ["PORT"];

/**
 * One secret shared by every service for the internal coin API.
 *
 * A blank value counts as unset. `??` used to keep an empty
 * `INTERNAL_API_SECRET=` from a .env file, and every service then fell back to
 * a hardcoded default key.
 */
const sharedInternalSecret = process.env.INTERNAL_API_SECRET?.trim() || `dev-${randomUUID()}`;

const childEnv = (overrides = {}) => {
  const env = { ...process.env, INTERNAL_API_SECRET: sharedInternalSecret };

  for (const key of PER_SERVICE_VARS) delete env[key];

  return { ...env, ...overrides };
};

/** Ask the OS for an unused port so a local run never collides with anything. */
export const findFreePort = () =>
  new Promise((resolve, reject) => {
    const probe = net.createServer();

    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

/** Order matters only for readable logs; the services are independent. */
export const SERVICES = [
  { name: "auth", cwd: "services/auth" },
  { name: "resume", cwd: "services/resume" },
  { name: "interview", cwd: "services/interview" },
  { name: "roadmap", cwd: "services/roadmap" },
  { name: "billing", cwd: "services/billing" },
  { name: "gateway", cwd: "gateway" },
];

const COLOURS = {
  auth: "\x1b[36m",
  resume: "\x1b[32m",
  interview: "\x1b[35m",
  roadmap: "\x1b[33m",
  billing: "\x1b[34m",
  gateway: "\x1b[91m",
  redis: "\x1b[90m",
};
const RESET = "\x1b[0m";

export const getInternalSecret = () => sharedInternalSecret;

export const isPortOpen = (port, host = "127.0.0.1") =>
  new Promise((resolve) => {
    const socket = net.createConnection({ port, host });

    const done = (result) => {
      socket.destroy();
      resolve(result);
    };

    socket.setTimeout(1000);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });

/**
 * Spawn one process and resolve once it reports the port it is listening on.
 * Rejects if it exits first, surfacing the startup error instead of hanging.
 */
const startProcess = ({ name, cwd, args, onLog, readyPattern, env = {} }) =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: path.join(BACKEND_ROOT, cwd),
      env: childEnv(env),
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });

    let settled = false;
    let output = "";

    const handle = (chunk, isError) => {
      const text = chunk.toString();
      output += text;

      for (const line of text.split(/\r?\n/)) {
        if (line.trim()) onLog?.(name, line, isError);
      }

      const match = output.match(readyPattern);

      if (match && !settled) {
        settled = true;
        resolve({ name, child, port: Number(match[1]) });
      }
    };

    child.stdout.on("data", (chunk) => handle(chunk, false));
    child.stderr.on("data", (chunk) => handle(chunk, true));

    child.on("exit", (code) => {
      if (!settled) {
        settled = true;
        reject(new Error(`[${name}] exited with code ${code} before starting.\n${output.slice(-2000)}`));
      }
    });

    child.on("error", (error) => {
      if (!settled) {
        settled = true;
        reject(new Error(`[${name}] failed to spawn: ${error.message}`));
      }
    });
  });

const defaultLogger = (name, line, isError) => {
  const colour = COLOURS[name] ?? "";
  const stream = isError ? process.stderr : process.stdout;
  stream.write(`${colour}[${name}]${RESET} ${line}\n`);
};

/**
 * Boot the stack.
 *
 * Starts the bundled in-memory Redis first, but only if nothing is already
 * listening on the Redis port -- a real local Redis or an ElastiCache endpoint
 * in REDIS_URL takes precedence.
 */
export const startStack = async ({ onLog = defaultLogger, quiet = false, gatewayPort } = {}) => {
  const log = quiet ? () => {} : onLog;
  const processes = [];

  // The frontend points at a fixed gateway URL, so keep that port stable unless
  // the caller (the test suite) asks for an ephemeral one.
  gatewayPort = gatewayPort ?? Number(process.env.GATEWAY_PORT ?? process.env.PORT ?? 8000);

  const stop = async () => {
    // Reverse order: gateway first so it stops accepting traffic before the
    // services it depends on go away.
    for (const entry of [...processes].reverse()) {
      if (!entry.child.killed) entry.child.kill("SIGTERM");
    }

    await new Promise((resolve) => setTimeout(resolve, 600));

    for (const entry of processes) {
      if (!entry.child.killed) entry.child.kill("SIGKILL");
    }
  };

  try {
    const redisPort = Number(new URL(process.env.REDIS_URL ?? "redis://127.0.0.1:6379").port || 6379);
    const redisAlreadyRunning = await isPortOpen(redisPort);

    if (redisAlreadyRunning) {
      log("redis", `using the Redis already listening on port ${redisPort}`, false);
    } else {
      const redis = await startProcess({
        name: "redis",
        cwd: ".",
        args: [path.join(BACKEND_ROOT, "scripts", "dev-redis.mjs"), String(redisPort)],
        onLog: log,
        readyPattern: /listening on redis:\/\/[^:]+:(\d+)/,
      });

      processes.push(redis);
    }

    /**
     * Assign the ports here rather than trusting each service's own .env.
     *
     * The gateway needs AUTH_SERVICE_URL and friends to match where the
     * services actually listen. Those live in a different .env file from the
     * PORT values they have to agree with, so the two can silently drift apart
     * and every proxied call becomes a 502. Allocating the ports in one place
     * and deriving the URLs from them makes a local run self-consistent by
     * construction. In production the task definition supplies both.
     */
    const servicePorts = {};

    for (const service of SERVICES) {
      if (service.name === "gateway") continue;
      servicePorts[service.name] = await findFreePort();
    }

    const gatewayEnv = {
      AUTH_SERVICE_URL: `http://127.0.0.1:${servicePorts.auth}`,
      RESUME_SERVICE_URL: `http://127.0.0.1:${servicePorts.resume}`,
      INTERVIEW_SERVICE_URL: `http://127.0.0.1:${servicePorts.interview}`,
      ROADMAP_SERVICE_URL: `http://127.0.0.1:${servicePorts.roadmap}`,
      BILLING_SERVICE_URL: `http://127.0.0.1:${servicePorts.billing}`,
    };

    for (const service of SERVICES) {
      const isGateway = service.name === "gateway";

      const started = await startProcess({
        ...service,
        args: ["index.js"],
        onLog: log,
        readyPattern: new RegExp(`\\[${service.name}\\] listening on (\\d+)`),
        env: isGateway
          ? { ...gatewayEnv, PORT: String(gatewayPort) }
          : {
              PORT: String(servicePorts[service.name]),
              // Billing calls auth directly, not through the gateway.
              AUTH_SERVICE_URL: gatewayEnv.AUTH_SERVICE_URL,
            },
      });

      processes.push(started);
    }

    const gateway = processes.find((entry) => entry.name === "gateway");

    return {
      processes,
      gatewayUrl: `http://127.0.0.1:${gateway.port}`,
      ports: Object.fromEntries(processes.map((entry) => [entry.name, entry.port])),
      stop,
    };
  } catch (error) {
    await stop();
    throw error;
  }
};
