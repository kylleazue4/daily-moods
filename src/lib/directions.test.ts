import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchDirections, offRoute, stepText } from "./directions.ts";

const a = { lat: 14.6, lng: 120.98 };
const b = { lat: 14.61, lng: 120.98 };

test("turns are described in plain words", () => {
  assert.equal(stepText("depart", undefined, "Rizal Avenue"), "Start on Rizal Avenue");
  assert.equal(stepText("turn", "left", "Bustos Street"), "Turn left onto Bustos Street");
  assert.equal(stepText("turn", "slight right", ""), "Turn slight right");
  assert.equal(stepText("new name", "straight", "Escolta"), "Continue onto Escolta");
  assert.equal(stepText("roundabout", "right", "Main Road"), "Take the roundabout onto Main Road");
  assert.equal(stepText("arrive", undefined, ""), "Arrive at the delivery address");
});

test("the route comes back as map points, a distance, a time and steps", async () => {
  let asked = "";
  const route = await fetchDirections(a, b, async (url) => {
    asked = String(url);
    return new Response(JSON.stringify({ code: "Ok", routes: [{ distance: 1200, duration: 240, geometry: { coordinates: [[120.98, 14.6], [120.98, 14.61]] },
      legs: [{ steps: [{ distance: 1200, name: "Rizal Avenue", maneuver: { type: "depart" } }, { distance: 0, name: "", maneuver: { type: "arrive" } }] }] }] }));
  });
  assert.ok(asked.includes("/route/v1/driving/120.98,14.6;120.98,14.61?"), asked);
  assert.deepEqual(route.path, [[14.6, 120.98], [14.61, 120.98]]);
  assert.equal(route.metres, 1200);
  assert.equal(route.seconds, 240);
  assert.deepEqual(route.steps.map((s) => s.text), ["Start on Rizal Avenue", "Arrive at the delivery address"]);
});

test("no route and a failing service give a readable error", async () => {
  await assert.rejects(() => fetchDirections(a, b, async () => new Response(JSON.stringify({ code: "NoRoute", routes: [] }))), /no road route/i);
  await assert.rejects(() => fetchDirections(a, b, async () => new Response("busy", { status: 429 })), /try again/i);
  await assert.rejects(() => fetchDirections(a, b, async () => { throw new TypeError("offline"); }), /try again/i);
});

test("a rider near any part of the line is on route, one far from it is not", () => {
  const path: [number, number][] = [[14.6, 120.98], [14.61, 120.98]];
  assert.equal(offRoute({ lat: 14.605, lng: 120.9803 }, path), false); // beside the middle of a long segment
  assert.equal(offRoute({ lat: 14.605, lng: 120.983 }, path), true);
});
