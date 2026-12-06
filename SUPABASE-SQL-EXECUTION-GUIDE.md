# Supabase SQL Execution Guide — Run 16

> **TL;DR: Run 16 requires exactly ONE new SQL execution — the Theme
> Customization migration (`NO PUBLISH Migration - Theme Customization.sql`).**
> It adds `site_settings.theme_config` (the active published color map) and the
> optional `theme_presets` table (named themes, admin-only). Everything else in
> Run 16 is code-side. Run 15's caption migration is listed as already executed
> only if you ran it — check §1.

---

## 0. Run 16 — NEW SQL requiring your manual execution

**File:** `NO PUBLISH Migration - Theme Customization.sql`

**What it changes:**
- `ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS theme_config jsonb` — the
  ACTIVE PUBLISHED appearance configuration (a sparse map
  `{"token": "#hex", ...}` produced by the admin Appearance section). NULL or
  `{}` means "use the original Blush Beauty theme" — the defaults live
  immutably in `theme.js` and the CSS fallbacks, never in the database, so
  publishing can never overwrite them.
- Creates `theme_presets` (id, name, config jsonb, created_at, updated_at) for
  OPTIONAL named themes, with an `updated_at` touch trigger.
- RLS: `theme_presets` is admin-only (`is_admin()` policy, authenticated role);
  anon gets a SELECT grant but the policy yields zero rows. The new
  `site_settings` column inherits the table's existing policies (public read
  for visitors, admin-only write).

**Idempotent:** safe to run any number of times. SQL Editor → paste the whole
file → Run.

**Verification queries (read-only):**
```sql
select column_name, data_type from information_schema.columns
  where table_name = 'site_settings' and column_name = 'theme_config';   -- jsonb
select theme_config from site_settings where id = 1;                     -- NULL before first publish
select count(*) from public.theme_presets;                               -- 0 (as admin; 0/empty as anon)
```

**After executing:** upload the Run 16 site files (see the run changelog for
the full list) — then Admin → Appearance is live: edit colors, preview on
desktop/mobile, publish without naming anything, or save optional named themes.
`wheel-spin`, `create-order` and (if you deployed it) `storage-cleanup` are
unaffected.
---

## 1. Scripts you have ALREADY executed (do NOT run again)

| File | Status |
|---|---|
| `NO PUBLISH Migration - Homepage Category Caption.sql` (Run 15) | ▶ Run this if you have NOT executed it yet; it is independent of Run 16. |
| `NO PUBLISH Hotfix - Wheel Randomness no pgcrypto.sql` (Run 14.1) | ✅ Executed during the Run 14.1 session. |
| `NO PUBLISH Migration - Wheel Enhancements and Order Spin.sql` (Run 13) | ✅ Executed by you (corrected copy shipped for fresh installs). |
| `NO PUBLISH Migration - Wheel of Fortune.sql` (Run 12, M2) | ✅ Executed (corrected copy shipped). |
| `NO PUBLISH Migration - Homepage Popup Settings.sql` (Run 12, M1) | ✅ Executed. |
| `NO PUBLISH Migration - Product Cost and Inventory Valuation.sql` (Run 12, M3) | ✅ Executed. |
| `NO PUBLISH Database Schema.sql`, shade-pricing and create_order-fix migrations (Runs 1–12 chain) | ✅ Executed. |

## 2. Execution order for a FRESH database

1. `NO PUBLISH Database Schema.sql`
2. `NO PUBLISH Migration - Shade Pricing and Flash Sale.sql`
3. `NO PUBLISH Migration - Fix create_order Function.sql`
4. `NO PUBLISH Migration - Homepage Popup Settings.sql` (M1)
5. `NO PUBLISH Migration - Product Cost and Inventory Valuation.sql` (M3)
6. `NO PUBLISH Migration - Wheel of Fortune.sql` (M2)
7. `NO PUBLISH Migration - Wheel Enhancements and Order Spin.sql` (M13)
8. `NO PUBLISH Migration - Homepage Category Caption.sql` (M15)
9. `NO PUBLISH Migration - Theme Customization.sql` (M16 — Run 16)

pgcrypto is NEVER needed (Run 14.1 correction).

## 3. Edge Functions (NOT SQL)

SQL Editor work does not deploy Edge Functions. `wheel-spin` and `create-order`
are deployed; `storage-cleanup` still needs one command (see
`NO PUBLISH - Edge Function Audit (Run 15).md`):

```bash
npx supabase functions deploy storage-cleanup
```

## 4. Verification queries (read-only, safe)

```sql
-- a) Run 16: theme column + presets
select column_name, data_type from information_schema.columns
  where table_name in ('site_settings','theme_presets')
    and column_name in ('theme_config','config','name') order by table_name, column_name;
select theme_config from site_settings where id = 1;

-- b) Run 15: caption columns
select id, home_categories_sub_en, home_categories_sub_ar from homepage_settings;

-- c) Run 14.1: wheel_spin is pgcrypto-free (visual check of the definition)
select pg_get_functiondef('public.wheel_spin(uuid,text,uuid,text,boolean)'::regprocedure);
```

## 5. Dependencies & order

M16 depends only on `site_settings` (original schema) and `public.is_admin()`
(original schema). No other object is touched. Fresh installs: §2.

## 6. Security notes

- The theme configuration contains ONLY color values — no secrets, no PII.
- `theme_presets` is admin-only via `is_admin()`; verified in PGlite
  (`scripts/test_run16_migrations.mjs`, 21/21): anon denied read/write on
  presets, public read of the active config intact, admin CRUD works.
- The Default Theme is immutable IN CODE (`theme.js` THEME_DEFAULTS + CSS
  fallbacks) — no database value can overwrite it.
