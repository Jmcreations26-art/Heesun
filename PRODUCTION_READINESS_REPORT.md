# HEE SUN — Production Readiness & Security Audit Report

**Audit Date:** 2026-12-28  
**Scope:** Static HTML/CSS/JS Frontend (`frontend/`), Node.js Backend (`backend/`), and Supabase PostgreSQL/Auth/Storage Schemas (`supabase/`).  
**Audit Mode:** Strictly read-only inspection (no code, database policies, records, or deployment settings were modified; no secret values exposed; no destructive tests executed).

---

## Executive Summary & Student Checklist Review

Your 16-point student checklist across **Performance**, **Security**, **Real-World Usage & Reliability**, and **Maintenance, Monitoring & Recovery** is **excellent** — it covers the exact real-world failure modes that separate a student demo from a production e-commerce system.

### Current Readiness Score by Category
| Category | Status | Summary |
|---|---|---|
| 1. Authentication & Authorization | **Needs Hardening** | Supabase RBAC (`is_admin()`) is in place, but legacy `temp-login` fallback credentials still exist in `backend/`. |
| 2. Supabase RLS & Database Security | **Strong (Schema) / Unverified Live** | RLS + `auth.uid() = user_id` + `is_admin()` + `SECURITY DEFINER` triggers are well-structured; live cloud state unverified from sandbox. |
| 3. Frontend & API Security | **Needs Hardening** | New pages use `textContent` and `esc()`, and secrets stay in `.env`, but CSP/security headers and CDN version pinning are missing. |
| 4. Performance & Scalability | **Needs Optimization** | Missing secondary DB indexes, no pagination on admin logs/orders, no `Cache-Control`, and large PNG/MP4 assets. |
| 5. Payment & Transaction Reliability | **Incomplete for Online Pay** | Server-side price recomputation & row locking exist, but `idempotency_key` (double-click protection) and Edge Function payment gateway/webhooks are not yet built. |
| 6. Monitoring, Backups & Recovery | **Needs Setup** | `npm test` covers 5 route/API checks, but lacks Supabase signup/payment E2E tests, error alerting, and verified nightly backup/restore drills. |

---

## Section A — Confirmed Findings (Observed Directly in Code & SQL)

### Finding F-01: Legacy Temporary Admin Auth Still Active with Default Credentials
1. **Finding ID:** `F-01`
2. **Category:** 1. Authentication & Authorization (OWASP A07: Identification & Authentication Failures)
3. **Severity:** **High**
4. **Affected File / API:** `backend/src/controllers/tempAdminAuthController.js` (lines 11–16), `backend/src/app.js` (lines 116–127)
5. **Evidence:** `getTempCredentials()` falls back to hardcoded preview credentials (`admin@heesun.in` / `HeeSun@2026`) when `TEMP_ADMIN_EMAIL` / `TEMP_ADMIN_PASSWORD` are unset, and `/api/admin/temp-login` remains mounted on the HTTP server.
6. **Business Impact:** If the Node backend is deployed publicly, anyone could obtain a valid `heesun_temp_admin` cookie using the default preview password.
7. **Recommended Solution:** Remove `tempAdminAuthController.js` and the `/api/admin/temp-*` routes before production deployment now that Supabase Auth + `profiles.role = 'admin'` is implemented.
8. **Testing Procedure:** Send `POST /api/admin/temp-login` and confirm `404 Not Found`.
9. **Retest Result:** Pending fix (read-only audit).

---

### Finding F-02: Missing Duplicate-Transaction Protection (`idempotency_key`) & Online Payment Verification
1. **Finding ID:** `F-02`
2. **Category:** 5. Payment & Transaction Reliability
3. **Severity:** **High**
4. **Affected File / Table / API:** `supabase/orders_schema.sql`, `supabase/admin_realtime_schema.sql` (`place_heesun_order`), `frontend/checkout.html`
5. **Evidence:** `orders` has no `idempotency_key` column/unique constraint, and `place_heesun_order(...)` generates a new `order_number` on every call. Online payment (`UPI / Credit / Debit Card`) currently stops with a placeholder message; no Edge Function payment-order creation or webhook signature verification exists yet.
6. **Business Impact:** A user double-clicking or retrying after a slow network timeout could trigger duplicate COD orders/stock deductions; online payments cannot yet be securely accepted.
7. **Recommended Solution:**
   - Add `idempotency_key text unique` to `public.orders` and pass a client-generated UUID per checkout attempt into `place_heesun_order(...)` (returning the existing order if the same key is replayed).
   - Implement Supabase Edge Functions for payment gateway order creation and server-side webhook HMAC signature verification before marking `payment_status = 'paid'`.
8. **Testing Procedure:** Submit `place_heesun_order` twice with the same `idempotency_key` and confirm only 1 order row and 1 stock deduction occur.
9. **Retest Result:** Pending fix.

---

### Finding F-03: Missing Production Security Headers & Vercel Static Hosting Config
1. **Finding ID:** `F-03`
2. **Category:** 3. Frontend & API Security (OWASP A05: Security Misconfiguration)
3. **Severity:** **Medium**
4. **Affected File / API:** `backend/src/app.js` (lines 25–34), project root (missing `vercel.json`)
5. **Evidence:** `applyHeaders()` sets `X-Content-Type-Options: nosniff` and CORS headers, but omits `Content-Security-Policy`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and `Strict-Transport-Security`. Additionally, `frontend/config/supabase.js` fetches `/api/public/supabase-config`, which will 404 if only `frontend/` is deployed statically on Vercel without a serverless route.
6. **Business Impact:** Increased exposure to clickjacking and injected third-party scripts; static Vercel deployment would fail to load Supabase config.
7. **Recommended Solution:** Add a `vercel.json` defining security headers (`CSP`, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `HSTS`) and either a Vercel `/api/public/supabase-config` serverless function reading Vercel env vars or build-free public config injection.
8. **Testing Procedure:** Inspect HTTP response headers (`curl -I https://yourdomain.com/`) and verify `products.html` loads on Vercel Preview.
9. **Retest Result:** Pending fix.

---

### Finding F-04: Unpinned CDN Dependencies Without Subresource Integrity (SRI)
1. **Finding ID:** `F-04`
2. **Category:** 3. Frontend & API Security / Dependency Vulnerabilities (OWASP A06 & A08)
3. **Severity:** **Medium**
4. **Affected File / API:** `frontend/products.html`, `frontend/cart.html`, `frontend/checkout.html`, `frontend/profile.html`, `frontend/auth.html`, `frontend/admin/*.html`, `frontend/story.html`
5. **Evidence:** Auth/commerce pages import `https://esm.sh/@supabase/supabase-js@2` (floating major version), `admin/index.html` and `admin/analytics.html` load `chart.umd.min.js` without `integrity` SRI hash, and `story.html` loads `https://cdn.tailwindcss.com` (runtime JIT CDN not recommended for production).
6. **Business Impact:** An upstream minor/patch release or compromised CDN script could break checkout/auth or execute untrusted JS in users' browsers. Note: `package.json` itself has zero npm dependencies (zero npm CVE surface).
7. **Recommended Solution:** Pin exact `@supabase/supabase-js@2.x.y` versions, add `integrity="sha384-..." crossorigin="anonymous"` on UMD CDN scripts (like Chart.js), and replace `cdn.tailwindcss.com` in `story.html` with pre-generated CSS.
8. **Testing Procedure:** Load each page with strict CSP and verify console shows zero integrity or script errors.
9. **Retest Result:** Pending fix.

---

### Finding F-05: Missing Secondary Database Indexes & Unpaginated Admin Queries
1. **Finding ID:** `F-05`
2. **Category:** 4. Performance & Scalability
3. **Severity:** **Medium**
4. **Affected File / Table:** `supabase/schema.sql`, `supabase/orders_schema.sql`, `supabase/admin_schema.sql`, `frontend/admin/*.html`
5. **Evidence:** Indexes exist on `cart_items(user_id)`, `orders(user_id)`, `order_items(order_id)`, and `audit_log(created_at desc)`. However, there are no indexes on `orders(created_at desc)`, `orders(order_status)`, `stock_movements(product_id, created_at desc)`, or `events(event_type, created_at)`. Admin pages (`orders.html`, `analytics.html`, `customers.html`) fetch full tables without `.range(from, to)` pagination.
6. **Business Impact:** As orders and events grow past a few thousand rows, admin dashboards and analytics will slow down due to sequential scans and large JSON payloads.
7. **Recommended Solution:** Add composite indexes on `orders(created_at desc)`, `orders(order_status, created_at desc)`, `stock_movements(product_id, created_at desc)`, and `events(event_type, created_at desc)`, and paginate admin lists (`limit 50` + Next/Prev).
8. **Testing Procedure:** Run `EXPLAIN ANALYZE` on dashboard/analytics queries in Supabase SQL Editor and verify Index Scan usage.
9. **Retest Result:** Pending fix.

---

### Finding F-06: Large Uncompressed Assets & Missing Static `Cache-Control` Headers
1. **Finding ID:** `F-06`
2. **Category:** 4. Performance & Scalability
3. **Severity:** **Medium**
4. **Affected File / API:** `backend/src/app.js` (`serveStaticFile`), `frontend/assets/`
5. **Evidence:** `frontend/assets/` contains `hee-sun-hair-oil.mp4` (`17,430 KB`), `hee-sun-shikakai-powder.mp4` (`12,822 KB`), `hee-sun-shikakai-shampoo.mp4` (`9,716 KB`), and PNGs up to `496.9 KB` (`pouch-transparent.png`, `shikakai-powder.png`, `vessel-powder-open.png`, `ing-arapu.png`). `serveStaticFile()` in `backend/src/app.js` sends no `Cache-Control` headers.
6. **Business Impact:** Slow mobile page loads and higher Supabase/Vercel bandwidth egress.
7. **Recommended Solution:** Convert large PNGs to WebP (`< 120 KB`), compress MP4 videos (`<= 5–8 MB`), and configure immutable/long-lived `Cache-Control` headers for `/assets/*`.
8. **Testing Procedure:** Run Lighthouse Mobile audit and inspect Network tab `Cache-Control` & transfer sizes.
9. **Retest Result:** Pending fix.

---

### Finding F-07: Missing API Rate Limiting, External Timeouts & Retry Backoff
1. **Finding ID:** `F-07`
2. **Category:** 3. Frontend & API Security / 5. Reliability
3. **Severity:** **Medium**
4. **Affected File / API:** `backend/src/app.js`, `frontend/products.html`, `frontend/cart.html`, `frontend/checkout.html`
5. **Evidence:** `backend/src/app.js` has no per-IP rate limiting on `/api/*`. Frontend Supabase `fetch`/RPC calls do not wrap requests in an `AbortController` timeout or exponential-backoff retry for transient `502/503/429` errors.
6. **Business Impact:** Vulnerable to brute-force/bot floods on Node endpoints; slow networks can leave buttons hanging without clear timeout recovery.
7. **Recommended Solution:** Add host/WAF rate limiting (Cloudflare/Vercel) and a small `withRetryAndTimeout()` helper for idempotent reads (`GET` queries) in frontend modules.
8. **Testing Procedure:** Simulate network offline/throttling in Chrome DevTools and verify graceful timeout + retry behavior.
9. **Retest Result:** Pending fix.

---

### Finding F-08: Insufficient Automated Tests for Auth, RLS Isolation & Checkout Flows
1. **Finding ID:** `F-08`
2. **Category:** 6. Monitoring, Backups & Recovery
3. **Severity:** **Medium**
4. **Affected File / API:** `backend/tests/api.test.js`
5. **Evidence:** `npm test` runs 5 tests covering `/api/health`, `/api/public/products`, static HTTP 200 routes, and temp admin login. There are no automated tests covering Supabase user signup, anonymous cart isolation (User A vs User B), `place_heesun_order` stock checks, or `is_admin()` enforcement.
6. **Business Impact:** Future SQL or JS edits could accidentally regress RLS isolation or checkout calculations without CI catching them.
7. **Recommended Solution:** Add automated integration tests (against a staging Supabase project or local Supabase CLI) verifying 2-user RLS isolation, non-admin rejection on `/admin/*` tables, and checkout totals.
8. **Testing Procedure:** Run `npm test` and staging E2E suite in CI before every production deploy.
9. **Retest Result:** Pending fix.

---

### Verified Strong Controls (Confirmed Safe)
- **RLS Isolation (`supabase/*.sql`):** `cart_items`, `orders`, `order_items`, `profiles`, `product_costs`, `audit_log`, `stock_movements`, and `storage.objects` all enforce `auth.uid() = user_id` or `public.is_admin()`.
- **Server-Side Pricing (`place_heesun_order`):** Recomputes unit prices, discounts, and totals inside PostgreSQL with `FOR UPDATE` row locks; browser totals are display-only.
- **No Secret Key Exposure:** `SUPABASE_SECRET_KEY` stays in `.env` (gitignored); `/api/public/supabase-config` exposes only `url` and `publishableKey`.
- **XSS Prevention:** All new customer pages (`products.html`, `cart.html`, `checkout.html`, `profile.html`) build DOM nodes via `document.createElement` + `textContent`; all admin pages escape output via `esc()`.

---

## Section B — Potential Risks & Unverified Assumptions (Require Live Verification)

Because this audit was read-only without live network access to your Supabase/Vercel dashboards:
1. **Live SQL Migration Sync:** Unverified whether `supabase/admin_schema.sql` and `supabase/storage_policy.sql` have both been executed in your cloud Supabase SQL Editor.
2. **Supabase Auth Abuse Protections:** Unverified whether **CAPTCHA (Turnstile/hCaptcha)** and **Auth Rate Limits** are enabled in Supabase Dashboard → Authentication → Attack Protection (important when Anonymous Sign-Ins are enabled to prevent bot-created anonymous user spam).
3. **Database Backups & PITR:** Supabase Free tier does **not** include automated daily backups or Point-in-Time Recovery (PITR); Pro tier is required for automated nightly backups and tested restore drills.
4. **Error Alerting & Background Email:** No Sentry/Logflare alerting or Edge Function transactional email (e.g. Resend/Postmark on order confirmation) is configured yet.
5. **One-Command Rollback:** Deploying via Vercel provides instant 1-click/CLI rollback (`vercel rollback`) for frontend, but SQL schema migrations in `supabase/` require explicit down-migration discipline.
