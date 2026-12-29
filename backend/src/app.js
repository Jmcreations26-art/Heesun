import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { getEnvConfig, PROJECT_ROOT } from "./config/env.js";
import { handleHealth, recordRequestMetric } from "./controllers/healthController.js";
import { handleGetPublicProduct, handleListPublicProducts } from "./controllers/publicProductsController.js";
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
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self' 'unsafe-inline' https://esm.sh https://cdn.jsdelivr.net https://cdn.tailwindcss.com https://checkout.razorpay.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https://*.supabase.co https://*.razorpay.com; media-src 'self' blob: https://*.supabase.co; frame-src https://api.razorpay.com https://checkout.razorpay.com; connect-src 'self' https://esm.sh https://*.supabase.co wss://*.supabase.co https://api.razorpay.com https://lumberjack.razorpay.com; frame-ancestors 'none';"
  );
}

const apiRateMap = new Map();
function isRateLimited(req, cfg) {
  if (cfg.nodeEnv === "test") return false;
  const ip = req.socket?.remoteAddress || "unknown";
  const now = Date.now();
  const windowMs = 60_000;
  const entry = apiRateMap.get(ip) || { count: 0, resetAt: now + windowMs };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + windowMs;
  }
  entry.count += 1;
  apiRateMap.set(ip, entry);
  return entry.count > 120;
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

  const cacheHeader = cleanPath.startsWith("/assets/")
    ? "public, max-age=604800"
    : "no-cache";
  res.writeHead(200, { "Content-Type": mime, "Content-Length": stat.size, "Cache-Control": cacheHeader });
  fs.createReadStream(resolved).pipe(res);
}

export function createAppServer() {
  const cfg = getEnvConfig();

  return http.createServer(async (req, res) => {
    res.on("finish", () => recordRequestMetric(res.statusCode));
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

      if (req.method === "GET" && pathname === "/api/public/supabase-config") {
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({
          ok: true,
          data: {
            url: cfg.supabaseUrl,
            publishableKey: cfg.supabasePublishableKey
          }
        }));
        return;
      }

      if (req.method === "POST" && pathname === "/api/public/send-enquiry") {
        let raw = "";
        req.on("data", (c) => {
          raw += c;
          if (raw.length > 16 * 1024) raw = "";
        });
        req.on("end", async () => {
          try {
            const b = JSON.parse(raw || "{}");
            const name = String(b.name || "").trim();
            const phone = String(b.phone || "").trim();
            const email = String(b.email || "").trim();
            const message = String(b.message || "").trim();
            if (name.length < 2 || !/^[0-9+\-\s()]{7,20}$/.test(phone) || !email.includes("@") || message.length < 10) {
              res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
              res.end(JSON.stringify(buildApiError("INVALID_INPUT", "Invalid enquiry fields.", 400)));
              return;
            }

            const resendKey = process.env.RESEND_API_KEY || "";
            if (!resendKey) {
              res.writeHead(501, { "Content-Type": "application/json; charset=utf-8" });
              res.end(JSON.stringify(buildApiError("NOT_CONFIGURED", "RESEND_API_KEY not set in .env.", 501)));
              return;
            }

            const fromEmail = process.env.RESEND_FROM_EMAIL || "HEE SUN <onboarding@resend.dev>";
            const toEmail = process.env.OWNER_ENQUIRY_EMAIL || "swelee45@gmail.com";

            const ac = new AbortController();
            const timer = setTimeout(() => ac.abort(), 8000);
            const mailRes = await fetch("https://api.resend.com/emails", {
              method: "POST",
              signal: ac.signal,
              headers: {
                Authorization: `Bearer ${resendKey}`,
                "Content-Type": "application/json"
              },
              body: JSON.stringify({
                from: fromEmail,
                to: [toEmail],
                reply_to: email,
                subject: `New HEE SUN Enquiry from ${name}`,
                text: `Name: ${name}\nPhone: ${phone}\nEmail: ${email}\n\nMessage:\n${message}`
              })
            });
            clearTimeout(timer);

            if (!mailRes.ok) {
              const errTxt = await mailRes.text();
              res.writeHead(502, { "Content-Type": "application/json; charset=utf-8" });
              res.end(JSON.stringify(buildApiError("EMAIL_FAILED", errTxt, 502)));
              return;
            }

            res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify({ ok: true, emailSent: true }));
          } catch {
            res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify(buildApiError("INTERNAL_ERROR", "Unable to send enquiry.", 500)));
          }
        });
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

      if (pathname.startsWith("/api/") && !pathname.endsWith(".js") && isRateLimited(req, cfg)) {
        res.setHeader("Retry-After", "60");
        res.writeHead(429, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify(buildApiError("RATE_LIMITED", "Too many requests. Please try again shortly.", 429)));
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

