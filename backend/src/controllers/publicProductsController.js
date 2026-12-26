import { buildApiError, buildApiSuccess } from "../../../shared/contracts.js";
import { findPublicProductBySlug, listPublicProducts } from "../services/productService.js";

export function handleListPublicProducts(_req, res) {
  const products = listPublicProducts();
  res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(buildApiSuccess(products, { count: products.length })));
}

export function handleGetPublicProduct(_req, res, slug) {
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(buildApiError("INVALID_SLUG", "Product slug must contain lowercase letters, numbers, or hyphens.", 400)));
    return;
  }
  const product = findPublicProductBySlug(slug);
  if (!product) {
    res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(buildApiError("PRODUCT_NOT_FOUND", `Product '${slug}' was not found.`, 404)));
    return;
  }
  res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(buildApiSuccess(product)));
}

