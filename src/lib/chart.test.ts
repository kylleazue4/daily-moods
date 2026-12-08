import { test } from "node:test";
import assert from "node:assert/strict";
import { axisTicks, labelled } from "./chart.ts";

test("the side scale uses round steps and reaches past the largest value", () => {
  assert.deepEqual(axisTicks(3870), [0, 1000, 2000, 3000, 4000]);
  assert.deepEqual(axisTicks(510), [0, 200, 400, 600]);
  assert.deepEqual(axisTicks(58000), [0, 20000, 40000, 60000]);
});

test("small counts never get fractional steps", () => {
  assert.deepEqual(axisTicks(2), [0, 1, 2]);
  assert.deepEqual(axisTicks(0), [0, 1]);
});

test("labels are spread evenly and always include the latest bar", () => {
  assert.deepEqual(labelled(5, 10), [0, 1, 2, 3, 4]);
  assert.deepEqual(labelled(30, 10), [2, 5, 8, 11, 14, 17, 20, 23, 26, 29]);
  assert.deepEqual(labelled(61, 7), [6, 15, 24, 33, 42, 51, 60]);
});
