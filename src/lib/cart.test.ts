import { test } from "node:test";
import assert from "node:assert/strict";
import { cartCount, cartRoom, isShort } from "./cart.ts";

test("the badge counts different products, not pieces", () => {
  assert.equal(cartCount({ burger: 4, tea: 2 }, ["burger", "tea", "rice"]), 2);
  assert.equal(cartCount({}, ["burger"]), 0);
});

test("a product that no longer exists is not counted", () => {
  assert.equal(cartCount({ burger: 1, removed: 3 }, ["burger"]), 1);
});

test("room left is limited by stock and by 100 per product", () => {
  assert.equal(cartRoom(5, 0), 5);
  assert.equal(cartRoom(5, 3), 2);
  assert.equal(cartRoom(5, 8), 0);
  assert.equal(cartRoom(999, 40), 60);
});

test("a line cannot be ordered when inactive or above what stock allows", () => {
  assert.equal(isShort({ active: true, maxQty: 3 }, 3), false);
  assert.equal(isShort({ active: true, maxQty: 3 }, 4), true);
  assert.equal(isShort({ active: true, maxQty: 0 }, 1), true);
  assert.equal(isShort({ active: false, maxQty: 9 }, 1), true);
});
