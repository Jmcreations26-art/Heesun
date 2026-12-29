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

let serverConfig = {};
if (typeof fetch === "function") {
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
    // Fall back to runtime override or placeholders when served without backend.
  }
}

export const SUPABASE_URL =
  runtimeOverride.url || serverConfig.url || "https://YOUR_PROJECT_REF.supabase.co";

export const SUPABASE_PUBLISHABLE_KEY =
  runtimeOverride.publishableKey ||
  serverConfig.publishableKey ||
  "YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY";
