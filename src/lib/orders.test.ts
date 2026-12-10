import { test } from "node:test";
import assert from "node:assert/strict";
import { currentDelivery, isActive, kitchenQueue, myPrepared, mySales, offeredDelivery, toCollect } from "./orders.ts";
import type { Order } from "./types.ts";

const NOW = new Date("2026-03-10T15:00:00");
const order = (id: string, extra: Partial<Order> = {}): Order => ({
  id, number: id, channel: "online", customerName: "A", orderType: "pickup", total: 100, lines: [],
  payment: "paid", status: "placed", note: "", createdAt: "2026-03-10T10:00:00", ...extra,
});
const ids = (orders: Order[]) => orders.map((o) => o.id);

test("the kitchen gets walk-in and online orders that are not ready yet, oldest first", () => {
  const orders = [
    order("late", { createdAt: "2026-03-10T11:00:00" }),
    order("walkin", { channel: "walk_in", status: "preparing", createdAt: "2026-03-10T09:00:00" }),
    order("done", { status: "ready" }),
    order("gone", { status: "cancelled" }),
  ];
  assert.deepEqual(ids(kitchenQueue(orders)), ["walkin", "late"]);
});

test("only ready, unpaid online orders wait for payment at the counter", () => {
  const orders = [
    order("collect", { status: "ready", payment: "unpaid" }),
    order("cooking", { status: "preparing", payment: "unpaid" }),
    order("paid", { status: "ready" }),
  ];
  assert.deepEqual(ids(toCollect(orders)), ["collect"]);
});

test("each employee's history holds only their own work", () => {
  const orders = [
    order("mine", { cashierId: "ana", preparedBy: "ben", status: "ready" }),
    order("other", { cashierId: "cy", preparedBy: "dee", status: "ready" }),
    order("none"),
  ];
  assert.deepEqual(ids(mySales(orders, "ana")), ["mine"]);
  assert.deepEqual(ids(myPrepared(orders, "ben")), ["mine"]);
});

test("a customer's order stays on the home page until it is over", () => {
  assert.equal(isActive(order("a"), NOW), true);
  assert.equal(isActive(order("b", { status: "preparing" }), NOW), true);
  assert.equal(isActive(order("c", { status: "ready" }), NOW), true);
  assert.equal(isActive(order("d", { status: "ready", createdAt: "2026-03-08T10:00:00" }), NOW), false);
  assert.equal(isActive(order("e", { status: "cancelled" }), NOW), false);
});

test("a delivery is never collected at the counter", () => {
  assert.deepEqual(ids(toCollect([order("d", { orderType: "delivery", status: "ready", payment: "unpaid" })])), []);
});

test("a delivery stays active until it is delivered, even past midnight", () => {
  const old = { orderType: "delivery" as const, createdAt: "2026-03-08T23:50:00" };
  assert.equal(isActive(order("a", { ...old, status: "out_for_delivery" }), NOW), true);
  assert.equal(isActive(order("b", { ...old, status: "ready" }), NOW), true);
  assert.equal(isActive(order("c", { ...old, status: "delivered" }), NOW), false);
});

test("an offer waits for the rider's answer and is not yet the delivery in hand", () => {
  const orders = [
    order("offer", { orderType: "delivery", status: "ready", riderId: "r1" }),
    order("other", { orderType: "delivery", status: "ready", riderId: "r2" }),
  ];
  assert.equal(offeredDelivery(orders, "r1")?.id, "offer");
  assert.equal(currentDelivery(orders, "r1"), undefined);
});
