# Supabase SQL Execution Guide — Run 18

> **TL;DR: Run 18 requires ONE corrective SQL execution —
> `NO PUBLISH Migration - Corrective Settings Columns.sql`** — it adds the
> Settings columns your database is missing (show_shade_prices & co.), which
> is what made every Settings save fail and kept the Store Configuration
> warning on screen. Idempotent; on an up-to-date DB it is a no-op; it does
> NOT re-run any migration you already executed. WebP conversion (Run 18)
> needs NO database or Storage-policy changes. Run 17's Preset Descriptions
> migration is still required if not yet run.

---

## 0. Run 18 — NEW SQL requiring your manual execution

**File:** `NO PUBLISH Migration - Corrective Settings Columns.sql` — **CORRECTIVE** (this is the one file Run 18 needs).

**Why:** your database predates several Settings columns (most importantly
`site_settings.show_shade_prices`). Every Settings save was failing with
PostgREST PGRST204 ("Could not find the 'show_shade_prices' column"), which
surfaced as "Something went wrong. Please try again." in the dashboard, and
the Store Configuration warning you saw was the app correctly detecting the
missing column — but naming the wrong migration file. This corrective file
adds ALL Settings-page columns with `ADD COLUMN IF NOT EXISTS` using the
same types/defaults as the current schema.

- **Idempotent and safe**: on an up-to-date database it is a NO-OP.
- **Nothing is re-run**: the Shade Price Display migration you already
  executed is UNRELATED and is NOT part of this file. Do not run it again.
- **No data touched**: only adds columns; existing rows, presets, logos and
  the Run 16/17 color columns are unaffected.

**Verification:**
```sql
select show_shade_prices, payment_simulation, shipping_fee,
       promo_ribbon_enabled from site_settings where id = 1;
select flash_title_en, home_categories_sub_ar from homepage_settings where id = 1;
```
Both must return values. Then: Admin → Settings → Store Configuration — the
migration warning is gone and the switches save.

**Run 18's WebP conversion needs NO database changes and NO Storage policy
changes** — WebP files upload through the exact same buckets/paths; the
`.webp` extension is stored as plain text in the existing URL columns.

**Run 17's migration** (`NO PUBLISH Migration - Preset Descriptions.sql`)
is still required if you have not run it yet.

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
9. `NO PUBLISH Migration - Promo Ribbon Settings.sql`
10. `NO PUBLISH Migration - Shade Price Display and Flash Sale Data Flow.sql`
11. `NO PUBLISH Migration - Storage Cleanup Log.sql`
12. `NO PUBLISH Migration - Public Read Grants and Policies.sql`
13. `NO PUBLISH Migration - Theme Customization.sql` (Run 16)
14. `NO PUBLISH Migration - Preset Descriptions.sql` (Run 17)
15. `NO PUBLISH Migration - Corrective Settings Columns.sql` (Run 18 — no-op on a fresh DB, listed for completeness)

pgcrypto is NEVER needed (Run 14.1 correction).

## 3. Edge Functions (NOT SQL)

SQL Editor work does not deploy Edge Functions. `wheel-spin` and `create-order`
are deployed; `storage-cleanup` still needs one command (see
`NO PUBLISH - Edge Function Audit (Run 15).md`):

```bash
npx supabase functions deploy storage-cleanup
```

## 3. Edge Functions (NOT SQL)

SQL Editor work does not deploy Edge Functions. `wheel-spin` and `create-order`
are deployed; `storage-cleanup` still needs one command (see
`NO PUBLISH - Edge Function Audit (Run 15).md`):

```bash
npx supabase functions deploy storage-cleanup
```

## 3. Edge Functions (NOT SQL)

SQL Editor work does not deploy Edge Functions. `wheel-spin` and `create-order`
are deployed; `storage-cleanup` still needs one command (see
`NO PUBLISH - Edge Function Audit (Run 15).md`):

```bash
npx supabase functions deploy storage-cleanup
```

## 3. Edge Functions (NOT SQL)

SQL Editor work does not deploy Edge Functions. `wheel-spin` and `create-order`
are deployed; `storage-cleanup` still needs one command (see
`NO PUBLISH - Edge Function Audit (Run 15).md`):

```bash
npx supabase functions deploy storage-cleanup
```

## 4. Verification queries (read-only, safe)

```sql
-- a) Run 17: preset descriptions
select column_name from information_schema.columns
  where table_name='theme_presets' and column_name='description';

-- b) Run 16: theme column + presets table
select column_name, data_type from information_schema.columns
  where table_name in ('site_settings','theme_presets')
    and column_name in ('theme_config','config','name','description')
  order by table_name, column_name;
select theme_config from site_settings where id = 1;

-- c) Settings fields (all must exist — verified by scripts/test_run17_migrations.mjs)
select column_name from information_schema.columns where table_name='site_settings'
  and column_name in ('promo_ribbon_enabled','show_shade_prices','shipping_fee','whatsapp_message_en');
select column_name from information_schema.columns where table_name='homepage_settings'
  and column_name in ('flash_title_en','home_categories_sub_ar');

-- d) Run 15: caption columns
select id, home_categories_sub_en, home_categories_sub_ar from homepage_settings;

-- e) Run 14.1: wheel_spin is pgcrypto-free
select pg_get_functiondef('public.wheel_spin(uuid,text,uuid,text,boolean)'::regprocedure);
```

## 5. Dependencies & order

M16 depends only on `site_settings` (original schema) and `public.is_admin()`
(original schema). No other object is touched. Fresh installs: §2.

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
