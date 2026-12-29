# HEE SUN — Backup, Monitoring & Recovery Runbook

## 1. Nightly Database Backups
- **Supabase Pro (Recommended for Production):** Enable **Automated Daily Backups** and **Point-in-Time Recovery (PITR)** in **Supabase Dashboard → Project Settings → Database → Backups**.
- **Manual / CI Nightly Backup (`pg_dump`):**
  ```bash
  pg_dump "$SUPABASE_DB_URL" --format=custom --no-owner --file="heesun_backup_$(date +%F).dump"
  ```
  Store encrypted backups in private object storage with a 30-day retention policy. Never commit `.dump` files to git.

## 2. Monthly Restore Verification Drill
1. Create a temporary staging Supabase project (or local `supabase start`).
2. Restore the latest nightly dump:
   ```bash
   pg_restore --dbname="$STAGING_DB_URL" --clean --if-exists heesun_backup_YYYY-MM-DD.dump
   ```
3. Verify row counts in `products`, `orders`, `order_items`, `profiles`, and `audit_log`, and confirm RLS policies are active.

## 3. Error-Spike Monitoring & Alerting
- **`GET /api/health`** reports `errorCount5xx`, `errorRatePercent`, and `alertStatus` (`"ok"` vs `"elevated"`).
- Connect an uptime monitor (BetterStack / UptimeRobot / Vercel Monitoring) to poll `/api/health` every 60 seconds and send email/Slack alerts if `status !== 200` or `alertStatus === "elevated"`.
- In **Supabase Dashboard → Logs → API / Auth / Postgres**, enable log drains or alert rules for spikes in `429`, `422`, or `5xx` responses.
