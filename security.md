# SECURITY.md

Security rules for the Heesun e-commerce site (plain HTML client + Supabase backend).

**Rule of thumb:** The frontend is untrusted. Every check it does can be bypassed.
All real security decisions happen on the server (Supabase RLS + Edge Functions).

---

## 1. Frontend Security

### 1.1 HTTPS everywhere
- Serve all pages over HTTPS only. No mixed content (no `http://` scripts, images, or API calls).
- Set HSTS: `Strict-Transport-Security: max-age=31536000; includeSubDomains`.
- Redirect all `http://` → `https://` at the host level (Netlify/Vercel/Cloudflare).
- Never disable certificate checks "to make it work."

### 1.2 Input validation and sanitization
- Validate on the client for **UX only** (instant feedback) — never as the security boundary.
- Validate again on the server (RLS constraints, CHECK constraints, Edge Function validation).
- Never inject user input into `innerHTML`. Use `textContent` or DOM APIs.
- If HTML must be rendered, sanitize with a vetted library (e.g. DOMPurify).
- Reject unexpected types/sizes early (e.g. quantity must be a positive integer ≤ stock).

### 1.3 Never store sensitive data in the browser
- ❌ No passwords, tokens, payment details, or PII in localStorage/sessionStorage.
- ❌ No cart data in localStorage (cart lives in Supabase `cart_items`).
- ✅ Session tokens are managed by the Supabase client (in memory / secure storage) — do not copy them elsewhere.
- Clear any cached user data on logout.

### 1.4 CSRF protection
- Supabase uses JWT in the `Authorization` header (not cookies), so classic cookie-based CSRF does not apply to API calls.
- If you add cookie-based sessions later, use `SameSite=Lax/Strict` + CSRF tokens.
- For state-changing Edge Functions, require a valid JWT and verify `auth.uid()`.

### 1.5 Production: never expose API keys in the frontend
- ✅ Publishable Key (anon key) — safe to ship in frontend **only because RLS is enabled**.
- ❌ Secret Key / `service_role` key — **never** in frontend, never in git, never in client JS.
- ❌ Payment gateway secret keys (Stripe/Razorpay) — only in Edge Function environment variables.
- Keep secrets in Supabase dashboard env vars or `.env` (gitignored).
- Rotate any key that was ever committed or leaked.

---

## 2. Backend Security (Supabase)

### 2.1 Authentication fundamentals
- Enable anonymous sign-in for guest carts; upgrade to email/OTP for real accounts.
- Enforce strong password policy if email auth is enabled.
- Never roll your own auth or token logic — use Supabase Auth.
- Verify the JWT on every protected request (`auth.getUser()` / `auth.uid()`).

### 2.2 Authorization checks
- **RLS is mandatory on every table.** No table ships without policies.
- `cart_items`: users can only SELECT/INSERT/UPDATE/DELETE rows where `auth.uid() = user_id`.
- `products`: public SELECT where `active = true`; writes only via service role/admin.
- Never rely on hiding UI buttons for authorization — the server must enforce it.
- Revoke excess `GRANT`s; RLS filters rows, GRANT controls table access.

### 2.3 API endpoint protection
- All server logic (checkout, payment verification) lives in **Edge Functions**, not the browser.
- Edge Functions validate input, verify JWT, and check ownership before acting.
- Never trust client-supplied prices, totals, or user IDs — recompute server-side.
- Rate-limit Edge Functions (per user/IP) to prevent abuse.

### 2.4 SQL injection prevention
- Use parameterized queries / Supabase query builder — never string-concatenate SQL.
- If writing raw SQL in Edge Functions, use bind parameters (`$1`, `$2`).
- Database constraints (CHECK, UNIQUE, FK) as a second line of defense.

### 2.5 Basic security headers
Set at the host/CDN level:
- `Content-Security-Policy` — restrict script/style/img sources to trusted origins.
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY` (or CSP `frame-ancestors 'none'`)
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy` — disable unused browser features.
- `Strict-Transport-Security` (see 1.1)

### 2.6 DDoS protection
- Use a CDN/WAF in front of the site (Cloudflare, etc.) for L3/L4/L7 filtering.
- Enable rate limiting on Edge Functions and auth endpoints.
- Supabase has platform-level protections, but do not rely on them alone for public traffic.
- Alert on abnormal request spikes.

---

## 3. Practical Security Habits

### 3.1 Keep dependencies updated
- Pin versions, review changelogs, update regularly (especially Supabase SDK).
- Enable Dependabot / Renovate for automated PRs.
- Remove unused libraries — every dependency is attack surface.

### 3.2 Proper error handling
- Never expose stack traces, SQL errors, or internal paths to users.
- Log detailed errors server-side (Edge Function logs), return generic messages client-side.
- Fail closed: if auth/validation fails, deny the action.

### 3.3 Secure cookies
- If cookies are used: `Secure`, `HttpOnly`, `SameSite=Lax/Strict`.
- Never store session tokens in cookies readable by JS.

### 3.4 File upload security
- Validate file type (MIME + extension) and size on the server.
- Store uploads in Supabase Storage with RLS; never execute uploaded files.
- Use random filenames; never trust the original filename.
- Scan or restrict uploads if users can upload publicly.

### 3.5 Rate limiting
- Apply on login, signup, password reset, checkout, and any expensive query.
- Limit per user and per IP; return `429` with backoff.

### 3.6 Database security
- RLS enabled on every table; least-privilege policies.
- Regular backups; test restore.
- No direct public DB access; only via Supabase API/Edge Functions.
- Audit admin/service-role usage; never expose service role to client.

### 3.7 Trusting user input
- **Treat all user input as hostile** — including form fields, URL params, headers, and JSON bodies.
- Validate type, length, format, and range on the server.
- Sanitize before rendering; escape before storing in HTML contexts.
- Be alert to:
  - **Scams / social engineering** in user-submitted content (fake product names, phishing links).
  - **Malicious code** in inputs (XSS payloads in names/reviews/addresses).
  - **Uploaded files with payloads** (scripts disguised as images, oversized files, path traversal names).
- Never `eval()`, never `new Function()`, never `innerHTML` with untrusted data.

---

## Quick checklist before every release

- [ ] HTTPS + HSTS active, no mixed content
- [ ] RLS enabled on all tables, policies tested with two different users
- [ ] No secret keys in frontend or git history
- [ ] All user input validated server-side
- [ ] No `innerHTML` with untrusted data
- [ ] Security headers set (CSP, nosniff, frame-options, referrer-policy)
- [ ] Rate limiting on auth + checkout endpoints
- [ ] Errors don't leak internals
- [ ] Dependencies up to date
- [ ] Cart isolated per user (second anonymous user sees empty cart)

# SECURITY.md: Production Security Standards (Supabase / Heesun)

## 1. Core Principle: Zero Trust
- Never trust the client. All data coming from the frontend must be validated and sanitized on the backend.
- Hidden UI elements (like buttons) are for UX only. Security is enforced via Supabase RLS policies, database constraints, and Edge Functions — never by hiding UI.

## 2. Authentication & Authorization (RBAC)
- **Auth Strategy:** Use Supabase Auth. Anonymous sign-in for guest carts; upgrade to email/OTP for real accounts. Supabase issues and manages the JWT.
- **JWT Payload:** Supabase's JWT contains `sub` (userId), `role`, and `is_anonymous`. Never put sensitive data in the JWT or in user metadata.
- **Password Hashing:** Handled by Supabase Auth. Never store plaintext passwords or roll your own hashing.
- **The Roles:** Strictly limited to `anon`, `authenticated`, and `service_role`. Application-level roles (e.g. `admin`, `customer`) live in a `profiles` table, not in the JWT, and are checked via RLS.
- **Enforcement:**
  - **RLS on every table** is the equivalent of `protect` + `authorize`. No table ships without policies.
  - `cart_items`: users can SELECT/INSERT/UPDATE/DELETE only rows where `auth.uid() = user_id`.
  - `products`: public SELECT where `active = true`; writes only via service role / admin.
  - **Rule:** Every table has RLS enabled. Every policy is tested with two different users before release.
  - Role-specific actions are enforced in **Edge Functions** (verify JWT, check `profiles.role`), not in the browser.

## 3. Database Security (PostgreSQL / Supabase)
- **SQL Injection Prevention:** Use the Supabase query builder or parameterized queries (`$1`, `$2`). Never string-concatenate SQL. If raw SQL is unavoidable in Edge Functions, bind parameters only.
- **Data Leakage:** Never `select('*')` on tables containing PII. Explicitly list columns. Never expose `service_role` key or internal columns to the client.
- **Validation:** Use Postgres constraints (`CHECK`, `UNIQUE`, `NOT NULL`, foreign keys) as the source of truth. Validate the same rules in Edge Functions. If a field expects a Number, reject it if it's a String.
- **RLS Caveats:** RLS filters rows; `GRANT` controls table access. Revoke excess grants. Audit views and RPCs — auto-updatable views can bypass RLS if they run with owner privileges.

## 4. Real-World Data Handling (The "No AI" Zone)
- **Financial Data:** Order creation, stock deduction, and payment status updates must run inside a database transaction (Postgres function / RPC or Edge Function). Never trust client-supplied prices or totals — recompute server-side.
- **Audit Logs:** Any action that modifies an `order`, `product`, or user role must write to an `audit_log` table (actor ID, action, timestamp, IP). Use a trigger or Edge Function — not client code.
- **Client Data Isolation:** A customer must never be able to query another customer's cart, orders, or PII. Enforce with `auth.uid() = user_id` in RLS. Never rely on the frontend to filter.
- **Payment Verification:** Always verify the payment gateway signature server-side (Edge Function webhook) before marking an order paid.

## 5. Infrastructure & Configuration
- **Environment Variables:** All secrets (Supabase `service_role` key, payment gateway secret keys, webhook signing secrets) live in Supabase Edge Function env vars or `.env` (gitignored). Never hardcode them.
  - ✅ Publishable / `anon` key is safe in frontend **only because RLS is enabled**.
  - ❌ `service_role` key never touches the frontend, git, or client JS.
- **CORS:** Restrict to your frontend domain in production. Supabase allows origin config per project; Edge Functions should validate `Origin`.
- **Rate Limiting:** Apply rate limits on auth endpoints and Edge Functions (login, signup, password reset, checkout). Return `429` with backoff. Use Supabase's built-in limits plus host/CDN-level throttling.
- **File Storage:** Use Supabase Storage with RLS. Private buckets by default; validate MIME type and size; random filenames; never execute uploaded files; never expose the filesystem.
- **Security Headers:** Set at the host/CDN level — `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`.
- **DDoS Protection:** CDN/WAF in front (Cloudflare etc.), rate limiting, alerting on request spikes.

## 6. AI Code Generation Guardrails (CRITICAL)
When using AI assistants (Antigravity, Copilot, ChatGPT, etc.) to write or modify code for this project, the following rules are absolute. Violating these rules will result in rejected code.

1. **Do Not "Improve" Adjacent Code:** If the user asks for a change to `products.html`, do not touch `cart.html` or any other file. Do not fix formatting issues in unrelated files. Do not rename variables in files the user did not mention.
2. **Do Not Refactor What Isn't Broken:** If the user asks to "add a button to the cart page," do not rewrite the entire page to use a different state management approach. Do exactly what is asked.
3. **Every Changed Line Must Trace to the User's Request:** Before AI generates code, it must be able to answer: *"Which line of the user's prompt justifies this specific change?"* If the answer is "none," the AI must not make the change.
4. **Preserve Existing Security:** Never remove, weaken, or bypass RLS policies, constraints, or Edge Function auth checks unless explicitly instructed. If a change requires modifying the security layer, the AI must pause and ask for human approval.
5. **Minimize the Diff:** The best code change is the smallest possible change that solves the problem. If a change can be made in 3 lines, do not write 30 lines.
6. **No Framework Introductions:** Do not introduce React, Next.js, bundlers, or new dependencies unless explicitly requested. Plain HTML + ES modules via CDN only.
7. **No Secret Exposure:** Never place `service_role` keys, payment secret keys, or webhook secrets in frontend files, even temporarily.

## 7. Component Standards
Every page/component must include:
- Responsive layout (mobile-first, tablet, desktop).
- Elegant spacing (adhere to 8px grid).
- Smooth hover states (200ms–300ms transitions).
- Loading states and error handling.
- Proper semantic HTML and ARIA labels for accessibility.
- No `innerHTML` with untrusted data — use `textContent` or DOM APIs.