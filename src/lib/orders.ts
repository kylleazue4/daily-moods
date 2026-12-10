/* Which orders each person sees. The database enforces the same limits. */
import type { Order } from "./types.ts";

/** Waiting for or being cooked by the kitchen, oldest first. */
export const kitchenQueue = (orders: Order[]) =>
  orders.filter((o) => o.status === "placed" || o.status === "preparing").sort((a, b) => a.createdAt.localeCompare(b.createdAt));

/** Pay-at-pickup orders that are ready but not yet paid for. */
export const toCollect = (orders: Order[]) => orders.filter((o) => o.channel === "online" && o.orderType === "pickup" && o.status === "ready" && o.payment === "unpaid");

/** Transactions a front staff account handled. */
export const mySales = (orders: Order[], userId: string) => orders.filter((o) => o.cashierId === userId);

/** Orders a back staff account finished. */
export const myPrepared = (orders: Order[], userId: string) => orders.filter((o) => o.preparedBy === userId);

/** Still worth showing on the customer's home page. For pickup, "ready" is the last stage, so it drops off after that day. */
export const isActive = (order: Order, now = new Date()) =>
  order.status === "placed" || order.status === "preparing" || order.status === "out_for_delivery" ||
  (order.status === "ready" && (order.orderType === "delivery" || new Date(order.createdAt).toDateString() === now.toDateString()));

/** The delivery a rider has in hand. The database allows only one. */
export const currentDelivery = (orders: Order[], riderId: string) => orders.find((o) => o.riderId === riderId && o.status === "out_for_delivery");

/** A delivery the rider has been asked to take and has not answered yet. */
export const offeredDelivery = (orders: Order[], riderId: string) =>
  orders.find((o) => o.riderId === riderId && o.status === "ready" && o.orderType === "delivery");

/** Deliveries a rider has finished, newest first. */
export const myDelivered = (orders: Order[], riderId: string) =>
  orders.filter((o) => o.riderId === riderId && o.status === "delivered").sort((a, b) => (b.deliveredAt ?? "").localeCompare(a.deliveredAt ?? ""));
