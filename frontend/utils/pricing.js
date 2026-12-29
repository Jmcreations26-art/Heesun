export function getEffectivePrice(product) {
  const base = Number(product?.price || 0);
  const type = product?.discount_type || "none";
  const val = Number(product?.discount_value || 0);
  if (type === "percent" && val > 0) {
    return Math.max(0, Math.round((base * (100 - Math.min(100, val))) / 100));
  }
  if (type === "flat" && val > 0) {
    return Math.max(0, base - val);
  }
  return base;
}

export function getDiscountBadge(product) {
  const type = product?.discount_type || "none";
  const val = Number(product?.discount_value || 0);
  if (type === "percent" && val > 0) return `${val}% OFF`;
  if (type === "flat" && val > 0) return `Rs ${val} OFF`;
  return "";
}
