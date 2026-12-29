/**
 * Live Supabase E2E Verification (Signup / Anonymous Isolation / Products Read).
 * Run manually in a networked environment:
 *   node --test backend/tests/supabase.e2e.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import { getEnvConfig } from "../src/config/env.js";

const cfg = getEnvConfig();
const hasLiveConfig = Boolean(
  cfg.supabaseUrl &&
    cfg.supabasePublishableKey &&
    !cfg.supabaseUrl.includes("YOUR_PROJECT_REF")
);

test(
  "Live Supabase: anonymous signup + products read + 2-user cart isolation",
  { skip: !hasLiveConfig || process.env.RUN_LIVE_SUPABASE_E2E !== "1" },
  async () => {
    const headers = {
      apikey: cfg.supabasePublishableKey,
      "Content-Type": "application/json"
    };

    // 1. Public active products read
    const prodRes = await fetch(
      `${cfg.supabaseUrl}/rest/v1/products?select=id,name,variant,price&active=eq.true`,
      { headers }
    );
    assert.equal(prodRes.status, 200);
    const products = await prodRes.json();
    assert.ok(Array.isArray(products) && products.length > 0);

    // 2. Two independent anonymous sessions (User A & User B)
    const signAnon = async () => {
      const r = await fetch(`${cfg.supabaseUrl}/auth/v1/signup`, {
        method: "POST",
        headers,
        body: JSON.stringify({})
      });
      assert.equal(r.status, 200);
      return r.json();
    };

    const userA = await signAnon();
    const userB = await signAnon();
    assert.notEqual(userA.user.id, userB.user.id);

    // 3. User A adds item to cart
    const addRes = await fetch(`${cfg.supabaseUrl}/rest/v1/cart_items`, {
      method: "POST",
      headers: {
        ...headers,
        Authorization: `Bearer ${userA.access_token}`,
        Prefer: "return=representation"
      },
      body: JSON.stringify({
        user_id: userA.user.id,
        product_id: products[0].id,
        quantity: 1
      })
    });
    assert.equal(addRes.status, 201);

    // 4. User B queries cart_items and MUST see an empty array (RLS isolation)
    const cartBRes = await fetch(
      `${cfg.supabaseUrl}/rest/v1/cart_items?select=id`,
      {
        headers: {
          ...headers,
          Authorization: `Bearer ${userB.access_token}`
        }
      }
    );
    assert.equal(cartBRes.status, 200);
    const cartB = await cartBRes.json();
    assert.equal(cartB.length, 0);
  }
);
