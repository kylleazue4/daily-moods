import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveTheme } from "./theme.ts";

test("light is the default look; dark only when chosen", () => {
  assert.equal(resolveTheme("light"), "light");
  assert.equal(resolveTheme("dark"), "dark");
  assert.equal(resolveTheme(null), "light");
  assert.equal(resolveTheme("something-else"), "light");
});
