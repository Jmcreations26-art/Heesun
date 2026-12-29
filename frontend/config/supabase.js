/**
 * Public Supabase client configuration for plain-HTML frontend pages.
 *
 * SECURITY:
 * - Only loads SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY (anon/publishable key).
 * - NEVER exposes SUPABASE_SECRET_KEY / service_role key to the browser.
 * - Security is enforced on the server by PostgreSQL Row Level Security (RLS).
 */
const runtimeOverride =
  (typeof window !== "undefined" && window.__HEESUN_SUPABASE__) || {};

const isLocalDev =
  typeof window !== "undefined" &&
  (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");

let serverConfig = {};
if (isLocalDev && typeof fetch === "function") {
  try {
    const res = await fetch("/api/public/supabase-config", {
      headers: { Accept: "application/json" }
    });
    if (res.ok) {
      const payload = await res.json();
      if (payload?.ok && payload.data) {
        serverConfig = payload.data;
      }
    }
  } catch {
    // Fall back to runtime override or public config when served without backend.
  }
}

export const SUPABASE_URL =
  runtimeOverride.url || serverConfig.url || "https://cfrpuusiaywcfvpqwkdl.supabase.co";

export const SUPABASE_PUBLISHABLE_KEY =
  runtimeOverride.publishableKey ||
  serverConfig.publishableKey ||
  "sb_publishable_0JWpzSSU6Bt3Euh2Sjg2pA_gWKMK-ub";
