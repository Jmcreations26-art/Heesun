import fs from "node:fs";
import path from "node:path";
import { PROJECT_ROOT } from "../config/env.js";
import { sanitizePublicProduct } from "../../../shared/contracts.js";

const CATALOG_PATH = path.join(PROJECT_ROOT, "database", "seed", "publicCatalog.json");

export function listPublicProducts() {
  const records = JSON.parse(fs.readFileSync(CATALOG_PATH, "utf8"));
  return records.map(sanitizePublicProduct);
}

export function findPublicProductBySlug(slug) {
  return listPublicProducts().find((p) => p.slug === slug) || null;
}
