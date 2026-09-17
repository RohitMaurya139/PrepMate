import { test } from "node:test";
import assert from "node:assert/strict";

import { createSemaphore } from "./semaphore.js";

const tick = () => new Promise((resolve) => setImmediate(resolve));

/** A task that starts when the semaphore lets it, and finishes when the test says so. */
const controlled = (semaphore, name, log) => {
  let finish;

  const result = semaphore.run(
    () =>
      new Promise((resolve) => {
        log.push(name);
        finish = resolve;
      })
  );

  return { result, finish: (value) => finish(value) };
};

test("at most `limit` tasks run at once, and waiting tasks start in the order they arrived", async () => {
  const semaphore = createSemaphore({ limit: 2, queue: 6 });
  const started = [];
  const tasks = ["a", "b", "c", "d"].map((name) => controlled(semaphore, name, started));

  await tick();
  assert.deepEqual(started, ["a", "b"]);
  assert.deepEqual(semaphore.stats(), { running: 2, queued: 2 });

  tasks[1].finish("b done");
  assert.equal(await tasks[1].result, "b done");
  await tick();
  assert.deepEqual(started, ["a", "b", "c"]);

  tasks[0].finish("a done");
  tasks[2].finish("c done");
  await tick();
  assert.deepEqual(started, ["a", "b", "c", "d"]);

  tasks[3].finish("d done");
  assert.deepEqual(await Promise.all(tasks.map((task) => task.result)), ["a done", "b done", "c done", "d done"]);
  assert.deepEqual(semaphore.stats(), { running: 0, queued: 0 });
});

test("once the queue is full, a new task is refused straight away with the busy error", async () => {
  const busy = () => Object.assign(new Error("busy"), { statusCode: 503, code: "PDF_BUSY" });
  const semaphore = createSemaphore({ limit: 1, queue: 1, busy });
  const started = [];

  const first = controlled(semaphore, "first", started);
  const second = semaphore.run(async () => "second");

  await assert.rejects(semaphore.run(async () => "third"), (error) => error.code === "PDF_BUSY" && error.statusCode === 503);

  first.finish("first");
  assert.equal(await first.result, "first");
  assert.equal(await second, "second");
});

test("a task that throws still frees its slot for the next one", async () => {
  const semaphore = createSemaphore({ limit: 1, queue: 2 });

  await assert.rejects(
    semaphore.run(async () => {
      throw new Error("render failed");
    }),
    /render failed/
  );

  assert.equal(await semaphore.run(async () => "next"), "next");
  assert.deepEqual(semaphore.stats(), { running: 0, queued: 0 });
});

test("the default busy error is a 503 the API can send as it is", async () => {
  const semaphore = createSemaphore({ limit: 1, queue: 0 });
  const started = [];
  const running = controlled(semaphore, "only", started);

  await assert.rejects(semaphore.run(async () => "refused"), (error) => error.statusCode === 503 && error.code === "BUSY");

  running.finish("ok");
  await running.result;
});
