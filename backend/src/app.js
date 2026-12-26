import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { getEnvConfig, PROJECT_ROOT } from "./config/env.js";
import { handleHealth } from "./controllers/healthController.js";
import { handleGetPublicProduct, handleListPublicProducts } from "./controllers/publicProductsController.js";
import { handleTempAdminLogin, handleTempAdminLogout, handleTempAdminSession } from "./controllers/tempAdminAuthController.js";
import { buildApiError } from "../../shared/contracts.js";

const FRONTEND_ROOT = path.join(PROJECT_ROOT, "frontend");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4"
};

function applyHeaders(req, res, cfg) {
  const origin = req.headers.origin;
  if (origin && cfg.allowedOrigins.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("X-Content-Type-Options", "nosniff");
}

function serveStaticFile(req, res, urlPath) {
  let cleanPath = urlPath === "/" ? "/index.html" : urlPath;
  if (cleanPath === "/admin" || cleanPath === "/admin/") {
    cleanPath = "/admin/index.html";
  }
  const resolved = path.resolve(FRONTEND_ROOT, "." + cleanPath);
  if (!resolved.startsWith(FRONTEND_ROOT)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not Found");
    return;
  }

  const ext = path.extname(resolved).toLowerCase();
  const mime = MIME_TYPES[ext] || "application/octet-stream";
  const stat = fs.statSync(resolved);

  const range = req.headers.range;
  if (range && ext === ".mp4") {
    const [startStr, endStr] = range.replace(/bytes=/, "").split("-");
    const start = parseInt(startStr, 10);
    const end = endStr ? parseInt(endStr, 10) : stat.size - 1;
    res.writeHead(206, {
      "Content-Range": `bytes ${start}-${end}/${stat.size}`,
      "Accept-Ranges": "bytes",
      "Content-Length": end - start + 1,
      "Content-Type": mime
    });
    fs.createReadStream(resolved, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, { "Content-Type": mime, "Content-Length": stat.size });
  fs.createReadStream(resolved).pipe(res);
}

export function createAppServer() {
  const cfg = getEnvConfig();

  return http.createServer(async (req, res) => {
    try {
      applyHeaders(req, res, cfg);

      if (req.method === "OPTIONS") {
        res.writeHead(204);
        res.end();
        return;
      }

      const parsed = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
      const pathname = decodeURIComponent(parsed.pathname);

      if (cfg.nodeEnv !== "test") {
        console.log(`[${new Date().toISOString()}] ${req.method} ${pathname}`);
      }

      if (req.method === "GET" && pathname === "/api/health") {
        handleHealth(req, res);
        return;
      }

      if (req.method === "GET" && pathname === "/api/public/products") {
        handleListPublicProducts(req, res);
        return;
      }

      if (req.method === "GET" && pathname.startsWith("/api/public/products/")) {
        const slug = pathname.slice("/api/public/products/".length);
        handleGetPublicProduct(req, res, slug);
        return;
      }

      // TEMPORARY Admin Auth Routes (safe to delete in Stage 2)
      if (req.method === "POST" && pathname === "/api/admin/temp-login") {
        await handleTempAdminLogin(req, res);
        return;
      }
      if (req.method === "GET" && pathname === "/api/admin/temp-session") {
        handleTempAdminSession(req, res);
        return;
      }
      if (req.method === "POST" && pathname === "/api/admin/temp-logout") {
        handleTempAdminLogout(req, res);
        return;
      }

      if (pathname.startsWith("/api/") && !pathname.endsWith(".js")) {
        const err = buildApiError("NOT_FOUND", `Route '${pathname}' does not exist.`, 404);
        res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify(err));
        return;
      }

      if (req.method === "GET") {
        serveStaticFile(req, res, pathname);
        return;
      }

      res.writeHead(405, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(buildApiError("METHOD_NOT_ALLOWED", "Method not allowed.", 405)));
    } catch {
      const err = buildApiError("INTERNAL_ERROR", "An unexpected server error occurred.", 500);
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(err));
    }
  });
}

