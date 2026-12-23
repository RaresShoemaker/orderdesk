import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BRANDS, CATEGORIES, COLOURS } from "../resources/productsParts.ts";
import { makeSku } from "./sku.ts";

const DATA_DIR = process.env.DATA_DIR ?? "data";
const PRODUCT_FILE = join(DATA_DIR, "products.json");
const ANSWER_KEY_FILE = join(DATA_DIR, "products.answer-key.json");

const PRODUCT_COUNT = 500;
const PROBLEM_COUNT = 89;
const SEED = 2027;

export const PROBLEM_TYPES = [
  "missing_in_erp",
  "wrong_sku",
  "price_mismatch",
  "currency_mismatch",
  "vat_mismatch",
  "inactive_in_erp",
] as const;

export type ProblemType = (typeof PROBLEM_TYPES)[number];

/** How one system (shop or ERP) sees a product. */
export type ProductRecord = {
  sku: string;
  name: string;
  category: string;
  priceCents: number;
  currency: string;
  vatRate: number;
  active: boolean;
};

export type Product = {
  id: string;
  shop: ProductRecord;
  erp: ProductRecord | null;
};

export type AnswerKeyEntry = { productId: string; problem: ProblemType };

/** Seeded random numbers (mulberry32), so every run gives the same data. */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

function buildCatalog(random: () => number): ProductRecord[] {
  const catalog: ProductRecord[] = [];
  for (const category of CATEGORIES) {
    for (const brand of BRANDS) {
      for (const item of category.items) {
        for (const colour of COLOURS) {
          for (const variant of category.variants) {
            const range = category.maxPrice - category.minPrice;
            const price = category.minPrice + random() * range;
            catalog.push({
              sku: makeSku(category.code, [brand, item, colour, variant]),
              name: `${brand} ${item} ${colour} ${variant}`,
              category: category.name,
              priceCents: Math.floor(price / 100) * 100 + 99,
              currency: "EUR",
              vatRate: category.vatRate,
              active: true,
            });
          }
        }
      }
    }
  }
  return catalog;
}

/** Changes the last character, skipping any SKU that a real product uses. */
function corruptSku(sku: string, usedSkus: Set<string>): string {
  for (const char of "0123456789ABCDEF") {
    const candidate = sku.slice(0, -1) + char;
    if (!usedSkus.has(candidate)) return candidate;
  }
  throw new Error(`No free SKU close to ${sku}`);
}

function plantProblem(
  product: Product,
  problem: ProblemType,
  usedSkus: Set<string>,
): Product {
  const { shop } = product;
  switch (problem) {
    case "missing_in_erp":
      return { ...product, erp: null };
    case "wrong_sku":
      return { ...product, erp: { ...shop, sku: corruptSku(shop.sku, usedSkus) } };
    case "price_mismatch":
      // An old ERP price, 10% below the shop.
      return { ...product, erp: { ...shop, priceCents: Math.round(shop.priceCents * 0.9) } };
    case "currency_mismatch":
      return { ...product, erp: { ...shop, currency: "RON" } };
    case "vat_mismatch":
      return { ...product, erp: { ...shop, vatRate: shop.vatRate === 21 ? 11 : 21 } };
    case "inactive_in_erp":
      return { ...product, erp: { ...shop, active: false } };
  }
}

export function generateProducts(
  count = PRODUCT_COUNT,
  problemCount = PROBLEM_COUNT,
  seed = SEED,
): { products: Product[]; answerKey: AnswerKeyEntry[] } {
  const random = createRandom(seed);
  const catalog = buildCatalog(random);
  if (count > catalog.length) {
    throw new Error(`Only ${catalog.length} different products are possible, not ${count}`);
  }
  if (problemCount > count) {
    throw new Error(`Cannot plant ${problemCount} problems in ${count} products`);
  }

  const usedSkus = new Set(catalog.map((record) => record.sku));
  if (usedSkus.size !== catalog.length) throw new Error("Two products got the same SKU");

  const products = shuffle(catalog, random)
    .slice(0, count)
    .map((shop, i): Product => ({
      id: `P-${String(i + 1).padStart(4, "0")}`,
      shop,
      erp: { ...shop },
    }));

  // Pick random products, then share the problem types out evenly.
  const problemIndexes = shuffle([...products.keys()], random).slice(0, problemCount);
  const answerKey: AnswerKeyEntry[] = problemIndexes.map((index, i) => {
    const problem = PROBLEM_TYPES[i % PROBLEM_TYPES.length]!;
    const product = products[index]!;
    products[index] = plantProblem(product, problem, usedSkus);
    return { productId: product.id, problem };
  });
  answerKey.sort((a, b) => a.productId.localeCompare(b.productId));

  return { products, answerKey };
}

if (import.meta.main) {
  const { products, answerKey } = generateProducts();
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(PRODUCT_FILE, JSON.stringify(products, null, 2) + "\n");
  writeFileSync(ANSWER_KEY_FILE, JSON.stringify(answerKey, null, 2) + "\n");

  console.log(`${products.length} products -> ${PRODUCT_FILE}`);
  console.log(`${answerKey.length} problems -> ${ANSWER_KEY_FILE}`);
  for (const type of PROBLEM_TYPES) {
    console.log(`  ${type}: ${answerKey.filter((entry) => entry.problem === type).length}`);
  }
}
