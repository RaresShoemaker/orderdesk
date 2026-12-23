import assert from "node:assert/strict";
import { test } from "node:test";
import { generateProducts, type Product } from "./generate.ts";

/** Lists what differs between shop and ERP, without looking at the answer key. */
function differences({ shop, erp }: Product): string[] {
  if (!erp) return ["missing_in_erp"];
  const found: string[] = [];
  if (erp.sku !== shop.sku) found.push("wrong_sku");
  if (erp.priceCents !== shop.priceCents) found.push("price_mismatch");
  if (erp.currency !== shop.currency) found.push("currency_mismatch");
  if (erp.vatRate !== shop.vatRate) found.push("vat_mismatch");
  if (erp.active !== shop.active) found.push("inactive_in_erp");
  return found;
}

test("makes 500 products with unique ids and SKUs", () => {
  const { products } = generateProducts();
  assert.equal(products.length, 500);
  assert.equal(new Set(products.map((p) => p.id)).size, 500);
  assert.equal(new Set(products.map((p) => p.shop.sku)).size, 500);
});

test("exactly 89 products have one problem each, matching the answer key", () => {
  const { products, answerKey } = generateProducts();
  const found = products.flatMap((p) =>
    differences(p).map((problem) => ({ productId: p.id, problem })),
  );
  assert.equal(found.length, 89);
  assert.deepEqual(found, answerKey);
});

test("the same seed gives the same data", () => {
  assert.deepEqual(generateProducts(), generateProducts());
});
