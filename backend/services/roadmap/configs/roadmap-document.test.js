import { test } from "node:test";
import assert from "node:assert/strict";

import Roadmap from "../models/roadmap.model.js";
import { normaliseRoadmap } from "./roadmap-normalise.js";

const USER_ID = "64b7f9c2f1a2b3c4d5e6f7a8";
const request = { role: "Full Stack Developer", targetPackage: "8 LPA", useResume: true };

test("a normalised roadmap saves with the request fields and the computed lengths", () => {
  const roadmap = normaliseRoadmap(
    {
      title: "Full Stack Roadmap",
      modules: [{ title: "Node.js", weeks: 2, difficulty: "Medium", videoQuery: "node js" }],
    },
    request
  );

  const document = new Roadmap({ ...roadmap, userId: USER_ID, ...request });

  assert.equal(document.validateSync(), undefined);
  assert.equal(document.role, "Full Stack Developer");
  assert.equal(document.useResume, true);
  assert.equal(document.totalWeeks, 2);
  assert.equal(document.modules[0].weeks, 2);
  // The search phrase is only for the video lookup and is never stored.
  assert.equal(document.modules[0].videoQuery, undefined);
});

test("a roadmap saved before these fields existed still validates", () => {
  const legacy = new Roadmap({
    userId: USER_ID,
    title: "Backend Developer Roadmap",
    targetPackage: "20 LPA",
    duration: "12 weeks",
    level: "Intermediate",
    modules: [{ title: "APIs", duration: "1 week", difficulty: "Medium", description: "REST APIs." }],
  });

  assert.equal(legacy.validateSync(), undefined);
  assert.equal(legacy.role, "");
  assert.equal(legacy.useResume, false);
});
