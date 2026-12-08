import { test } from "node:test";
import assert from "node:assert/strict";
import { route, url } from "./routes.ts";

test("customer pages live under /customer, employee pages under /admin", () => {
  assert.equal(url("/"), "/customer");
  assert.equal(url("/menu"), "/customer/menu");
  assert.equal(url("/admin/pos"), "/admin/pos");
});

test("an address is matched to its portal; anything else is redirected to the customer site", () => {
  assert.deepEqual(route("/customer"), { portal: "customer", page: "/" });
  assert.deepEqual(route("/customer/cart"), { portal: "customer", page: "/cart" });
  assert.deepEqual(route("/admin/login"), { portal: "admin", page: "/admin/login" });
  assert.deepEqual(route("/"), { redirect: "/" });
  assert.deepEqual(route("/menu"), { redirect: "/menu" });
  assert.deepEqual(route("/administrator"), { redirect: "/administrator" });
});
