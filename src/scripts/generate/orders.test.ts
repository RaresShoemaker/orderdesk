import assert from "node:assert/strict";
import { test } from "node:test";
import { generateProducts } from "./generate.ts";
import { generateOrders, type OrderProblemType } from "./orders.ts";

const data = generateOrders();

/** Finds problems from the three systems only, without the answer key. */
function findProblems(): { orderId: string; problem: OrderProblemType }[] {
  return data.shopOrders.flatMap((shop) => {
    const payments = data.payments.filter((p) => p.orderId === shop.orderId);
    const captured = payments.filter((p) => p.status === "captured");
    const erp = data.erpOrders.find((e) => e.orderId === shop.orderId);
    const found: OrderProblemType[] = [];

    if (captured.length > 0 && !erp) found.push("paid_missing_in_erp");
    if (captured.length > 1) found.push("charged_twice");
    if (erp && erp.lines.some((line, i) => line.sku !== shop.lines[i]?.sku)) {
      found.push("wrong_sku");
    }
    if (captured.some((p) => p.amountCents !== shop.totalCents)) found.push("amount_mismatch");
    if (erp?.status === "shipped" && captured.length === 0) found.push("shipped_without_payment");
    if (shop.status === "refunded" && erp?.status === "open") found.push("refunded_but_open");

    return found.map((problem) => ({ orderId: shop.orderId, problem }));
  });
}

test("makes 200 orders with unique order and payment ids", () => {
  assert.equal(data.shopOrders.length, 200);
  assert.equal(new Set(data.shopOrders.map((o) => o.orderId)).size, 200);
  assert.equal(new Set(data.payments.map((p) => p.paymentId)).size, data.payments.length);
});

test("exactly 36 orders have one problem each, matching the answer key", () => {
  assert.equal(data.answerKey.length, 36);
  assert.deepEqual(findProblems(), data.answerKey);
});

test("orders use only healthy products", () => {
  const { products, answerKey } = generateProducts();
  const brokenIds = new Set(answerKey.map((entry) => entry.productId));
  const healthySkus = new Set(products.filter((p) => !brokenIds.has(p.id)).map((p) => p.shop.sku));
  const usedSkus = [...data.shopOrders, ...data.erpOrders].flatMap((o) => o.lines.map((l) => l.sku));
  assert.ok(usedSkus.every((sku) => healthySkus.has(sku)));
});

test("the same seed gives the same orders", () => {
  assert.deepEqual(generateOrders(), data);
});
