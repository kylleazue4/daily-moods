import { test } from "node:test";
import assert from "node:assert/strict";
import { addressAt, findAddress } from "./address.ts";

const reply = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body)));
const hit = (place_rank: number) => ({ lat: "10.7", lon: "122.9", place_rank });

test("a street or house match is exact, a barangay is only the area, a city is not enough", async () => {
  assert.deepEqual(await findAddress("Rizal Street, Talisay", () => reply([hit(26)]), 0), { point: { lat: 10.7, lng: 122.9 }, exact: true });
  assert.equal((await findAddress("Zone 7, Talisay", () => reply([hit(20)]), 0))?.exact, false);
  assert.equal(await findAddress("Talisay City", () => reply([hit(16)]), 0), undefined);
  assert.equal(await findAddress("nowhere at all", () => reply([]), 0), undefined);
});

test("drops the leading house number or landmark when the whole line is unknown", async () => {
  const asked: string[] = [];
  const found = await findAddress("12 Blue Gate, Rizal Street, Talisay", (url) => {
    asked.push(new URL(url).searchParams.get("q")!);
    return reply(asked.length === 1 ? [] : [hit(26)]);
  }, 0);
  assert.deepEqual(asked, ["12 Blue Gate, Rizal Street, Talisay", "Rizal Street, Talisay"]);
  assert.equal(found?.exact, false);
});

test("a pin becomes a short address", async () => {
  const address = { house_number: "12", road: "Rizal Street", quarter: "Zone 7", city: "Talisay", state: "Negros Occidental", postcode: "6115", country_code: "ph", country: "Philippines" };
  assert.equal(await addressAt({ lat: 10.7, lng: 122.9 }, () => reply({ address })), "12 Rizal Street, Zone 7, Talisay, Negros Occidental");
});

test("a pin at sea or abroad has no address, and a failed lookup is an error", async () => {
  const at = { lat: 0, lng: 0 };
  assert.equal(await addressAt(at, () => reply({ error: "Unable to geocode" })), undefined);
  assert.equal(await addressAt(at, () => reply({ address: { road: "Orchard Road", country_code: "sg" } })), undefined);
  await assert.rejects(addressAt(at, () => Promise.reject(new Error("offline"))), /could not be checked/);
});
