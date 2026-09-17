/**
 * A small counting semaphore for expensive work such as rendering a PDF.
 *
 * At most `limit` tasks run at once and at most `queue` wait their turn, in
 * arrival order. Beyond that a task is refused straight away with `busy()`, so
 * a burst of downloads queues briefly and then sheds load instead of opening
 * browser pages until the process runs out of memory.
 */

import { AppError } from "../../../shared/http/http.js";

const defaultBusy = () => new AppError("The server is busy. Please try again in a moment.", 503, "BUSY");

export const createSemaphore = ({ limit = 2, queue = 6, busy = defaultBusy } = {}) => {
  let running = 0;
  const waiting = [];

  const acquire = () => {
    if (running < limit) {
      running += 1;
      return Promise.resolve();
    }

    if (waiting.length >= queue) return Promise.reject(busy());

    return new Promise((resolve) => {
      waiting.push(() => {
        running += 1;
        resolve();
      });
    });
  };

  const release = () => {
    running -= 1;
    waiting.shift()?.();
  };

  const run = async (task) => {
    await acquire();

    try {
      return await task();
    } finally {
      release();
    }
  };

  return { run, stats: () => ({ running, queued: waiting.length }) };
};
