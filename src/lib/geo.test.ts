import { test } from "node:test";
import assert from "node:assert/strict";
import { metresBetween, atAddress , locationProblem } from "./geo.ts";

const shop = { lat: 14.5995, lng: 120.9842 };

test("distance between the same point is zero, and 0.001 degree of latitude is about 111 m", () => {
  assert.equal(metresBetween(shop, shop), 0);
  const d = metresBetween(shop, { lat: shop.lat + 0.001, lng: shop.lng });
  assert.ok(d > 105 && d < 118, String(d));
});

test("within 100 m counts as arrived, far away does not", () => {
  assert.equal(atAddress({ ...shop, accuracy: 10 }, shop), true);
  assert.equal(atAddress({ lat: shop.lat + 0.002, lng: shop.lng, accuracy: 10 }, shop), false);
});

test("a vague GPS reading is allowed at most 50 m extra", () => {
  const at = { lat: shop.lat + 0.0012, lng: shop.lng }; // about 133 m
  assert.equal(atAddress({ ...at, accuracy: 10 }, shop), false);
  assert.equal(atAddress({ ...at, accuracy: 40 }, shop), true);
  assert.equal(atAddress({ lat: shop.lat + 0.002, lng: shop.lng, accuracy: 5000 }, shop), false);
});

test("a blocked location says how to unblock it, and an http page says why it cannot work", () => {
  assert.match(locationProblem(true, true), /Allow location|Permissions/);
  assert.match(locationProblem(true, false), /https/);
  assert.match(locationProblem(false, true), /GPS is on/);
});
