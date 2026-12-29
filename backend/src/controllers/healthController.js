import { buildApiSuccess } from "../../../shared/contracts.js";
import { getEnvConfig } from "../config/env.js";

const metrics = {
  totalRequests: 0,
  errorCount5xx: 0
};

export function recordRequestMetric(statusCode) {
  metrics.totalRequests += 1;
  if (statusCode >= 500) {
    metrics.errorCount5xx += 1;
  }
}

export function handleHealth(_req, res) {
  const cfg = getEnvConfig();
  const errorRatePercent =
    metrics.totalRequests > 0
      ? Number(((metrics.errorCount5xx / metrics.totalRequests) * 100).toFixed(2))
      : 0;
  const alertStatus = errorRatePercent >= 5 ? "elevated" : "ok";

  const payload = buildApiSuccess({
    status: "healthy",
    service: "hee-sun-api",
    environment: cfg.nodeEnv,
    uptimeSeconds: Math.round(process.uptime()),
    databaseConnected: cfg.hasDatabaseUrl,
    monitoring: {
      totalRequests: metrics.totalRequests,
      errorCount5xx: metrics.errorCount5xx,
      errorRatePercent,
      alertStatus
    }
  });
  res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}
