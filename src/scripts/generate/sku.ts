import { createHash } from "node:crypto";

/** The same parts always give the same SKU, for example "APP-3F9A1C07". */
export function makeSku(categoryCode: string, parts: string[]): string {
  const hash = createHash("sha256")
    .update([categoryCode, ...parts].join("|"))
    .digest("hex")
    .slice(0, 8)
    .toUpperCase();
  return `${categoryCode}-${hash}`;
}
