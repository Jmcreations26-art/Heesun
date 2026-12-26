import { getFrontendConfig } from "../config/env.js";

export async function apiRequest(path, options = {}) {
  const { apiBaseUrl, timeoutMs } = getFrontendConfig();
  const url = `${apiBaseUrl.replace(/\/$/, "")}${path.startsWith("/") ? path : `/${path}`}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      headers: { Accept: "application/json", ...(options.body ? { "Content-Type": "application/json" } : {}), ...(options.headers || {}) },
      signal: controller.signal
    });
    const payload = await res.json().catch(() => null);
    if (!res.ok || !payload || payload.ok === false) {
      return { ok: false, error: payload?.error || { code: "HTTP_ERROR", message: `Request failed (${res.status})`, status: res.status } };
    }
    return payload;
  } catch (err) {
    const isTimeout = err && err.name === "AbortError";
    return { ok: false, error: { code: isTimeout ? "REQUEST_TIMEOUT" : "NETWORK_ERROR", message: isTimeout ? "Request timed out." : "Unable to reach backend API.", status: isTimeout ? 408 : 503 } };
  } finally {
    clearTimeout(timer);
  }
}

export function getHealth() { return apiRequest("/health"); }
export function getPublicProducts() { return apiRequest("/public/products"); }
export function getPublicProductBySlug(slug) {
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    return Promise.resolve({ ok: false, error: { code: "INVALID_SLUG", message: "Invalid product identifier.", status: 400 } });
  }
  return apiRequest(`/public/products/${encodeURIComponent(slug)}`);
}

