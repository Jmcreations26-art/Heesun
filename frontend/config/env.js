export function getFrontendConfig() {
  const override = (typeof window !== "undefined" && window.__HEESUN_CONFIG__) || {};
  return { apiBaseUrl: override.apiBaseUrl || "/api", timeoutMs: Number(override.timeoutMs) || 8000 };
}

