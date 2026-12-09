import { test } from "node:test";
import assert from "node:assert/strict";
import { isToday, pickupError, localInput, payOnlineOnly } from "./pickup.ts";

const now = new Date(2026, 11, 9, 10, 0); // 9 Dec 2026, 10:00 local

test("no pickup time means as soon as possible, which is today", () => {
  assert.equal(isToday("", now), true);
  assert.equal(payOnlineOnly("", now), false);
});

test("a later time today is today, another date is not", () => {
  assert.equal(isToday("2026-12-09T18:30", now), true);
  assert.equal(isToday("2026-12-10T09:00", now), false);
  assert.equal(payOnlineOnly("2026-12-10T09:00", now), true);
});

test("a time that has passed, or an earlier date, is refused", () => {
  assert.match(pickupError("2026-12-09T09:00", now), /future/i);
  assert.match(pickupError("2026-12-08T18:00", now), /future/i);
  assert.match(pickupError("not a date", now), /valid/i);
});

test("an empty or future pickup time is accepted", () => {
  assert.equal(pickupError("", now), "");
  assert.equal(pickupError("2026-12-09T10:01", now), "");
  assert.equal(pickupError("2027-01-02T12:00", now), "");
});

test("localInput gives the value format a datetime-local box wants", () => {
  assert.equal(localInput(new Date(2026, 11, 9, 7, 5)), "2026-12-09T07:05");
});
