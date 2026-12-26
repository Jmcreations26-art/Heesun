import { buildApiSuccess } from "../../../shared/contracts.js";
import { getEnvConfig } from "../config/env.js";

export function handleHealth(_req, res) {
  const cfg = getEnvConfig();
  const payload = buildApiSuccess({
    status: "healthy",
    service: "hee-sun-api",
    environment: cfg.nodeEnv,
    uptimeSeconds: Math.round(process.uptime()),
    databaseConnected: cfg.hasDatabaseUrl
  });
  res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

