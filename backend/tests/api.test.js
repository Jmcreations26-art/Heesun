import test from "node:test";
import assert from "node:assert/strict";
import { createAppServer } from "../src/app.js";
import { PRIVATE_FORBIDDEN_FIELDS } from "../../shared/contracts.js";

process.env.NODE_ENV = "test";

async function withServer(fn) {
  const server = createAppServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try { await fn(baseUrl); } finally { await new Promise((resolve) => server.close(resolve)); }
}

test("GET /api/health returns healthy status", async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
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

test("Static public pages inside frontend/ serve with HTTP 200", async () => {
  await withServer(async (baseUrl) => {
    for (const route of ["/", "/product.html", "/ingredients.html", "/story.html", "/builder.html", "/auth.html", "/admin", "/admin/adminApp.js", "/admin/services/adminApiClient.js", "/api/client.js"]) {
      const res = await fetch(`${baseUrl}${route}`);
      assert.equal(res.status, 200, `Expected 200 for ${route}`);
    }
  });
});

test("Temporary admin login, session check, and logout work with HttpOnly cookie", async () => {
  await withServer(async (baseUrl) => {
    // 1. Unauthenticated session returns 401
    const unauth = await fetch(`${baseUrl}/api/admin/temp-session`);
    assert.equal(unauth.status, 401);

    // 2. Wrong password returns 401
    const badLogin = await fetch(`${baseUrl}/api/admin/temp-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@heesun.in", password: "wrong" })
    });
    assert.equal(badLogin.status, 401);

    // 3. Valid credentials return 200 and HttpOnly cookie
    const goodLogin = await fetch(`${baseUrl}/api/admin/temp-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@heesun.in", password: "HeeSun@2026" })
    });
    assert.equal(goodLogin.status, 200);
    const setCookie = goodLogin.headers.get("set-cookie");
    assert.ok(setCookie && setCookie.includes("heesun_temp_admin=") && setCookie.includes("HttpOnly"));
    const cookiePair = setCookie.split(";")[0];

    // 4. Session check succeeds with cookie
    const authed = await fetch(`${baseUrl}/api/admin/temp-session`, {
      headers: { Cookie: cookiePair }
    });
    assert.equal(authed.status, 200);
    assert.equal((await authed.json()).data.authenticated, true);

    // 5. Logout clears session
    const logout = await fetch(`${baseUrl}/api/admin/temp-logout`, {
      method: "POST",
      headers: { Cookie: cookiePair }
    });
    assert.equal(logout.status, 200);

    const afterLogout = await fetch(`${baseUrl}/api/admin/temp-session`, {
      headers: { Cookie: cookiePair }
    });
    assert.equal(afterLogout.status, 401);
  });
});
