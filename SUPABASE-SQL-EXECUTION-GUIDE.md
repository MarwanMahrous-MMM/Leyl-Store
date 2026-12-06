# Supabase SQL Execution Guide — Run 17

> **TL;DR: Run 17 requires exactly ONE new SQL execution —
> `NO PUBLISH Migration - Preset Descriptions.sql`** (one column for optional
> descriptions on YOUR saved color presets). The Settings persistence fix is
> code-only. Also still pending from earlier: the Shade Price Display
> migration (see §0). Run 16's Theme Customization migration is required if
> you have not executed it yet.

---

## 0. Run 17 — NEW SQL requiring your manual execution

**File:** `NO PUBLISH Migration - Preset Descriptions.sql`

**What it changes:** one column — `ALTER TABLE theme_presets ADD COLUMN IF NOT
EXISTS description text NOT NULL DEFAULT ''` — for the optional description on
YOUR saved custom color presets. The 12 built-in presets live in `theme.js`
(immutable code) and never touch this table. Idempotent; nothing else changes.

**Verification:**
```sql
select column_name from information_schema.columns
  where table_name='theme_presets' and column_name='description';  -- description
```

**Run 17 also fixed the Admin Settings page** (visible Save Changes bar,
unsaved-changes warning, per-table error messages, verify-after-save). That
fix is CODE-ONLY: every field on the Settings page already has its column in
the database via the migrations listed in §1 — **no new migration is needed
for the Settings fields themselves.**

**Still pending from earlier (required for shade-level pricing + flash-sale
data flow, NOT for the Settings fields):**
`NO PUBLISH Migration - Shade Price Display and Flash Sale Data Flow.sql` —
adds `product_shades.price`, `products.is_flash_sale` and the rewritten
`create_order`. If you have not run it yet, run it (it is independent of M17;
order does not matter). The Settings page already shows a warning if this
migration is missing.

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
13. `NO PUBLISH Migration - Theme Customization.sql` (M16 — Run 16)
14. `NO PUBLISH Migration - Preset Descriptions.sql` (M17 — Run 17)

pgcrypto is NEVER needed (Run 14.1 correction). Steps 9–12 ship the grants and
columns that earlier runs assumed; on an existing project they are idempotent
and safe to run in any order.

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
