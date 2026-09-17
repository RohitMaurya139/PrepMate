/**
 * A minimal Redis-compatible server for local development.
 *
 * WHY THIS EXISTS
 * ---------------
 * docker-compose.yml runs Redis, but Docker Desktop is not available on every
 * machine (and WSL may have no distro installed). Rather than stub out the
 * cache -- which would mean local runs never exercise the real ioredis client,
 * the real TCP round-trip or the real command semantics -- this speaks actual
 * RESP over a real socket. The application code is identical in both cases.
 *
 * This is a DEVELOPMENT AND TEST TOOL ONLY. It keeps everything in memory and
 * implements just the commands this project uses. In production point
 * REDIS_URL at ElastiCache (or any real Redis) instead.
 *
 *   node backend/scripts/dev-redis.mjs [port]
 */

import net from "node:net";

const PORT = Number(process.argv[2] ?? process.env.DEV_REDIS_PORT ?? 6379);
const HOST = process.env.DEV_REDIS_HOST ?? "127.0.0.1";

/** key -> { type: "string" | "set", value, expiresAt } */
const store = new Map();

const now = () => Date.now();

const isExpired = (entry) => entry.expiresAt !== undefined && entry.expiresAt <= now();

const read = (key) => {
  const entry = store.get(key);
  if (!entry) return undefined;

  if (isExpired(entry)) {
    store.delete(key);
    return undefined;
  }

  return entry;
};

// Periodic sweep so abandoned keys do not accumulate during a long test run.
const sweeper = setInterval(() => {
  for (const [key, entry] of store) {
    if (isExpired(entry)) store.delete(key);
  }
}, 30_000);
sweeper.unref();

/* ---------------------------------------------------------------- encoding */

const CRLF = "\r\n";

const simple = (value) => `+${value}${CRLF}`;
const error = (message) => `-ERR ${message}${CRLF}`;
const integer = (value) => `:${value}${CRLF}`;
const nil = () => `$-1${CRLF}`;

const bulk = (value) => {
  if (value === null || value === undefined) return nil();
  const buffer = Buffer.from(String(value));
  return `$${buffer.length}${CRLF}${buffer.toString()}${CRLF}`;
};

const array = (items) => {
  if (items === null) return `*-1${CRLF}`;
  return `*${items.length}${CRLF}${items.join("")}`;
};

/* ---------------------------------------------------------------- decoding */

const CRLF_BYTES = Buffer.from(CRLF);
const ASTERISK = 0x2a;

/**
 * Incremental RESP parser. Returns { command, rest } or null when the buffer
 * does not yet hold a complete command (TCP gives no message boundaries).
 *
 * Works on the Buffer directly rather than on a decoded string: RESP declares
 * bulk-string lengths in BYTES, so slicing by JS character index corrupts any
 * command containing multi-byte UTF-8. The model happily emits characters like
 * U+2011 in generated questions, which silently desynchronised the connection
 * and made every later command on that socket fail.
 */
const parseCommand = (buffer) => {
  if (buffer.length === 0) return null;

  // Inline command (handy when poking at the server with telnet/redis-cli).
  if (buffer[0] !== ASTERISK) {
    const lineEnd = buffer.indexOf(CRLF_BYTES);
    if (lineEnd === -1) return null;

    const parts = buffer.subarray(0, lineEnd).toString("utf8").trim().split(/\s+/).filter(Boolean);

    return { command: parts, rest: buffer.subarray(lineEnd + 2) };
  }

  let cursor = 0;

  const readLine = () => {
    const lineEnd = buffer.indexOf(CRLF_BYTES, cursor);
    if (lineEnd === -1) return null;

    const line = buffer.subarray(cursor, lineEnd).toString("utf8");
    cursor = lineEnd + 2;

    return line;
  };

  const header = readLine();
  if (header === null) return null;

  const argc = Number.parseInt(header.slice(1), 10);
  if (!Number.isFinite(argc)) return { command: [], rest: buffer.subarray(cursor) };

  const command = [];

  for (let i = 0; i < argc; i += 1) {
    const lengthLine = readLine();
    if (lengthLine === null) return null;

    const length = Number.parseInt(lengthLine.slice(1), 10);

    if (length === -1) {
      command.push(null);
      continue;
    }

    // The argument plus its trailing CRLF must both have arrived.
    if (buffer.length < cursor + length + 2) return null;

    command.push(buffer.subarray(cursor, cursor + length).toString("utf8"));
    cursor += length + 2;
  }

  return { command, rest: buffer.subarray(cursor) };
};

/* ---------------------------------------------------------------- commands */

const globToRegExp = (pattern) => {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");

  return new RegExp(`^${escaped}$`);
};

const execute = (command) => {
  const [rawName, ...args] = command;
  const name = String(rawName ?? "").toUpperCase();

  switch (name) {
    case "PING":
      return args.length ? bulk(args[0]) : simple("PONG");

    case "ECHO":
      return bulk(args[0]);

    case "SELECT":
    case "CLIENT":
    case "HELLO":
    case "AUTH":
      return simple("OK");

    case "COMMAND":
      return array([]);

    /**
     * ioredis' ready check parses this looking for `loading:0`; without it the
     * client never transitions to "ready" and every command queues forever.
     */
    case "INFO":
      return bulk(
        [
          "# Server",
          "redis_version:7.0.0",
          "redis_mode:standalone",
          "# Clients",
          "connected_clients:1",
          "# Persistence",
          "loading:0",
          "rdb_bgsave_in_progress:0",
          "# Replication",
          "role:master",
          "connected_slaves:0",
          "master_link_status:up",
          "# Keyspace",
          `db0:keys=${store.size},expires=0,avg_ttl=0`,
          "",
        ].join("\r\n")
      );

    case "SET": {
      const [key, value, ...options] = args;
      const existing = read(key);

      let expiresAt;
      let onlyIfAbsent = false;
      let onlyIfPresent = false;
      let keepTtl = false;

      for (let i = 0; i < options.length; i += 1) {
        const option = String(options[i]).toUpperCase();

        if (option === "EX") expiresAt = now() + Number(options[++i]) * 1000;
        else if (option === "PX") expiresAt = now() + Number(options[++i]);
        else if (option === "EXAT") expiresAt = Number(options[++i]) * 1000;
        else if (option === "NX") onlyIfAbsent = true;
        else if (option === "XX") onlyIfPresent = true;
        else if (option === "KEEPTTL") keepTtl = true;
      }

      if (onlyIfAbsent && existing) return nil();
      if (onlyIfPresent && !existing) return nil();

      if (keepTtl && existing) expiresAt = existing.expiresAt;

      store.set(key, { type: "string", value: String(value), expiresAt });

      return simple("OK");
    }

    case "SETEX": {
      const [key, seconds, value] = args;
      store.set(key, { type: "string", value: String(value), expiresAt: now() + Number(seconds) * 1000 });
      return simple("OK");
    }

    case "GET": {
      const entry = read(args[0]);
      if (!entry) return nil();
      if (entry.type !== "string") return error("WRONGTYPE Operation against a key holding the wrong kind of value");
      return bulk(entry.value);
    }

    case "GETDEL": {
      const entry = read(args[0]);
      if (!entry) return nil();
      store.delete(args[0]);
      return bulk(entry.value);
    }

    case "DEL":
    case "UNLINK": {
      let deleted = 0;
      for (const key of args) {
        if (read(key) !== undefined) {
          store.delete(key);
          deleted += 1;
        }
      }
      return integer(deleted);
    }

    case "EXISTS": {
      let found = 0;
      for (const key of args) if (read(key) !== undefined) found += 1;
      return integer(found);
    }

    case "EXPIRE": {
      const entry = read(args[0]);
      if (!entry) return integer(0);
      entry.expiresAt = now() + Number(args[1]) * 1000;
      return integer(1);
    }

    case "PERSIST": {
      const entry = read(args[0]);
      if (!entry) return integer(0);
      delete entry.expiresAt;
      return integer(1);
    }

    case "TTL": {
      const entry = read(args[0]);
      if (!entry) return integer(-2);
      if (entry.expiresAt === undefined) return integer(-1);
      return integer(Math.max(0, Math.ceil((entry.expiresAt - now()) / 1000)));
    }

    case "INCR":
    case "INCRBY": {
      const key = args[0];
      const by = name === "INCR" ? 1 : Number(args[1]);
      const entry = read(key);
      const current = entry ? Number(entry.value) : 0;

      if (entry && !Number.isFinite(current)) {
        return error("value is not an integer or out of range");
      }

      const next = current + by;
      store.set(key, { type: "string", value: String(next), expiresAt: entry?.expiresAt });

      return integer(next);
    }

    case "DECR": {
      const entry = read(args[0]);
      const next = (entry ? Number(entry.value) : 0) - 1;
      store.set(args[0], { type: "string", value: String(next), expiresAt: entry?.expiresAt });
      return integer(next);
    }

    case "SADD": {
      const [key, ...members] = args;
      const entry = read(key) ?? { type: "set", value: new Set(), expiresAt: undefined };

      let added = 0;
      for (const member of members) {
        if (!entry.value.has(member)) {
          entry.value.add(member);
          added += 1;
        }
      }

      store.set(key, entry);
      return integer(added);
    }

    case "SREM": {
      const [key, ...members] = args;
      const entry = read(key);
      if (!entry) return integer(0);

      let removed = 0;
      for (const member of members) if (entry.value.delete(member)) removed += 1;

      return integer(removed);
    }

    case "SMEMBERS": {
      const entry = read(args[0]);
      if (!entry) return array([]);
      return array([...entry.value].map((member) => bulk(member)));
    }

    case "SCARD": {
      const entry = read(args[0]);
      return integer(entry ? entry.value.size : 0);
    }

    case "SISMEMBER": {
      const entry = read(args[0]);
      return integer(entry && entry.value.has(args[1]) ? 1 : 0);
    }

    case "KEYS": {
      const matcher = globToRegExp(String(args[0] ?? "*"));
      const keys = [...store.keys()].filter((key) => read(key) !== undefined && matcher.test(key));
      return array(keys.map((key) => bulk(key)));
    }

    case "SCAN": {
      const matcher = globToRegExp(String(args.includes("MATCH") ? args[args.indexOf("MATCH") + 1] : "*"));
      const keys = [...store.keys()].filter((key) => read(key) !== undefined && matcher.test(key));
      return array([bulk("0"), array(keys.map((key) => bulk(key)))]);
    }

    case "FLUSHALL":
    case "FLUSHDB":
      store.clear();
      return simple("OK");

    case "DBSIZE":
      return integer(store.size);

    default:
      return error(`unknown command '${name}'`);
  }
};

/* ------------------------------------------------------------------ server */

const server = net.createServer((socket) => {
  socket.setNoDelay(true);

  let buffer = Buffer.alloc(0);

  // MULTI/EXEC state, per connection (the rate limiter pipelines INCR+EXPIRE).
  let inTransaction = false;
  let queued = [];

  socket.on("data", (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);

    for (;;) {
      const parsed = parseCommand(buffer);
      if (!parsed) break;

      buffer = parsed.rest;

      const { command } = parsed;
      if (!command.length) continue;

      const name = String(command[0]).toUpperCase();

      if (name === "QUIT") {
        socket.write(simple("OK"));
        socket.end();
        return;
      }

      if (name === "MULTI") {
        inTransaction = true;
        queued = [];
        socket.write(simple("OK"));
        continue;
      }

      if (name === "DISCARD") {
        inTransaction = false;
        queued = [];
        socket.write(simple("OK"));
        continue;
      }

      if (name === "EXEC") {
        const replies = queued.map((queuedCommand) => execute(queuedCommand));
        inTransaction = false;
        queued = [];
        socket.write(array(replies));
        continue;
      }

      if (inTransaction) {
        queued.push(command);
        socket.write(simple("QUEUED"));
        continue;
      }

      try {
        socket.write(execute(command));
      } catch (err) {
        socket.write(error(err.message));
      }
    }
  });

  // A client disconnecting mid-command is normal; do not crash the server.
  socket.on("error", () => socket.destroy());
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(
      `[dev-redis] port ${PORT} is already in use. Something is already ` +
        `listening there -- if it is a real Redis, you do not need this script.`
    );
    process.exit(1);
  }

  console.error("[dev-redis] server error", err);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`[dev-redis] in-memory Redis listening on redis://${HOST}:${PORT}`);
  console.log("[dev-redis] development use only - data is not persisted");
});

const shutdown = () => {
  console.log("\n[dev-redis] shutting down");
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
