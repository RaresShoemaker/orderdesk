export type Category = {
  code: string;
  name: string;
  /** VAT rate in percent. */
  vatRate: number;
  /** Price range in cents, before rounding to a .99 price. */
  minPrice: number;
  maxPrice: number;
  items: string[];
  variants: string[];
};

export const CATEGORIES: Category[] = [
  {
    code: "APP",
    name: "Apparel",
    vatRate: 21,
    minPrice: 1500,
    maxPrice: 12000,
    items: ["T-Shirt", "Hoodie", "Jacket", "Trousers", "Shirt"],
    variants: ["S", "M", "L", "XL"],
  },
  {
    code: "SHO",
    name: "Shoes",
    vatRate: 21,
    minPrice: 4000,
    maxPrice: 18000,
    items: ["Sneakers", "Boots", "Sandals", "Loafers"],
    variants: ["38", "40", "42", "44"],
  },
  {
    code: "HOM",
    name: "Home",
    vatRate: 21,
    minPrice: 800,
    maxPrice: 25000,
    items: ["Lamp", "Cushion", "Blanket", "Vase", "Rug"],
    variants: ["Small", "Medium", "Large"],
  },
  {
    code: "ELE",
    name: "Electronics",
    vatRate: 21,
    minPrice: 2000,
    maxPrice: 60000,
    items: ["Headphones", "Keyboard", "Speaker", "Charger", "Webcam"],
    variants: ["Basic", "Plus", "Pro"],
  },
  {
    code: "BOO",
    name: "Books",
    vatRate: 11,
    minPrice: 500,
    maxPrice: 5000,
    items: ["Notebook", "Cookbook", "Atlas", "Planner"],
    variants: ["Paperback", "Hardcover"],
  },
];

/** Invented brands. */
export const BRANDS = ["Norvik", "Alder & Co", "Lumeo", "Tessaro", "Kivra", "Brindle"];

export const COLOURS = ["Black", "White", "Navy", "Olive", "Red", "Sand"];
