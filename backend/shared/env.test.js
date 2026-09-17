import { test } from "node:test";
import assert from "node:assert/strict";

import { hasInternalSecret, internalSecret } from "./env.js";

/** Run `fn` with INTERNAL_API_SECRET (and optionally NODE_ENV) set, then restore both. */
const withEnv = ({ secret, nodeEnv }, fn) => {
  const previous = { secret: process.env.INTERNAL_API_SECRET, nodeEnv: process.env.NODE_ENV };

  const apply = (name, value) => {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  };

  apply("INTERNAL_API_SECRET", secret);
  if (nodeEnv !== undefined) apply("NODE_ENV", nodeEnv);

  try {
    return fn();
  } finally {
    apply("INTERNAL_API_SECRET", previous.secret);
    apply("NODE_ENV", previous.nodeEnv);
  }
};

test("a configured secret is returned, trimmed", () => {
  withEnv({ secret: "  s3cret-value  " }, () => {
    assert.equal(hasInternalSecret(), true);
    assert.equal(internalSecret(), "s3cret-value");
  });
});

test("a missing or blank secret disables internal calls instead of falling back to a default key", () => {
  for (const secret of [undefined, "", "   "]) {
    withEnv({ secret }, () => {
      assert.equal(hasInternalSecret(), false);
      assert.throws(() => internalSecret(), /INTERNAL_API_SECRET is not set/);
    });
  }
});

test("development is no exception: there is no built-in secret outside production either", () => {
  for (const nodeEnv of ["development", "test", "production"]) {
    withEnv({ secret: "", nodeEnv }, () => {
      assert.throws(() => internalSecret(), /INTERNAL_API_SECRET is not set/, nodeEnv);
    });
  }
});
