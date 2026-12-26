export const PUBLIC_PRODUCT_FIELDS = Object.freeze([
  "id",
  "slug",
  "name",
  "category",
  "shortDescription",
  "highlightedIngredients",
  "secretBlendNote",
  "media"
]);

export const PRIVATE_FORBIDDEN_FIELDS = Object.freeze([
  "ingredientCosts",
  "manufacturingCost",
  "supplierDetails",
  "internalFormulation",
  "profitMargin",
  "adminCredentials",
  "salesIntegrationCredentials"
]);

export function sanitizePublicProduct(record) {
  const clean = {};
  for (const key of PUBLIC_PRODUCT_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(record, key)) {
      clean[key] = record[key];
    }
  }
  return clean;
}

export function buildApiSuccess(data, meta = {}) {
  return { ok: true, data, meta: { timestamp: new Date().toISOString(), ...meta } };
}

export function buildApiError(code, message, status = 400) {
  return { ok: false, error: { code, message, status }, meta: { timestamp: new Date().toISOString() } };
}

