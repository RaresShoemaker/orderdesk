import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** The project's data folder, whichever folder the script is run from. */
const DATA_DIR = process.env.DATA_DIR ?? join(import.meta.dirname, "../../../data");

/** Saves a value as JSON in the data folder and returns the file's path. */
export function writeData(fileName: string, value: unknown): string {
  mkdirSync(DATA_DIR, { recursive: true });
  const path = join(DATA_DIR, fileName);
  writeFileSync(path, JSON.stringify(value, null, 2) + "\n");
  return path;
}

/** Reads a JSON file from the data folder. */
export function readData<T>(fileName: string): T {
  return JSON.parse(readFileSync(join(DATA_DIR, fileName), "utf8"));
}
