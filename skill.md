---
name: ecommerce-supabase-extend
description: Extend an existing plain-HTML e-commerce site with Supabase-backed products, per-user cart, and RLS — without breaking working pages or touching the admin portal.
version: 1.0.0
tags: [ecommerce, supabase, html, vanilla-js, rls, cart, migration, non-destructive]
---

# Skill: Extend Existing E-commerce Site with Supabase

## When to use this skill
Use when the user has a working client-side e-commerce site (plain HTML)
and wants to ADD:
- A products listing page backed by Supabase
- A per-user cart stored in Supabase (not localStorage)
- Secure RLS policies
without breaking existing working pages or modifying the admin portal.

Do NOT use this skill for greenfield projects or framework rewrites.

## Non-negotiable rules
1. NEVER modify existing working files unless the plan justifies it and the user approves.
2. NEVER use localStorage for cart data.
3. NEVER trust client-side prices at checkout — structure for server-side recalculation.
4. NEVER introduce React, Next.js, or build tooling. Plain HTML + ES modules via CDN only.
5. NEVER touch the admin-side portal.
6. ALWAYS enable RLS on every Supabase table and write explicit policies.
7. ALWAYS plan before coding. Stop after each phase for user review.

## Required workflow

### Phase 0 — Inspect & Plan (no code)
- List all existing HTML files and their purpose.
- Identify navigation entry points where new pages will be linked.
- Identify any existing JS/CSS that new pages must remain compatible with.
- Return `implementation_plan.md` describing:
  - Files to create (new only)
  - Files to touch (ideally none; justify any)
  - Rollback strategy
- STOP and wait for user approval.

### Phase 1 — Database schema
Create `supabase/schema.sql` containing:
- `products` table: id, name, variant, price, stock, image_url, active, created_at
- `cart_items` table: id, user_id → auth.users, product_id → products, quantity,
  created_at, UNIQUE(user_id, product_id)
- `alter table ... enable row level security` on both tables
- Policies:
  - products: SELECT for anon+authenticated where active = true; no public writes
  - cart_items: SELECT/INSERT/UPDATE/DELETE only where auth.uid() = user_id
- Seed data provided by the user
- STOP for review.

### Phase 2 — products.html
- New file only.
- Import Supabase JS SDK via `https://esm.sh/@supabase/supabase-js@2`.
- On load: `supabase.auth.getUser()`; if none, `signInAnonymously()`.
- Fetch active products, render cards with name, variant, price, stock state.
- "Add to cart" button: upsert into `cart_items` for current user
  (increment quantity if row exists, else insert).
- Header shows cart count from `cart_items` for this user.
- Responsive, accessible (semantic HTML, button labels, focus states).
- STOP for review.

### Phase 3 — cart.html
- New file only.
- Read current user's `cart_items` joined with `products`.
- Show line items, quantity +/- controls, remove button.
- Subtotal shown for display only (checkout will recalculate server-side).
- Every change persists to Supabase immediately.
- Empty state message when cart has no rows.
- STOP for review.

### Phase 4 — Verify
- Anonymous sign-in succeeds.
- products.html lists seeded products.
- Add to cart creates/updates row in Supabase.
- cart.html shows correct items for that user.
- A second anonymous session sees an empty cart (per-user isolation proven).
- Existing pages still load and function unchanged.

## Supabase conventions
- anon key is public by design; security comes from RLS, not key hiding.
- Use `maybeSingle()` when checking for an existing cart row.
- Rely on UNIQUE(user_id, product_id) to prevent duplicate cart rows.
- Do not decrement stock on add-to-cart; reserve stock at order placement.
- Checkout will require an Edge Function that recalculates totals and
  verifies payment signatures server-side.

## Output format per phase
For each phase return:
1. `implementation_plan.md` update (what changed, why)
2. Files created/modified (full content)
3. Manual test steps
4. Rollback instructions
5. STOP marker: "Phase N complete. Awaiting approval to proceed."

## Anti-patterns to reject
- Editing existing HTML pages to "integrate" new features
- Storing cart in localStorage or cookies
- Disabling RLS "for speed"
- Putting payment secret keys in frontend
- Calculating order totals in the browser
- Introducing a framework or bundler
- Auto-approving own plan without user review

## Success criteria
- Zero existing pages broken.
- Admin portal untouched.
- New pages work end-to-end with anonymous auth.
- RLS verified: user A cannot read or modify user B's cart.
- Cart survives page reload because it lives in Supabase.