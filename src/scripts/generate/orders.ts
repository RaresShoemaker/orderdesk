import { writeData } from "./files.ts";
import { generateProducts, type ProductRecord } from "./generate.ts";
import { createRandom, shuffle } from "./random.ts";

const ORDER_COUNT = 200;
const PROBLEM_COUNT = 36;
const SEED = 2028;
const FIRST_ORDER_TIME = Date.UTC(2026, 11, 1, 8);
const MINUTES_BETWEEN_ORDERS = 90;

export const ORDER_PROBLEM_TYPES = [
  "paid_missing_in_erp",
  "charged_twice",
  "wrong_sku",
  "amount_mismatch",
  "shipped_without_payment",
  "refunded_but_open",
] as const;

export type OrderProblemType = (typeof ORDER_PROBLEM_TYPES)[number];

export type ShopOrder = {
  orderId: string;
  createdAt: string;
  status: "pending" | "paid" | "refunded";
  lines: { sku: string; name: string; quantity: number; unitPriceCents: number }[];
  totalCents: number;
  currency: string;
  customerNote: string | null;
};

/** One payment attempt. An order can have none, one or several. */
export type Payment = {
  paymentId: string;
  orderId: string;
  amountCents: number;
  currency: string;
  status: "captured" | "failed" | "refunded";
};

export type ErpOrder = {
  orderId: string;
  lines: { sku: string; quantity: number }[];
  totalCents: number;
  currency: string;
  status: "open" | "shipped" | "cancelled";
};

export type OrderAnswerKeyEntry = { orderId: string; problem: OrderProblemType };

/** One order as all three systems see it. */
type OrderCase = { shop: ShopOrder; payments: Payment[]; erp: ErpOrder | null };

/** Healthy situations. Some look odd, so that simple rules can get them wrong. */
const HEALTHY_TYPES = [
  "paid_open",
  "paid_shipped",
  "paid_shipped",
  "paid_shipped",
  "awaiting_payment", // correctly missing from the ERP
  "payment_failed", // correctly missing from the ERP
  "paid_on_retry", // two payments, but only one took money
  "refunded", // cancelled in the ERP, as it should be
] as const;

type HealthyType = (typeof HEALTHY_TYPES)[number];

const NOTES = [
  "Please leave the parcel with the neighbour.",
  "This is a gift, no invoice in the box please.",
  "Call before delivery.",
  "I need this before Friday.",
];

function pick<T>(items: readonly T[], random: () => number): T {
  return items[Math.floor(random() * items.length)]!;
}

function createShopOrder(
  index: number,
  catalog: ProductRecord[],
  random: () => number,
): ShopOrder {
  const lineCount = 1 + Math.floor(random() * 3);
  const lines = shuffle(catalog, random)
    .slice(0, lineCount)
    .map((product) => ({
      sku: product.sku,
      name: product.name,
      quantity: 1 + Math.floor(random() * 3),
      unitPriceCents: product.priceCents,
    }));
  const minutes = (index + random()) * MINUTES_BETWEEN_ORDERS;

  return {
    orderId: `O-${String(index + 1).padStart(4, "0")}`,
    createdAt: new Date(FIRST_ORDER_TIME + Math.floor(minutes) * 60_000).toISOString(),
    status: "paid",
    lines,
    totalCents: lines.reduce((sum, line) => sum + line.quantity * line.unitPriceCents, 0),
    currency: "EUR",
    customerNote: random() < 0.25 ? pick(NOTES, random) : null,
  };
}

function createPayment(shop: ShopOrder, attempt: number, status: Payment["status"]): Payment {
  return {
    paymentId: `PAY-${shop.orderId.slice(2)}-${attempt}`,
    orderId: shop.orderId,
    amountCents: shop.totalCents,
    currency: shop.currency,
    status,
  };
}

function createErpOrder(shop: ShopOrder, status: ErpOrder["status"]): ErpOrder {
  return {
    orderId: shop.orderId,
    lines: shop.lines.map(({ sku, quantity }) => ({ sku, quantity })),
    totalCents: shop.totalCents,
    currency: shop.currency,
    status,
  };
}

function createHealthyCase(shop: ShopOrder, type: HealthyType): OrderCase {
  const captured = createPayment(shop, 1, "captured");
  const failed = createPayment(shop, 1, "failed");
  switch (type) {
    case "paid_open":
      return { shop, payments: [captured], erp: createErpOrder(shop, "open") };
    case "paid_shipped":
      return { shop, payments: [captured], erp: createErpOrder(shop, "shipped") };
    case "awaiting_payment":
      return { shop: { ...shop, status: "pending" }, payments: [], erp: null };
    case "payment_failed":
      return { shop: { ...shop, status: "pending" }, payments: [failed], erp: null };
    case "paid_on_retry":
      return {
        shop,
        payments: [failed, createPayment(shop, 2, "captured")],
        erp: createErpOrder(shop, "shipped"),
      };
    case "refunded":
      return {
        shop: { ...shop, status: "refunded" },
        payments: [createPayment(shop, 1, "refunded")],
        erp: createErpOrder(shop, "cancelled"),
      };
  }
}

function createProblemCase(
  shop: ShopOrder,
  problem: OrderProblemType,
  catalog: ProductRecord[],
  random: () => number,
): OrderCase {
  const captured = createPayment(shop, 1, "captured");
  const erp = createErpOrder(shop, random() < 0.5 ? "open" : "shipped");
  switch (problem) {
    case "paid_missing_in_erp":
      return { shop, payments: [captured], erp: null };
    case "charged_twice":
      return { shop, payments: [captured, createPayment(shop, 2, "captured")], erp };
    case "wrong_sku": {
      // The ERP has another real product in place of the first one ordered.
      const orderedSkus = new Set(shop.lines.map((line) => line.sku));
      const others = catalog.filter((product) => !orderedSkus.has(product.sku));
      const wrongSku = pick(others, random).sku;
      const lines = erp.lines.map((line, i) => (i === 0 ? { ...line, sku: wrongSku } : line));
      return { shop, payments: [captured], erp: { ...erp, lines } };
    }
    case "amount_mismatch": {
      // The customer paid 10% less than the order total.
      const amountCents = Math.round(shop.totalCents * 0.9);
      return { shop, payments: [{ ...captured, amountCents }], erp };
    }
    case "shipped_without_payment":
      return {
        shop: { ...shop, status: "pending" },
        payments: [createPayment(shop, 1, "failed")],
        erp: { ...erp, status: "shipped" },
      };
    case "refunded_but_open":
      return {
        shop: { ...shop, status: "refunded" },
        payments: [createPayment(shop, 1, "refunded")],
        erp: { ...erp, status: "open" },
      };
  }
}

export function generateOrders(
  count = ORDER_COUNT,
  problemCount = PROBLEM_COUNT,
  seed = SEED,
): {
  shopOrders: ShopOrder[];
  payments: Payment[];
  erpOrders: ErpOrder[];
  answerKey: OrderAnswerKeyEntry[];
} {
  if (problemCount > count) {
    throw new Error(`Cannot plant ${problemCount} problems in ${count} orders`);
  }
  const random = createRandom(seed);

  // Orders use only healthy products, so a broken product never adds a second problem.
  const { products, answerKey: productAnswerKey } = generateProducts();
  const brokenIds = new Set(productAnswerKey.map((entry) => entry.productId));
  const catalog = products.filter((p) => !brokenIds.has(p.id)).map((p) => p.shop);

  // Pick random orders, then share the problem types out evenly.
  const problems = new Map(
    shuffle([...Array(count).keys()], random)
      .slice(0, problemCount)
      .map((index, i) => [index, ORDER_PROBLEM_TYPES[i % ORDER_PROBLEM_TYPES.length]!]),
  );

  const cases: OrderCase[] = [];
  const answerKey: OrderAnswerKeyEntry[] = [];
  for (let index = 0; index < count; index++) {
    const shop = createShopOrder(index, catalog, random);
    const problem = problems.get(index);
    if (problem) {
      cases.push(createProblemCase(shop, problem, catalog, random));
      answerKey.push({ orderId: shop.orderId, problem });
    } else {
      cases.push(createHealthyCase(shop, pick(HEALTHY_TYPES, random)));
    }
  }

  return {
    shopOrders: cases.map((orderCase) => orderCase.shop),
    payments: cases.flatMap((orderCase) => orderCase.payments),
    erpOrders: cases.flatMap((orderCase) => orderCase.erp ?? []),
    answerKey,
  };
}

if (import.meta.main) {
  const { shopOrders, payments, erpOrders, answerKey } = generateOrders();
  console.log(`${shopOrders.length} shop orders -> ${writeData("shop-orders.json", shopOrders)}`);
  console.log(`${payments.length} payments -> ${writeData("payments.json", payments)}`);
  console.log(`${erpOrders.length} ERP orders -> ${writeData("erp-orders.json", erpOrders)}`);
  console.log(`${answerKey.length} problems -> ${writeData("orders.answer-key.json", answerKey)}`);
  for (const type of ORDER_PROBLEM_TYPES) {
    console.log(`  ${type}: ${answerKey.filter((entry) => entry.problem === type).length}`);
  }
}
