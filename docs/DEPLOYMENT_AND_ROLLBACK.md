# HEE SUN — Deployment & One-Command Rollback Guide

## 1. Production Deployment (Vercel + Supabase)
1. **Supabase:** Ensure all SQL files (`schema.sql`, `orders_schema.sql`, `admin_realtime_schema.sql`, `admin_schema.sql`, `storage_policy.sql`, `hardening_indexes_idempotency.sql`) have been applied.
2. **Supabase Auth → URL Configuration:** Set **Site URL** to `https://yourdomain.com` and add your domain + Vercel preview URLs to **Redirect URLs**.
3. **Vercel:** Deploy `frontend/` using `vercel.json` (which sets `CSP`, `X-Frame-Options: DENY`, `HSTS`, and `/assets/*` caching).

## 2. One-Command Rollback
- **Vercel Instant Rollback (Frontend):**
  ```bash
  vercel rollback
  ```
  Or select the previous stable deployment in **Vercel Dashboard → Deployments → Promote to Production**.
- **Git Revert (Codebase):**
  ```bash
  git revert HEAD --no-edit && git push origin main
  ```
- **Database Rollback:**
  - Append-only tables (`audit_log`, `stock_movements`, `order_status_history`) preserve full history.
  - To revert a bad release without losing orders, restore from the latest PITR timestamp in **Supabase Dashboard → Database → Backups**.
