import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "./lazy.ts";

test("once runs the loader a single time, even when called together", async () => {
  let calls = 0;
  const load = once(async () => { calls++; return "module"; });
  const [a, b] = await Promise.all([load(), load()]);
  assert.equal(await load(), "module");
  assert.deepEqual([a, b], ["module", "module"]);
  assert.equal(calls, 1);
});

test("once tries again after a failed load, so a flaky network can recover", async () => {
  let calls = 0;
  const load = once(async () => { if (++calls === 1) throw new Error("offline"); return "ok"; });
  await assert.rejects(load, /offline/);
  assert.equal(await load(), "ok");
  assert.equal(calls, 2);
});
