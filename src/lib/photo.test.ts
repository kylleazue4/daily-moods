import { test } from "node:test";
import assert from "node:assert/strict";
import { productPhoto } from "./photo.ts";
import { PHOTOS } from "../customer/photos.ts";

test("a product's own picture is kept", () => {
  assert.equal(productPhoto("https://example.test/a.jpg", "Burgers"), "https://example.test/a.jpg");
});

test("without a picture, the category's menu photo is used", () => {
  assert.equal(productPhoto("", "Burgers"), PHOTOS.burger);
  assert.equal(productPhoto("", "Rice Meals"), PHOTOS.chicken);
  assert.equal(productPhoto("", "sandwiches"), PHOTOS.sandwich);
  assert.equal(productPhoto("", "Cold Drinks"), PHOTOS.drink);
  assert.equal(productPhoto("", "Desserts"), PHOTOS.burger);
});
