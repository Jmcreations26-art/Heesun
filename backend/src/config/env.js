import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(__dirname, "../../..");

function loadDotEnvIfPresent() {
  const envPath = path.join(PROJECT_ROOT, ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^(['"])(.*)\1$/, "$2");
    if (!(key in process.env)) process.env[key] = val;
  }
}
loadDotEnvIfPresent();

export function getEnvConfig() {
  return {
    nodeEnv: process.env.NODE_ENV || "development",
    host: process.env.HOST || "127.0.0.1",
    port: Number(process.env.PORT) || 8080,
    allowedOrigins: (process.env.ALLOWED_ORIGIN || "http://127.0.0.1:8080,http://localhost:8080").split(",").map((s) => s.trim()).filter(Boolean),
    apiTimeoutMs: Number(process.env.API_TIMEOUT_MS) || 8000,
    hasDatabaseUrl: Boolean(process.env.DATABASE_URL),
    supabaseUrl: process.env.SUPABASE_URL || "",
    supabasePublishableKey: process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || ""
  };
}
