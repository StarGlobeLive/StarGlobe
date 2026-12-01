import assert from "node:assert/strict";
import test from "node:test";
import { isRateLimit, mergeById, RateLimitError } from "../src/upstream";

test("429 is recognized and other errors are not", () => {
  assert.equal(isRateLimit(new RateLimitError("https://ll.thespacedevs.com/2.2.0/launch/")), true);
  assert.equal(isRateLimit(new Error("Upstream 429 for https://ll.thespacedevs.com")), true);
  assert.equal(isRateLimit(new Error("Upstream 500")), false);
});

test("merge keeps snapshot rows and lets the fresh row win", () => {
  const merged = mergeById(
    [
      { id: "a", name: "old" },
      { id: "b", name: "kept" },
    ],
    [{ id: "a", name: "new" }],
  );
  assert.deepEqual(merged, [
    { id: "a", name: "new" },
    { id: "b", name: "kept" },
  ]);
});
