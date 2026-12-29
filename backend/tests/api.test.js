import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createAppServer } from "../src/app.js";
import { PROJECT_ROOT } from "../src/config/env.js";
import { PRIVATE_FORBIDDEN_FIELDS } from "../../shared/contracts.js";

process.env.NODE_ENV = "test";

async function withServer(fn) {
  const server = createAppServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("GET /api/health returns healthy status and production security headers", async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.equal(res.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
    assert.ok(res.headers.get("content-security-policy"));

    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.data.status, "healthy");
  });
});

test("GET /api/public/products returns only sanitized public product data", async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/public/products`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.data.length, 3);
    for (const product of body.data) {
      assert.ok(product.id && product.slug && product.name);
      for (const forbidden of PRIVATE_FORBIDDEN_FIELDS) {
        assert.equal(Object.prototype.hasOwnProperty.call(product, forbidden), false);
      }
    }
  });
});

test("GET /api/public/products/:slug returns single product or 404/400", async () => {
  await withServer(async (baseUrl) => {
    const okRes = await fetch(`${baseUrl}/api/public/products/oil`);
    assert.equal(okRes.status, 200);
    assert.equal((await okRes.json()).data.slug, "oil");
    assert.equal((await fetch(`${baseUrl}/api/public/products/unknown-item`)).status, 404);
    assert.equal((await fetch(`${baseUrl}/api/public/products/INVALID_SLUG!`)).status, 400);
  });
});

test("GET /api/public/supabase-config never leaks secret or service_role keys", async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/public/supabase-config`);
    assert.equal(res.status, 200);
    const text = await res.text();
    const body = JSON.parse(text);
    assert.equal(body.ok, true);
    assert.ok("url" in body.data);
    assert.ok("publishableKey" in body.data);
    assert.equal("secretKey" in body.data, false);
    assert.equal("serviceRoleKey" in body.data, false);
    assert.equal(text.includes("sb_secret_"), false);
  });
});

test("All public, commerce, and admin HTML pages serve with HTTP 200 and asset caching works", async () => {
  await withServer(async (baseUrl) => {
    const routes = [
      "/",
      "/products.html",
      "/cart.html",
      "/checkout.html",
      "/profile.html",
      "/auth.html",
      "/product.html",
      "/ingredients.html",
      "/story.html",
      "/builder.html",
      "/admin",
      "/admin/index.html",
      "/admin/products.html",
      "/admin/discounts.html",
      "/admin/orders.html",
      "/admin/inventory.html",
      "/admin/customers.html",
      "/admin/analytics.html",
      "/admin/audit.html"
    ];
    for (const route of routes) {
      const res = await fetch(`${baseUrl}${route}`);
      assert.equal(res.status, 200, `Expected 200 for ${route}`);
    }

    const assetRes = await fetch(`${baseUrl}/assets/logo.png`);
    assert.equal(assetRes.status, 200);
    assert.match(assetRes.headers.get("cache-control") || "", /max-age=604800/);
  });
});

test("Legacy temporary admin login endpoint is disabled (F-01)", async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/admin/temp-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@heesun.in", password: "HeeSun@2026" })
    });
    assert.equal(res.status, 404);
  });
});

test("Security static checks: RLS enabled in SQL schemas and no service_role key in frontend/", () => {
  const sqlDir = path.join(PROJECT_ROOT, "supabase");
  const sqlFiles = fs.readdirSync(sqlDir).filter((f) => f.endsWith(".sql"));
  const combinedSql = sqlFiles.map((f) => fs.readFileSync(path.join(sqlDir, f), "utf8")).join("\n");

  for (const tbl of [
    "public.products",
    "public.cart_items",
    "public.orders",
    "public.order_items",
    "public.profiles",
    "public.product_costs",
    "public.product_details",
    "public.product_media",
    "public.discounts",
    "public.order_status_history",
    "public.stock_movements",
    "public.audit_log",
    "public.events",
    "public.settings"
  ]) {
    assert.ok(
      combinedSql.includes(`alter table ${tbl} enable row level security`),
      `Missing RLS on ${tbl}`
    );
  }

  const frontendDir = path.join(PROJECT_ROOT, "frontend");
  const scanDir = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) scanDir(full);
      else if (/\.(html|js)$/i.test(entry.name)) {
        const content = fs.readFileSync(full, "utf8");
        assert.equal(content.includes("sb_secret_"), false, `Secret key found in ${full}`);
      }
    }
  };
  scanDir(frontendDir);
});
