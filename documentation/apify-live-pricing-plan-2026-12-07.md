# Implementation Plan: Revert Mindcase + Integrate Apify Free-Tier Live Pricing, Delivery ETAs & 6-Hourly D2C Poller

Date: 2026-12-07 · Status: Implemented (Steps 1–12 completed)

## Execution Rules for the Implementing Agent
1. **Follow Steps 1 through 12 in exact sequential order.** Every file path, function signature, SQL column, and UI rule is specified explicitly—do not invent extra endpoints, crowd-pricing inputs, or extra dependencies.
2. **Keep backend cache timestamps, remove only UI timestamp text:** Keep `price_last_checked` in the database (`location_prices`, `redirect_links`) and backend 6-hour TTL checks. Remove **only** the frontend display of `"checked X ago"` / `"as of ..."` across UI components, and do **not** delete `formatTimeAgo` or `formatDateTime` from `protein-web/src/lib/utils.ts` (unit tests in `src/lib/utils.test.ts` import them).
3. **Strict Git & Test Safety:** Do **not** run `git commit`, `git push`, or test runners unless the user explicitly instructs you to. Running `tsc --noEmit` for static type verification is allowed and required in Step 11.
4. **Audit Log:** After completing implementation, append a detailed entry to `documentation/session-audit-log.md`.

---

## Locked Requirements Summary

| Requirement | Locked Decision |
| :--- | :--- |
| **Mindcase API Revert** | Delete `src/lib/mindcase.ts` and remove all Mindcase references from `017_location_prices.sql`, `src/app/api/prices/live/route.ts`, `src/lib/pincodeCoords.ts`, and `.env.local.example`. |
| **Primary Live Price Engine** | **Apify Free Plan** ($5.00/month recurring free credits, ₹0, no credit card) calling Actor `quickcommerceapi~quickcommerce-prices` (`PAY_PER_EVENT`). Covers **Blinkit**, **Zepto**, **Swiggy Instamart** (pincode-exact), and **Amazon India** (nationwide) in batched calls. |
| **Brand Store (`d2c`) Engine** | Existing free **6-hourly GitHub Actions D2C poller** (`.github/workflows/poll-d2c-prices.yml`). No crowd-submitted price input. |
| **Crowd Stock Availability** | Keep existing quick-commerce stock availability reporting as-is (`MIN_REPORTS_TO_TRUST = 2`). |
| **Cache TTL** | **6 hours** (`6 * 60 * 60 * 1000` ms) for cached Apify prices (`24h` cooldown only when an unmapped Amazon `/s?k=` keyword search finds zero match). |
| **Views Triggering Live Fetch** | **All 3 high-intent views**: Product Detail (`RedirectButtons.tsx`), Cart Drawer (`CartDrawer.tsx`), and Compare Page (`CompareClient.tsx`). `ProductCard.tsx` reads the shared pincode cache from Supabase in 1 batch query without firing Apify calls. |
| **Delivery ETA & Timestamps** | **Show delivery time** (e.g., `9 mins`) on quick-commerce offers when returned by Apify, and **remove `"checked _ hours ago"` / `"as of ..."` from everywhere in the UI**. |
| **Supabase SQL State** | Migration `017_location_prices.sql` has **not** been executed on Supabase yet, so edit `017_location_prices.sql` directly in place. |

---

## Step-by-Step Implementation Instructions

### Step 1 — Update Database Migration `supabase/migrations/017_location_prices.sql`
Modify `supabase/migrations/017_location_prices.sql` in place:
1. Add `delivery_eta TEXT,` right after `in_stock BOOLEAN,`.
2. Change `source TEXT NOT NULL DEFAULT 'mindcase',` to `source TEXT NOT NULL DEFAULT 'apify',`.

### Step 2 — Add `delivery_eta` to TypeScript Types (`protein-web/src/types/product.ts`)
Add `delivery_eta?: string | null;` to `LocationPrice` in `protein-web/src/types/product.ts`.

### Step 3 — Extract Provider-Neutral Matcher (`protein-web/src/lib/priceMatcher.ts`) & Delete `mindcase.ts`
1. Create `protein-web/src/lib/priceMatcher.ts` (`server-only`) exporting `VariantMatchTarget`, `MatchedStorePrice` (including `matched: boolean` and `deliveryEta: string | null`), `extractAsinFromUrl`, `isDirectQuickCommerceUrl`, `parseCurrencyNumber`, `extractWeightsInGrams`, `scoreCandidate`, and `buildSearchQuery`.
2. Delete `protein-web/src/lib/mindcase.ts`.
3. Update the JSDoc comment on line 25 of `protein-web/src/lib/pincodeCoords.ts` to reference Apify `quickcommerceapi~quickcommerce-prices` instead of Mindcase.

### Step 4 — Create Apify Multi-Store Client (`protein-web/src/lib/apifyPrices.ts`)
Create `protein-web/src/lib/apifyPrices.ts` (`server-only`):
- Calls `POST https://api.apify.com/v2/acts/quickcommerceapi~quickcommerce-prices/run-sync-get-dataset-items?timeout=45&maxTotalChargeUsd=0.025` with header `Authorization: Bearer ${process.env.APIFY_API_TOKEN}`.
- Maps internal platforms to exact case-sensitive Apify enum strings: `blinkit -> "BlinkIt"`, `zepto -> "Zepto"`, `instamart -> "Swiggy"`, `amazon -> "Amazon"`.
- Always sends `latitude` and `longitude` (required by the Actor's JSON schema, falling back to `{ lat: 28.6139, lon: 77.209 }` for pincode-less Amazon checks).
- Uses `mode: "items"` for platforms with saved `external_id` (`BlinkIt:<id>`, `Zepto:<id>`, `Swiggy:<id>`) or direct URLs, and `mode: "search"` (`maxResultsPerPlatform: 4`) for unmapped platforms (and as automatic fallback if a saved item ID returns `not_found`).
- Extracts `deliveryEta` from quick-commerce rows, skips charging/retries on `402`/`403` free-quota exhaustion via a 30-minute cooldown, and saves resolved `externalId` + direct `productUrl`.

### Step 5 — Update `/api/prices/live` Route (`protein-web/src/app/api/prices/live/route.ts`)
- Replace all `@/lib/mindcase` imports with `@/lib/priceMatcher` and `@/lib/apifyPrices`.
- Check `isApifyConfigured()` instead of `isMindcaseConfigured()`.
- Keep `CACHE_TTL_MS = 6 * 60 * 60 * 1000` (6 hours).
- Batch all stale, unlocked platforms per variant into a single `fetchApifyOffersForVariant()` call, persist `delivery_eta` and `source: "apify"` to `location_prices` and `price_history`, update `redirect_links` + `product_variants.best_price_inr` for Amazon, and trigger `revalidatePath()`.

### Step 6 — Include `delivery_eta` in `useLocationPrices.ts` & `redirect.ts`
- Add `delivery_eta` to the `.select(...)` column list in `protein-web/src/hooks/useLocationPrices.ts`.
- Add `deliveryEta: string | null` to `ResolvedStoreOffer` in `protein-web/src/lib/redirect.ts` (populated for in-stock quick-commerce offers from `loc?.delivery_eta ?? null`), and add unit test coverage in `protein-web/src/lib/redirect.test.ts`.

### Step 7 — Remove `"checked _ hours ago"` & Show Delivery Time in `RedirectButtons.tsx`
- Remove `formatTimeAgo` and `AMAZON_PRICE_NOTE` imports/usages in `protein-web/src/components/product/RedirectButtons.tsx`.
- Update `offerSubtitle()`:
  - Out of stock: ``offer.price !== null ? `Out of stock · ${formatPrice(offer.price)}` : "Out of stock"``
  - Priced in-stock: ``offer.deliveryEta ? `${formatPrice(offer.price)} · ⚡ ${offer.deliveryEta}` : formatPrice(offer.price)``
  - Unpriced quick-commerce: prepend ``⚡ ${offer.deliveryEta} · `` when `offer.deliveryEta` exists.

### Step 8 — Remove `"checked _ hours ago"` & Show Delivery Time in `CartDrawer.tsx`
- Remove `formatTimeAgo` import and `checkedNote` tooltip from `protein-web/src/components/cart/CartDrawer.tsx`.
- Render `· {offer.deliveryEta}` inside in-stock quick-commerce buy chips when `offer.deliveryEta` is present.

### Step 9 — Remove `"checked _ hours ago"` & Show Delivery Time in `CompareClient.tsx`
- Remove `formatTimeAgo` import and `checkedLabel` tooltip from `protein-web/src/app/compare/CompareClient.tsx`.
- Render `· {offer.deliveryEta}` beside the store name inside the `"Where to buy"` table row when `!isOutOfStock && offer.deliveryEta`.

### Step 10 — Update `.env.local.example` & Enable 6-Hourly D2C Cron
- Replace `MINDCASE_API_KEY` with `APIFY_API_TOKEN=apify_api_your-token-here` in `protein-web/.env.local.example`.
- Uncomment `schedule: - cron: "15 */6 * * *"` in `.github/workflows/poll-d2c-prices.yml`.

### Step 11 — Static Verification
1. Confirm 0 matches for `mindcase` across `supabase/`, `protein-web/src/`, and `protein-web/.env.local.example`.
2. Confirm 0 matches for `formatTimeAgo` or `checked ` across `RedirectButtons.tsx`, `CartDrawer.tsx`, and `CompareClient.tsx` (while leaving `formatTimeAgo` in `src/lib/utils.ts` intact for `utils.test.ts`).
3. Run `.\node_modules\.bin\tsc.cmd --noEmit` in `protein-web` and confirm exit code `0`.

### Step 12 — Update `documentation/session-audit-log.md`
Append a complete audit log entry documenting all files touched and verification results.
