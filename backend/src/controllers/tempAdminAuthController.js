/**
 * TEMPORARY Admin Auth Controller (Client UI/UX Review Only)
 * Safe to delete once Stage 2 database-backed AdminUsers auth is implemented.
 */
import crypto from "node:crypto";
import { buildApiError, buildApiSuccess } from "../../../shared/contracts.js";

const COOKIE_NAME = "heesun_temp_admin";
const activeSessions = new Map();

function getTempCredentials() {
  return {
    email: process.env.TEMP_ADMIN_EMAIL || "admin@heesun.in",
    password: process.env.TEMP_ADMIN_PASSWORD || "HeeSun@2026"
  };
}

function parseCookies(req) {
  const raw = req.headers.cookie || "";
  const out = {};
  for (const part of raw.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 16 * 1024) reject(new Error("BODY_TOO_LARGE"));
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("INVALID_JSON"));
      }
    });
    req.on("error", reject);
  });
}

export async function handleTempAdminLogin(req, res) {
  try {
    const { email, password } = await readJsonBody(req);
    const creds = getTempCredentials();

    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
      res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(buildApiError("INVALID_INPUT", "Email and password are required.", 400)));
      return;
    }

    if (email.trim() !== creds.email || password !== creds.password) {
      res.writeHead(401, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(buildApiError("INVALID_CREDENTIALS", "Invalid admin credentials.", 401)));
      return;
    }

    const token = crypto.randomBytes(24).toString("hex");
    activeSessions.set(token, { email: creds.email, createdAt: Date.now() });

    res.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Set-Cookie": `${COOKIE_NAME}=${token}; HttpOnly; SameSite=Lax; Path=/`
    });
    res.end(JSON.stringify(buildApiSuccess({ authenticated: true, email: creds.email })));
  } catch (err) {
    const code = err?.message === "INVALID_JSON" ? 400 : 500;
    res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(buildApiError("AUTH_ERROR", "Unable to process login request.", code)));
  }
}

export function handleTempAdminSession(req, res) {
  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  const session = token ? activeSessions.get(token) : null;

  if (!session) {
    res.writeHead(401, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(buildApiError("UNAUTHORIZED", "Not signed in.", 401)));
    return;
  }

  res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(buildApiSuccess({ authenticated: true, email: session.email })));
}

export function handleTempAdminLogout(req, res) {
  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  if (token) activeSessions.delete(token);

  res.writeHead(200, {
    "Content-Type": "application/json; charset=utf-8",
    "Set-Cookie": `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`
  });
  res.end(JSON.stringify(buildApiSuccess({ authenticated: false })));
}
