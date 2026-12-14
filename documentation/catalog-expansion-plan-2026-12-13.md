# Product Database Expansion Implementation Plan (476 → ~649 Products)

**Created**: 2026-12-13  
**Status**: Phase 0 complete (audit log Entries 100–101). Wave 1 edge-case decisions locked 2026-12-13 (Decision 9). Plan reviewed for gaps 2026-12-13 (Section 7); open items in Section 8 need user decisions before Wave 1 data edits.  
**Governing Guidelines**: `documentation/agent-guide-product-scraping.md`, `documentation/data-quality/2026-11-09-data-incident.md`, `GEMINI.md` / `AGENTS.md`

> **Execution Gate Policy**: Every wave below ends with a hard **STOP & User Approval Gate**. No wave may be uploaded to live Supabase (`scripts/seed.py --slugs-file ...`) until automated verification exits with `0` errors, the wave data-quality report is generated, and the user explicitly approves the wave summary and spot-check table.

---

## 1. Locked User Decisions (Zero Assumptions)

All architectural, scope, sourcing, grouping, and rollout choices were explicitly confirmed with the user prior to authoring this plan:

| # | Decision Area | Locked Rule |
|---|---|---|
| **1** | **Target Net Expansion** | **`+125 to +175 net products`** — grow active catalog from **476** products (`567` variants, `66` brand spellings = `62` distinct brands after the Decision 4 merges) to **~625–645 products** (`~780–850` variants, `~82–88` brands). |
| **2** | **Priority Categories** | **Under-represented categories first**: `breakfast-cereals` (`18`), `cookies-baked` (`20`), `staples` (`23`), `rtd-drinks` (`28`), `protein-spreads` (`29`).<br>**Core high-demand categories**: `protein-powders` (`152`), `protein-bars` (`66`), `savory-snacks` (`39`).<br>*(No new 12th category tab; `dairy`, `mass-gainers`, and `adult-nutrition` receive only valid pre-incident Nov-3 restores + missing-image hygiene fixes.)* |
| **3** | **Brand Mix** | **Both**: fill missing SKUs/product lines from existing `66` brands **and** onboard major missing Indian & imported brands sold in India (e.g., *Myprotein*, *MuscleTech*, *Ultimate Nutrition*, *Kevin Levrone*, *ProSupps*, *Nutrabox*, *Kellogg's*, *Bagrry's*, *Tata Sampann*, *Nutrela*, *Fortune*, *Aashirvaad*, *Milky Mist*, *Mother Dairy*, *Provilac*, *Ensure*, *PediaSure*, *Taali Foods*, *Snackible*). |
| **4** | **Phase 1 Hygiene & Restores** | **Yes** — audit and restore valid real products from the **46 Nov-3 pre-incident candidates** (`protein-etl/data/retirements/2026-11-03-restore-candidates.json`), fix all **23 existing products with `image_url: null`**, resolve the **4 legacy `unknown.com` store rows** in `picks.txt`, and merge the **3 duplicate brand spellings** (`CosMix` → `Cosmix`, `Eat Better Co` → `Eat Better`, `RiteBite Max Protein` / `RiteBite` → canonical `Max Protein`). |
| **5** | **Store & Image Scope** | **Both public Shopify D2C brands AND major non-Shopify Indian/imported brands** (via `manual_entries.jsonl`), hosting verified official front-of-pack WebP images (`<= 1200x1200`, quality `85`) in the public Supabase Storage bucket `product-images` (`https://xggxmlfilnufcacmeiwc.supabase.co/storage/v1/object/public/product-images/<slug>.webp`). |
| **6** | **Nutrition Extraction SOP** | Strict visual workflow per `documentation/agent-guide-product-scraping.md` and `documentation/data-quality/2026-11-09-data-incident.md`: inspect real nutrition & ingredient label photos (never guess or synthesize numbers; use `null` if unprinted; skip product if label is unreadable/unavailable), enforce `0` problems in `build_demo_catalog.py`, `0` errors in `verify_demo_catalog.py`, and `0` failures in `audit_image_urls.py`. |
| **7** | **Flavour & Weight Grouping** | **`protein-powders` & `mass-gainers`**: Group flavours + pack weights together under **1 product card** via shared `"g"` key in `readings.jsonl` (capped at `MAX_VARIANTS_PER_PRODUCT = 12` by `prioritize_and_cap_variants()`).<br>**All other 9 categories** (`protein-bars`, `rtd-drinks`, `savory-snacks`, `cookies-baked`, `protein-spreads`, `breakfast-cereals`, `dairy`, `staples`, `adult-nutrition`): **1 separate product card per distinct flavour**, grouping pack counts/weights (e.g., `Pack of 6`, `Pack of 12`, `400g`, `1kg`) as variants on that card. |
| **8** | **Rollout Cadence** | **5 Phased Waves of ~30–38 products each**, pausing after each wave's dry-run + QA report for explicit user approval before live Supabase seeding. |
| **9** | **Wave 1 Edge Cases (Audit Log Entry 102, approved 2026-12-13)** | **Retire 6 duplicates** via `retire_products.py`: `ritebite-max-protein-choco-slim-protein-bar` (kept: `max-protein-active-bar-choco-slim`), `ritebite-max-protein-protein-chips` (kept: `max-protein-7-grain-protein-chips-spanish-tomato`), `ritebite-daily-protein-bar-choco-berry` (kept: `max-protein-daily-bar-choco-berry`), `ritebite-daily-protein-bar-choco-almond` (kept: `max-protein-daily-bar-choco-almond`), `muscleblaze-fuel-one-whey-protein` (kept: `fuel-one-whey-protein`), live-only orphan `phab-warm-cocoa-protein-bar` (kept: `phab-21g-protein-bar`; Entry 102 named `phab-21g-protein-bar-chocolate-brownie`, which is not a product slug in `seedCatalog.json`, and `retire_products.py` refuses a `kept_instead` that is not live).<br>**Retire 4 non-existent SKUs**: `yoga-bar-high-protein-oats-crisps`, `the-whole-truth-protein-namkeen-mixture`, `the-whole-truth-protein-cookie-dark-chocolate`, `the-whole-truth-protein-cookie-cranberry-almond`.<br>**Restore candidates**: drop the 4 discontinued Ketofy SKUs; do not restore `labrada-muscle-mass-gainer` (already live); add `optimum-nutrition-gold-standard-100-whey-extreme-milk-chocolate` as a flavour variant on the existing grouped card `optimum-nutrition-gold-standard-100-whey-protein`, not as a new card. |
| **10** | **Wave 2 Cookie Shortfall (audit log Entries 116–117, user decision card 2026-12-13)** | **Protein wafers count as `cookies-baked`.** New wafer cards added in Wave 2 (Phab, Max Protein millet wafers, Yoga Bar, Alpino if usable) go in `cookies-baked`, along with real cookies that pass the 10% protein-density floor. Existing wafer cards already in `protein-bars` are **not** moved in Wave 2; they are listed in the Wave 2 report so the user can decide whether to move them for consistency. |
| **11** | **Wave 2 Card Images (audit log Entries 119–120, user decision card 2026-12-14)** | **Wave 2 store-picked cards use the brands' own CDN images** (`cdn.shopify.com`), like the other store-picked cards. The build only lets a card show a Storage image if it is a manual entry, and a manual entry also freezes pack sizes, prices and stock. The 43 WebP copies stay in `protein-etl/data/wave2_images/` and were not uploaded to Storage. |
| **13** | **Wave 5 Part A Go-Live (audit log Entries 131–132, owner "all as suggested" 2026-12-14)** | (1) Go live with the 42 Wave 5A cards (`protein-etl/data/waves/wave5_slugs.json`: 25 new, 17 updated). (2) Cosmix Fermented Yeast extra flavours (picks 1034–1038) are deferred to Part B (the existing card's name is flavour-specific). (3) Plantigo "Plant Protein with Moringa" (picks 1043–1048) is deferred to Part B (the store page behind the existing "Organic Plant Protein" card now sells a different product). (4) Naturaltein Max Unflavoured is fixed now: reading 159 is updated to the current 24 g label, and the card stays in the 42. |
| **12** | **Wave 5 Scope (audit log Entry 128, owner "all as suggested" 2026-12-14)** | (1) New brands: **Nutrabox only** (Myprotein, MuscleTech, Ultimate Nutrition, Dymatize and Kevin Levrone / ProSupps have no readable official Indian store). (2) Extra flavours and sizes of existing powder cards are **added as variants** to those cards (max 12 per card; cap drops reported). (3) **Protein powders only**: no mass gainers and no roti-protein mixes in Wave 5. (4) The Part B grouping fix (Section 8, item 1) is a **separate step with its own go-live**, started only after the Wave 5 new powders are live and the owner approves. |

---

## 2. End-to-End Architecture & Data Flow Trace

1. **Frontend Image Loading (`protein-web/next.config.ts` & `protein-web/src/lib/imageLoader.ts`)**:
   - `next.config.ts` uses `loader: "custom"` (`./src/lib/imageLoader.ts`), which appends `?width=...` on `cdn.shopify.com` URLs and serves Supabase Storage (`https://xggxmlfilnufcacmeiwc.supabase.co/storage/v1/object/public/product-images/<slug>.webp`) and official brand CDN HTTPS URLs directly without server-side proxy crashes.
   - `protein-etl/src/image_policy.py` rejects stock hosts (`unsplash.com`, `pexels.com`), third-party retailer hotlinks (`hkrtcdn.com`, `flixcart.com`, `grofers.com`, `media-amazon.com`, `nykaa.com`), non-HTTPS URLs, and any URL listed in `data/image_url_blocklist.json`.
2. **Unified Card vs Detail Metrics (`protein-web/src/lib/metrics.ts`)**:
   - `headlineNutrition(variant, categorySlug)` automatically renders **total-pack** protein/calories on single-consume items (`savory-snacks`, `protein-bars`, `cookies-baked` with `net_weight_g <= 90` and non-multipack; `rtd-drinks` with `net_weight_g <= 400` and non-multipack) and **per-serving** protein/calories on multi-serving tubs, jars, cereals, staples, and multipacks.
   - Every reading in `readings.jsonl` must record accurate `net` (total pack weight in grams/ml) and `serv` (single serving weight in grams/ml) so `servings_per_pack = net / serv` and `headlineNutrition()` compute identical numbers across `ProductCard` and `ProductDetail`.
3. **Automatic Marketplace Search Links & Apify Live Pricing (`build_demo_catalog.py` & `priceMatcher.ts`)**:
   - **Never scrape Amazon, Blinkit, Zepto, or Instamart.** `build_demo_catalog.py` automatically attaches `SEARCH_URL_TEMPLATES` links (`amazon`, `blinkit`, `zepto`, `instamart`) alongside the verified `d2c` product URL (preserving the Amul D2C-only exception).
   - At runtime, `/api/prices/live` queries Apify (`quickcommerceapi~quickcommerce-prices`) using `brand + product.name + variant.flavour + net_weight_g` and matches pack weights via `priceMatcher.ts`. Keeping `name` free of duplicate brand prefixes and writing clean `variant` titles (`"<Flavour> <Weight>"`) directly maximizes live quick-commerce match accuracy.
4. **Live Uploader Schema Guard (`protein-etl/src/db/supabase_client.py`)**:
   - `SupabaseUploader._require_migrations()` checks `product_variants.(is_combo, is_available)` (`008_variant_flags_breakfast.sql`) and `products.is_vegan` (`010_vegan_cookies.sql`) before writing a single row, and aborts if either migration is missing on live Supabase.

---

## 3. Target Catalog Allocation (476 → ~649 Products)

| Category Slug | Display Label | Current Products | Wave 1 (Restores / Hygiene) | Waves 2–5 (Net-New) | Target Total | Net Growth | Grouping Rule (Decision A7) |
|---|---|---:|---:|---:|---:|---:|---|
| `breakfast-cereals` | Breakfast & Muesli | 18 | 0 *(+1 restore, −1 retired SKU)* | +19 | **37** | `+19 (+106%)` | Separate card per flavour; weights grouped |
| `cookies-baked` | Protein Cookies & Baked | 20 | −2 *(Ketofy dropped, −2 retired TWT cookies)* | +15 | **33** | `+13 (+65%)` | Separate card per flavour; pack counts grouped |
| `staples` | Everyday Staples | 23 | +6 *(7 candidates − Ketofy atta)* | +14 | **43** | `+20 (+87%)` | Separate card per item/variant line; weights grouped |
| `rtd-drinks` | RTD Shakes & Drinks | 28 | +1 | +17 | **46** | `+18 (+64%)` | Separate card per flavour; pack sizes grouped |
| `protein-spreads` | Peanut Butter & Spreads | 29 | 0 | +16 | **45** | `+16 (+55%)` | Separate card per flavour/texture; jar weights grouped |
| `savory-snacks` | Savory Protein Snacks | 39 | −1 *(+1 restore, −1 duplicate, −1 retired SKU)* | +19 | **57** | `+18 (+46%)` | Separate card per flavour; pack counts grouped |
| `protein-bars` | Protein Bars | 66 | −3 *(3 RiteBite duplicates)* | +22 | **85** | `+19 (+29%)` | Separate card per flavour; box sizes grouped |
| `protein-powders` | Protein Powders | 152 | +13 *(15 candidates − ON Extreme merged as variant, −1 Fuel One duplicate)* | +20 | **185** | `+33 (+22%)` | **1 grouped card per product line** (flavours + weights, max 12) |
| `dairy` | High-Protein Dairy | 35 | +4 | +0 | **39** | `+4 (+11%)` | Separate card per flavour (Nov-3 restores only) |
| `mass-gainers` | Mass & Weight Gainers | 34 | +2 *(3 candidates − Labrada overlap)* | +0 | **36** | `+2 (+6%)` | 1 grouped card per product line (Nov-3 restores only) |
| `adult-nutrition` | Adult & Clinical Nutrition | 32 | +11 | +0 | **43** | `+11 (+34%)` | Separate card per flavour (Nov-3 restores only) |
| **TOTAL** | **All 11 Categories** | **476** | **+31 net** *(40 restores − 9 retirements; 18 images fixed)* | **+142 net** | **~649** | **~+173** | **100% verified images & per-serving labels** |

> **Wave 1 count basis (corrected 2026-12-13)**: the 46 candidates split as powders 15, adult-nutrition 11, staples 7, dairy 4, mass-gainers 3, savory-snacks 3, rtd-drinks 1, breakfast-cereals 1, cookies-baked 1. After Decision 9: 40 new cards (+1 variant on the ON card), minus 5 catalog duplicates and 4 non-existent SKUs = **+31 net (476 → 507)**. Of the 23 `image_url: null` products, 4 are retired SKUs and 1 is the retired Fuel One duplicate, so **18 need new pack shots**. Of the 4 `unknown.com` picks, lines 365 and 371 are retired, so only **lines 363 (Epigamia Greek Yogurt Drink) and 368 (Cosmix Plant Protein)** need a verified D2C mapping. Live Supabase also holds **587 variants vs 567 local** (Entry 100), so ~20 stale live variants already exist (see Section 7, gap C).

---

## 4. Non-Negotiable Ground Rules (Checklist for Every Wave)

1. **Append-Only `picks.txt`**:
   - `protein-etl/data/demo_catalog/picks.txt` currently has **567 lines** (`i = 1..567`).
   - **NEVER delete, insert in the middle of, or reorder lines 1..567**, because line `N` is permanently bound to `"i": N` in `readings.jsonl`.
   - Every new product/variant pick is appended at the bottom starting at **`i = 568`**.
   - To remove or supersede an old entry, delete its reading object from `readings.jsonl` (leaving its line in `picks.txt` intact), **delete the slug's object from `protein-web/src/data/seedCatalog.json`** (otherwise `build_demo_catalog.py` re-preserves it, see Section 7 gap A), rebuild, and soft-retire the old slug on live Supabase via `python scripts/retire_products.py <committed-list.json> --apply`.
   - Editing a column in place (e.g. the brand column for the brand merge, or `unknown.com` → `manual` store column) is allowed because it keeps line numbers.
2. **Zero Invented Nutrition or Ingredients**:
   - Every nutrition array `n = [kcal, protein_g, carbs_g, fat_g, sat_fat_g, trans_fat_g, cholesterol_mg, fiber_g, sugar_g, added_sugar_g, sodium_mg]` must be visually read from an official pack nutrition table photo (`labels/NNN_n.jpg`, `NNN_sheet.jpg`, or official brand D2C nutrition image).
   - Strictly per serving (`serv` grams/ml): convert per-100g-only panels via `round(val * serv / 100, 2)`, kJ via `÷ 4.184`, salt (g) to sodium (mg) via `× 400`, record `null` if unprinted (never `0.0`), and **skip any product whose nutrition label is unreadable or unavailable**.
3. **Atwater Macro Sanity Before Saving** (same formulas the gate scripts use):
   - `build_demo_catalog.py`: printed `kcal` must match either `4P + 4C + 9F` or `4P + 4·max(0, C − fibre − polyols) + 9F` within `max(25 kcal, 20%)`, and `protein_g <= serv`.
   - `verify_demo_catalog.py`: `4P + 4C + 9F − 1.6·polyols` (or with fibre removed from carbs) within `max(25 kcal, 20%)`; `P + C + F <= 1.05 × serv` (except `rtd-drinks`, `dairy`); sat fat ≤ fat, sugar ≤ carbs, added sugar ≤ sugar; `net >= serv`; protein density inside the category's `DENSITY_RANGE`.
4. **Exact Ingredient Punctuation & Honest Tiers**:
   - Transcribe `ing` verbatim with all commas and brackets intact; never override `"tier"` unless `ing` is empty and `"tier_reason"` is documented.
5. **100% Official Front-of-Pack Images**:
   - Every product must have a verified `image_url` (`cdn.shopify.com` or `https://xggxmlfilnufcacmeiwc.supabase.co/storage/v1/object/public/product-images/<slug>.webp` at `<= 1200x1200` WebP quality `85`, visually verified on a contact sheet).
6. **Official Brand D2C Links Only (`<= 1 req/s`)**:
   - Never scrape Amazon, Blinkit, Zepto, Instamart, Flipkart, HealthKart CDN, or Nykaa.
7. **No Custom Upload Scripts & No Hard Deletes**:
   - All live DB writes use `python scripts/seed.py --slugs-file data/waves/waveN_slugs.json`; all live DB deactivations use `python scripts/retire_products.py <list.json> --apply`.
8. **No Fake Timestamps**:
   - Leave unpriced search links with `price_last_checked: None`.

---

## 5. Phase-by-Phase Execution Plan

### Phase 0: Infrastructure, Schema Sync & Storage Readiness (Prerequisite) — ✅ COMPLETED 2026-12-13 (Entries 100–101)
1. **Step 0.1 — Unpause Live Supabase Project**: Restore paused Free-Tier project `xggxmlfilnufcacmeiwc` in Supabase Dashboard (resolving Cloudflare HTTP `526`) and verify with `python scripts/check_connection.py`.
2. **Step 0.2 — Live Schema Audit & Idempotent Migrations (`008`–`016`)**: Verify and apply missing migrations in Supabase SQL Editor (`008_variant_flags_breakfast.sql` for `is_combo, is_available`, `010_vegan_cookies.sql` for `is_vegan`, `013_new_categories.sql`, `016_data_incident_repair.sql`).
3. **Step 0.3 — Verify Public Storage Bucket `product-images`**: Confirm public read + service-role WebP upload access on `product-images`.
4. **Step 0.4 — Re-Sync 139 Batch Slugs**: Run `python scripts/seed.py --dry-run --slugs-file data/resync/2026-11-09-batch-synced-slugs.json` followed by live sync (after user confirmation) to populate `is_vegan`, `is_combo`, and `is_available`.

### Phase 1 (Wave 1): Catalog Hygiene, 18 Missing Images, Brand Merges & 40 Nov-3 Restores (+31 Net Products + 18 Repaired)
1. **Step 1.1 — Brand Normalization**:
   - `CosMix` → `Cosmix` (picks line 392): brand slug is already `cosmix` and the product slug does not change, so this is a display-only fix.
   - `RiteBite Max Protein` / `RiteBite` → `Max Protein` (lines 360, 370, 452, 453): these 4 lines are exactly the 4 RiteBite duplicates in Decision 9, so the merge is done by retiring them (remove readings + seedCatalog entries, `retire_products.py`), not by renaming.
   - `Eat Better Co` → `Eat Better` (line 451): **changes the product slug** from `eat-better-co-better-seed-mix-spiced-jaggery-nut-free` to `eat-better-better-seed-mix-spiced-jaggery-nut-free`. Seed the new slug, then retire the old slug (with `kept_instead` = new slug) and remove it from `seedCatalog.json`. The restore candidate `eat-better-co-high-protein-spicy-seed-trail-mix-nut-free` will likewise be restored under an `eat-better-…` slug. Live `brands` will keep an orphan `eat-better-co` row (no products); see Section 8.
2. **Step 1.2 — Retire Decision 9 Products, Then Fix 18 `image_url: null` Products & 2 `unknown.com` Picks**: Write `data/retirements/2026-12-13-wave1-retirements.json` (10 slugs with reason and `kept_instead`), dry-run then `--apply`. Map lines 363 and 368 to verified D2C URLs in `manual_entries.jsonl`, visually verify official front-of-pack WebPs, and upload the 18 missing pack shots to Supabase Storage `product-images`. These 18 rows still hold refused/404 URLs on live (Entry 100), so they must be included in the Wave 1 slug manifest to be overwritten.
3. **Step 1.3 — Audit & Restore Valid Products from `2026-11-03-restore-candidates.json` (40 items after Decision 9)**: Log per-item decisions in `data/retirements/2026-11-03-removed-products-review.json`. **Restore through `picks.txt` (append from `i = 568`) + fresh label readings in `readings.jsonl` only.** Do not copy candidate JSON into `seed_products.json` (the next build overwrites that file), and do not reuse candidate nutrition, tiers or prices: they predate the incident fixes (e.g. Aashirvaad atta is tagged Tier 1, soya chunks Tier 2, ISO Sensation 93 Tier 4) and all 46 have no image. Use the candidate entries only for the product name and D2C URL. Restore all valid real items (*Optimum Nutrition*, *Ensure*, *PediaSure*, *Horlicks*, *Gritzo*, *Glucerna*, *Complan*, *Nutrela*, *MuscleTech*, *Myprotein*, *Ultimate Nutrition*, *Milky Mist*, *Amul*, *Fortune*, *Aashirvaad*, etc.) with verified labels and pack shots.
4. **Step 1.4 — Wave 1 Verification Gate & STOP for User Approval**, including the extra checks in Section 7 (slug diff of `seedCatalog.json` before/after, retired slugs absent from every wave manifest, live variant count per touched product).

### Phase 2 (Wave 2): Under-Represented Categories Part 1 — `breakfast-cereals`, `cookies-baked` & `protein-spreads` (~38–42 Products)
- **`breakfast-cereals` (+15–19)**: *Yoga Bar*, *True Elements*, *The Whole Truth*, *Pintola*, *Alpino* gap fills + *Kellogg's Protein Muesli/Granola*, *Bagrry's Protein Muesli/Oats*, *MuscleBlaze High Protein Muesli/Oats*.
- **`cookies-baked` (+12–15)**: *Max Protein*, *Eat Anytime*, *Open Secret*, *Phab* gap fills + *MuscleBlaze Protein Cookies/Brownie*, *Myprotein Baked Cookie/Wafer*, *Snackible*.
- **`protein-spreads` (+12–16)**: *Pintola*, *MyFitness*, *Alpino*, *The Whole Truth* gap fills + *MuscleBlaze Whey Peanut Butter*, *The Butternut Co.*
- **Grouping**: 1 separate card per flavour/texture; weights/pack counts grouped as variants.
- **Source check (Entry 116)**: Kellogg's (no official store), MuscleBlaze (HealthKart images), Myprotein (no labels), The Whole Truth (no product feed), Eat Anytime (no stock) and Pintola (all unavailable) give no usable products. Cookies fell short, so Decision 10 applies: new protein wafers are filed under `cookies-baked`.
- **Wave 2 Verification Gate & STOP for User Approval**.

### Phase 3 (Wave 3): Under-Represented Categories Part 2 — `rtd-drinks` & `staples` (~35–38 Products)
- **`rtd-drinks` (+17)**: *Epigamia Turbo*, *Amul High Protein*, *Yoga Bar*, *Phab*, *Raw Pressery* missing shake flavours + *MuscleBlaze Protein Shake & Sparkling Protein Water*, *Provilac High Protein Milk*, *Storia / Milky Mist*.
- **`staples` (+14–18)**: *Nutrela Soya Chunks / Mini Chunks / Granules*, *Tata Sampann High-Protein Dals / Besan / Chilla Mix*, *Fortune Soya Chunks / Besan*, *Aashirvaad Multi-Millet / Sugar Release Control Atta*, plus *Lo! Foods*, *WickedGud*, *TWF Flours* high-protein staples.
- **Grouping**: 1 separate card per flavour/item; pack weights/multipacks grouped as variants.
- **Wave 3 Verification Gate & STOP for User Approval**.

### Phase 4 (Wave 4): Core High-Demand Categories Part 1 — `protein-bars` & `savory-snacks` (~40 Products)
- **`protein-bars` (+20–22)**: Missing flavours across *The Whole Truth* (20g & Mini), *SuperYou* (Protein Wafer Bars), *Yoga Bar* (20g & 10g), *Max Protein* (Ultimate 30g / Daily 10g / Active 20g), *Phab*, *Eat Anytime*, *MuscleBlaze*, *Myprotein*.
- **`savory-snacks` (+18–20)**: *SuperYou Protein Chips*, *Max Protein Chips/Puffs/Peanuts* missing flavours, *Taali Foods High Protein Puffs & Makhana*, *Snackible*, *Eat Better*, *MuscleBlaze Protein Puffs/Chips*, *Farmley* roasted soy/nut mixes.
- **Grouping**: 1 separate card per flavour; box/pack counts grouped as variants.
- **Wave 4 Verification Gate & STOP for User Approval**.

### Phase 5 (Wave 5): Core High-Demand Categories Part 2 — `protein-powders` (~25–30 Grouped Product Lines)
- **Existing Brand Missing Lines (~12–15)**: *MuscleBlaze* (Biozyme Performance / PR / Clear Whey / Raw / Plant gaps), *Avvatar* (Whey / Isorich / Performance / Plant gaps), *The Whole Truth*, *Nakpro*, *AS-IT-IS*, *Naturaltein*, *Fuel One*, *Beastlife*, *Nutrabay*, *Origin Nutrition*, *Cosmix*, *Plantigo*.
- **New Major Brands in India (~12–15)**: *Myprotein India* (Impact Whey / Isolate / Clear Whey / Vegan), *MuscleTech India* (Nitro-Tech Whey Gold / Performance / Ripped), *Nutrabox* (Ripped Isolate / Swiss Whey / Vegan / Raw), *Ultimate Nutrition* (Prostar / ISO Sensation 93), *Dymatize* (Elite 100% Whey), *Kevin Levrone / ProSupps*.
- **Grouping**: Strictly **1 grouped card per product line** (`"g"` key merging flavours + weights up to max 12 variants).
- **Wave 5 Verification Gate & Final User Approval**.

---

## 6. Per-Wave Automated & Human Verification Commands

```powershell
# 1. Fetch Shopify snapshots & OCR label contact sheets for new picks
cd c:\Users\Saksham\Documents\new-project\protein-etl
python scripts/find_label_photos.py --only <comma_separated_line_numbers>

# 2. Rebuild seed_products.json + protein-web/src/data/seedCatalog.json (MUST print 0 PROBLEM lines)
python scripts/build_demo_catalog.py

# 3. Verify nutrition math, density bounds, ingredients & live store URLs (MUST print 0 ERROR lines)
python scripts/verify_demo_catalog.py --live --sample 10

# 4. Verify every product & variant image URL returns HTTP 200 image/* & passes image_policy.py (MUST print 0 failures)
python scripts/audit_image_urls.py

# 5. Verify Next.js TypeScript compilation (MUST exit 0)
cd c:\Users\Saksham\Documents\new-project\protein-web
.\node_modules\.bin\tsc.cmd --noEmit

# 6. Dry-run seed of committed wave slug manifest before pausing for user approval
cd c:\Users\Saksham\Documents\new-project\protein-etl
python scripts/seed.py --dry-run --slugs-file data/waves/waveN_slugs.json

# 7. ONLY AFTER USER APPROVAL: Live Supabase seed (and soft-retire if needed)
python scripts/seed.py --slugs-file data/waves/waveN_slugs.json
```

---

## 7. Gaps Found in Plan Review (2026-12-13) and How the Plan Now Handles Them

Checked against the code in `build_demo_catalog.py`, `seed.py`, `retire_products.py`, `src/db/supabase_client.py`, `src/models.py`, `verify_demo_catalog.py` and the current `picks.txt` / `readings.jsonl` / `seedCatalog.json`.

| # | Gap | Evidence in code / data | Fix in plan |
|---|---|---|---|
| **A** | Deleting a reading does **not** remove a product. | `build_demo_catalog.py` preserves every product in the existing `seedCatalog.json` whose slug was not rebuilt, and writes it back into both `seedCatalog.json` and `seed_products.json`. | Every retirement or slug change also deletes the old object from `seedCatalog.json` (Rule 1 updated). Gate: compare the slug set before and after the build; only expected slugs may appear or disappear. |
| **B** | Re-seeding a retired slug silently un-retires it. | `_live_upsert` always writes `is_active: true` on the product and its variants. A full `python scripts/seed.py` (no `--slugs-file`) re-sends every product in `seed_products.json`. | Never run `seed.py` without `--slugs-file`. Gate: every wave manifest is checked against all committed retirement lists before the live seed. |
| **C** | Variants removed from a product stay live. | `_live_upsert` upserts variants by slug but never deactivates variants that are no longer in the product (variant cap drops, renamed variants, merges). Live already has 587 variants vs 567 local. `retire_products.py` works per product only. | Gate: after each live seed, list live active variants for each touched product and compare with the seed file. How to hide the extras is an open decision (Section 8, item 3). |
| **D** | Renaming a brand or product changes its slug. | Product slug = `slugify(brand + "-" + name)`. | Do not edit `name` of existing readings. Brand merge handled per brand in Step 1.1 (only `Eat Better Co` changes a slug). |
| **E** | Wave 1 numbers did not match the candidate file or the approved decisions. | Candidate categories and Decision 9 (see Section 3 note). | Section 3 table and Wave 1 title corrected: +31 net, 18 images, 2 `unknown.com` mappings, target ~649. |
| **F** | Restore path was unspecified and the incident note's method (copy into `seed_products.json`) is overwritten by the next build; candidate tiers are pre-fix. | `build_demo_catalog.py` rewrites `seed_products.json` from readings + preserved catalog. | Step 1.3 now restores through `picks.txt` + new readings only. |
| **G** | Plan's Atwater formula differed from the gate scripts. | `build_demo_catalog.py` and `verify_demo_catalog.py` formulas. | Rule 3 now quotes the formulas the scripts actually enforce. |
| **H** | Entry 102's kept slug for the Phab orphan does not exist. | `seedCatalog.json` has `phab-21g-protein-bar`, not `phab-21g-protein-bar-chocolate-brownie`; `retire_products.py` stops if `kept_instead` is not live. | Decision 9 now names `phab-21g-protein-bar`; confirm it is live during the dry run. |
| **I** | Phase 0 shown as pending. | Audit log Entries 100–101. | Marked complete. |

## 8. Open Items — User Decisions (answered 2026-12-13, audit log Entry 106)

| # | Item | Decision |
|---|---|---|
| 1 | Existing powder/gainer grouping violations | **Fix in Wave 5** (merge under one `g` key, retire old slugs, remove them from `seedCatalog.json`). |
| 2 | 104 unreviewed Nov-2 wave removals | **Out of scope** for this expansion. |
| 3 | Hiding stale live variants | **Small step added to `scripts/retire_products.py`**: an entry may carry `"variant_slugs": [...]` to hide only those variants of a product that stays live (backup first, refuses to hide every active variant). |
| 4 | Orphan `eat-better-co` brand row | **Delete it** (approved). Blocker found: `products.brand_id` is `REFERENCES brands(id) ON DELETE CASCADE` (`001_schema.sql`), and the retired old Eat Better Co product keeps its row, so deleting the brand would hard-delete that retired product. Proposed safe order: re-point the retired product to the `eat-better` brand, then delete the `eat-better-co` row. Awaiting confirmation (Rule 4). |

Original wording of the items:

1. **Existing powder/gainer cards break the grouping rule (Decision 7).** About 14 product lines are split into ~35 per-flavour cards, e.g. `optimum-nutrition-gold-standard-100-whey-protein` (grouped, 4 variants) **and** 4 separate cards for Double Rich Chocolate, Alphonso Mango, Vanilla Ice Cream and Unflavoured; Labrada Muscle Mass Gainer (3 cards); BigMuscles Smart Gainer / Xtreme Muscle Fusion (3 each); SuperYou fermented yeast protein (4). Fixing means merging readings under one `g` key, retiring the old slugs and removing them from `seedCatalog.json`. Decision needed: fix in Wave 1, fix in Wave 5, or leave as is.
2. **The other 104 products removed on Nov 3** (added by the Nov-2 waves) are still `TODO` in `2026-11-03-removed-products-review.json`; the plan only covers the 46 pre-wave candidates. Decision needed: review them, or mark them out of scope.
3. **Stale live variants (gap C).** No sanctioned tool hides a single variant. Options: a one-off SQL update in the Supabase SQL Editor (with a backup query first), or a small extension to `retire_products.py` (code change).
4. **Orphan brand rows** (e.g. `eat-better-co`) remain in the live `brands` table after the merge. Decision needed: leave, or remove by SQL once it has no products.
5. **Existing bug noticed, not in scope:** in `build_demo_catalog.py` the Amul exception checks `r_rec.get("handle")`, but `find_product()` never returns a `handle`, so the Amul blueberry shake never gets marketplace links. Affects the 2 Amul restores only by keeping them D2C-only, which matches the Amul rule.

