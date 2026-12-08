import { test } from "node:test";
import assert from "node:assert/strict";
import { receiptPage } from "./print.ts";

test("a normal receipt prints on a 55 x 91mm business card page", () => {
  assert.equal(receiptPage(100), "@page { size: 55mm 91mm; margin: 0; }");
  assert.equal(receiptPage(300), "@page { size: 55mm 91mm; margin: 0; }");
});

test("a longer receipt gets a longer page instead of a second one", () => {
  // 96 screen pixels are one inch (25.4mm); 2mm spare stops a second page from rounding.
  assert.equal(receiptPage(96 * 4), "@page { size: 55mm 104mm; margin: 0; }");
  assert.equal(receiptPage(500), "@page { size: 55mm 135mm; margin: 0; }");
});
