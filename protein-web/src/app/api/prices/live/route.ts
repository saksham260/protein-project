import { NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  LocationPrice,
  QuickCommercePlatform,
  RedirectLink,
} from "@/types/product";
import { PINCODE_PATTERN } from "@/lib/availability";
import { createServiceClient } from "@/lib/supabase/service";
import { resolvePincodeToCoords } from "@/lib/pincodeCoords";
import {
  extractAsinFromUrl,
  isDirectQuickCommerceUrl,
  MatchedStorePrice,
  VariantMatchTarget,
} from "@/lib/priceMatcher";
import {
  fetchApifyOffersForVariant,
  isApifyConfigured,
  PlatformLookupSpec,
} from "@/lib/apifyPrices";
import {
  buildLocationWrite,
  isMissingMigration018Column,
  LOCATION_PRICE_TTL_MS,
  locationSkipReason,
  withoutMigration018Columns,
} from "@/lib/livePriceRules";
import { LIVE_MATCH_SOURCE, savedPriceProblem } from "@/lib/savedPriceTrust";
import { isSearchRedirectUrl } from "@/lib/redirect";
import { clientIpFromHeaders, LiveLookupRateLimiter } from "@/lib/liveRateLimit";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const QUICK_PLATFORMS: QuickCommercePlatform[] = ["blinkit", "zepto", "instamart", "flipkart_minutes"];
// Dark stores the database cannot store yet (its platform CHECK constraint rejects them, e.g.
// flipkart_minutes before migration 019). Found when marking rows as refreshing, before any
// Apify call, so no credit is spent on a store whose result could not be saved. Kept in memory.
const platformsRejectedByDb = new Set<QuickCommercePlatform>();
const CHECK_VIOLATION = "23514";

const MAX_VARIANTS_PER_REQUEST = 4;
const AMAZON_KEYWORD_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // no ASIN saved yet: keyword search at most weekly
const AMAZON_MISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // Amazon listed nothing matching: try again next week
// Free Apify credit goes to dark stores first (owner decision, 15 Dec 2026): regular Amazon.in is
// not looked up live and keeps its last saved price. Set to true to look Amazon up again.
const AMAZON_LIVE_LOOKUPS_ENABLED = false;

// Per-visitor limits on lookups that spend Apify credit (one instance for the whole process).
const rateLimiter = new LiveLookupRateLimiter();
const LOCK_DURATION_MS = 2 * 60 * 1000; // 2 minutes

// In-process lock set guarding concurrent hits within the same Node worker
const inflightLocks = new Set<string>();
// Amazon lookups that found no matching listing, per variant (kept in memory: a miss must not
// overwrite the stored Amazon price or its price_last_checked, which feeds Google offer markup).
const amazonMissUntil = new Map<string, number>();
// Set once a write fails because migration 018 is not applied yet; later writes skip its columns.
let migration018Missing = false;

interface LivePriceRequestBody {
  variantIds?: unknown;
  pincode?: unknown;
  lat?: unknown;
  lon?: unknown;
}

interface DbVariantRow {
  id: string;
  product_id: string;
  variant_name: string;
  mrp_inr: number;
  net_weight_g: number;
  serving_size_g: number;
  servings_per_pack: number;
  protein_g: number;
  is_combo?: boolean | null;
  is_active?: boolean | null;
  product?:
    | {
        name?: string;
        slug?: string;
        is_active?: boolean | null;
        brand?: { name?: string } | Array<{ name?: string }>;
      }
    | Array<{
        name?: string;
        slug?: string;
        is_active?: boolean | null;
        brand?: { name?: string } | Array<{ name?: string }>;
      }>;
  redirect_links?: RedirectLink[];
}

function isTimestampFresh(iso: string | null | undefined, ttlMs: number, nowMs: number): boolean {
  if (!iso) return false;
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return false;
  return nowMs - ts < ttlMs;
}

function unpackProductInfo(row: DbVariantRow): {
  productName: string;
  productSlug: string | null;
  brandName: string;
} {
  const prod = Array.isArray(row.product) ? row.product[0] : row.product;
  const brandObj = prod?.brand
    ? Array.isArray(prod.brand)
      ? prod.brand[0]
      : prod.brand
    : undefined;
  return {
    productName: prod?.name?.trim() || row.variant_name,
    productSlug: prod?.slug?.trim() || null,
    brandName: brandObj?.name?.trim() || "",
  };
}

/**
 * Upsert or update a location_prices row. If migration 018 is not applied yet, the write is
 * retried without its columns (match_status, last_matched_at) so live prices keep working.
 */
async function writeLocationRow(
  db: SupabaseClient,
  row: Record<string, unknown>,
  mode: "upsert" | "update",
  key: { variantId: string; platform: QuickCommercePlatform; pincode: string }
): Promise<LocationPrice | null> {
  const run = async (payload: Record<string, unknown>) => {
    if (mode === "upsert") {
      return db
        .from("location_prices")
        .upsert(payload, { onConflict: "variant_id,platform,pincode" })
        .select("*");
    }
    return db
      .from("location_prices")
      .update(payload)
      .eq("variant_id", key.variantId)
      .eq("platform", key.platform)
      .eq("pincode", key.pincode)
      .select("*");
  };

  let payload = migration018Missing ? withoutMigration018Columns(row) : row;
  let { data, error } = await run(payload);
  if (error && !migration018Missing && isMissingMigration018Column(error)) {
    migration018Missing = true;
    console.warn("[live-prices]", JSON.stringify({ note: "migration 018 not applied; writing without match_status" }));
    payload = withoutMigration018Columns(row);
    ({ data, error } = await run(payload));
  }
  if (error) {
    console.warn("[live-prices]", JSON.stringify({ locationWriteError: error.message, ...key }));
    return null;
  }
  return data && data[0] ? (data[0] as LocationPrice) : null;
}

/**
 * POST /api/prices/live
 * Refreshes stale quick-commerce dark-store prices & delivery ETAs for the viewer's exact
 * 6-digit pincode (Blinkit, Zepto, Instamart) and nationwide Amazon India prices via Apify's
 * `quickcommerceapi~quickcommerce-prices` actor, persisting results in Supabase.
 * A lookup that finds no matching listing, or a store that doesn't answer, never erases the
 * last known price: it only records the outcome (match_status) and waits before retrying.
 */
export async function POST(request: NextRequest) {
  let body: LivePriceRequestBody;
  try {
    body = (await request.json()) as LivePriceRequestBody;
  } catch {
    return Response.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const rawIds = Array.isArray(body.variantIds) ? body.variantIds : [];
  const variantIds = [
    ...new Set(
      rawIds
        .filter((id): id is string => typeof id === "string" && UUID_RE.test(id.trim()))
        .map((id) => id.trim())
    ),
  ].slice(0, MAX_VARIANTS_PER_REQUEST);

  const pincode =
    typeof body.pincode === "string" && PINCODE_PATTERN.test(body.pincode.trim())
      ? body.pincode.trim()
      : "";
  const latHint = typeof body.lat === "number" ? body.lat : null;
  const lonHint = typeof body.lon === "number" ? body.lon : null;

  if (variantIds.length === 0) {
    return Response.json({
      status: "noop",
      refreshed: false,
      locationPrices: [],
      amazonLinks: [],
    });
  }

  const db = createServiceClient();
  if (!db || !isApifyConfigured()) {
    return Response.json({
      status: "unconfigured",
      refreshed: false,
      locationPrices: [],
      amazonLinks: [],
    });
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const lockUntilIso = new Date(nowMs + LOCK_DURATION_MS).toISOString();

  // 1. Load variant metadata + existing nationwide redirect_links
  // Use `*` on product_variants (matching src/lib/data.ts) so optional migration columns
  // such as `is_combo` never trigger a PostgREST 42703 undefined-column error.
  const { data: variantData, error: variantError } = await db
    .from("product_variants")
    .select(
      `
      *,
      product:products(name, slug, is_active, brand:brands(name)),
      redirect_links(*)
    `
    )
    .in("id", variantIds);

  if (variantError || !variantData || variantData.length === 0) {
    return Response.json({
      status: "noop",
      refreshed: false,
      locationPrices: [],
      amazonLinks: [],
    });
  }

  // Retired products and variants (is_active = false) are never looked up: their prices are not
  // shown anywhere. retire_products.py can retire a whole product or single variants.
  const variants = (variantData as unknown as DbVariantRow[]).filter((v) => {
    const prod = Array.isArray(v.product) ? v.product[0] : v.product;
    return v.is_active !== false && prod?.is_active !== false;
  });

  const ip = clientIpFromHeaders(request.headers);
  let rateLimited = false;

  // 2. Check existing location_prices for (variantIds, pincode)
  // IMPORTANT: If migration 017 hasn't been applied yet (`locError` present), skip
  // quick-commerce Apify calls so free monthly credits are never spent without persistent caching.
  let existingLocationRows: LocationPrice[] = [];
  let canPersistLocationPrices = false;
  // Store product IDs already matched for these variants at ANY pincode (Blinkit, Zepto and
  // Instamart IDs are the same everywhere): an item lookup skips fuzzy search matching.
  const rowsWithIds: LocationPrice[] = [];

  if (pincode) {
    const { data: locData, error: locError } = await db
      .from("location_prices")
      .select("*")
      .in("variant_id", variantIds)
      .eq("pincode", pincode);

    if (!locError) {
      canPersistLocationPrices = true;
      existingLocationRows = (locData ?? []) as LocationPrice[];

      const { data: idRows } = await db
        .from("location_prices")
        .select("*")
        .in("variant_id", variantIds)
        .not("external_id", "is", null);
      rowsWithIds.push(...((idRows ?? []) as LocationPrice[]));
    }
  }

  // A visitor may look up a few different pincodes a day; saved prices are still returned.
  const pincodeAllowed =
    Boolean(pincode) && canPersistLocationPrices && rateLimiter.allowPincode(ip, pincode, nowMs);
  if (pincode && canPersistLocationPrices && !pincodeAllowed) {
    rateLimited = true;
    console.warn("[live-prices]", JSON.stringify({ rateLimited: "pincodes_per_day", pincode }));
  }

  const coords = pincodeAllowed
    ? await resolvePincodeToCoords(pincode, { lat: latHint, lon: lonHint })
    : null;

  const returnedLocationPrices: LocationPrice[] = [...existingLocationRows];
  const returnedAmazonLinks: RedirectLink[] = [];
  const touchedSlugs = new Set<string>();
  let anyRefreshed = false;

  const upsertReturned = (saved: LocationPrice) => {
    const idx = returnedLocationPrices.findIndex(
      (r) => r.variant_id === saved.variant_id && r.platform === saved.platform
    );
    if (idx >= 0) returnedLocationPrices[idx] = saved;
    else returnedLocationPrices.push(saved);
  };

  // 3. Every variant is looked up at the same time (one Apify run each); a compare page with
  // four products no longer waits for four runs one after another.
  await Promise.all(
    variants.map(async (variant) => {
      const { productName, productSlug, brandName } = unpackProductInfo(variant);
      const target: VariantMatchTarget = {
        variantId: variant.id,
        brandName,
        productName,
        variantName: variant.variant_name,
        netWeightG: Number(variant.net_weight_g) || 0,
        servingsPerPack: Number(variant.servings_per_pack) || 1,
        mrpInr: Number(variant.mrp_inr) || 0,
        proteinG: Number(variant.protein_g) || undefined,
        isCombo: Boolean(variant.is_combo),
      };

      const baseLinks = variant.redirect_links ?? [];
      const specsToFetch: PlatformLookupSpec[] = [];
      const lockedMemKeys: string[] = [];
      const qcPlatformsRefreshing: QuickCommercePlatform[] = [];
      let refreshingAmazonLink: RedirectLink | null = null;

      // A. Collect quick-commerce platforms due for a lookup for this variant + pincode
      if (pincode && canPersistLocationPrices && coords) {
        for (const platform of QUICK_PLATFORMS) {
          const existingLoc = existingLocationRows.find(
            (r) => r.variant_id === variant.id && r.platform === platform
          );
          if (locationSkipReason(existingLoc, nowMs) !== null) continue;
          if (platformsRejectedByDb.has(platform)) continue;

          const memLockKey = `qc:${variant.id}:${platform}:${pincode}`;
          if (inflightLocks.has(memLockKey)) continue;

          inflightLocks.add(memLockKey);
          lockedMemKeys.push(memLockKey);
          qcPlatformsRefreshing.push(platform);

          const basePlatformLink = baseLinks.find((l) => l.platform === platform);
          // An id or link from a row that fails today's rules may be a lookalike's: search instead.
          const trustedLoc = existingLoc && !savedPriceProblem(existingLoc, target) ? existingLoc : undefined;
          const idFromOtherArea = rowsWithIds.find(
            (r) => r.variant_id === variant.id && r.platform === platform && !savedPriceProblem(r, target)
          )?.external_id;
          const directRef =
            trustedLoc?.external_id ||
            idFromOtherArea ||
            trustedLoc?.deep_link_url ||
            (isDirectQuickCommerceUrl(platform, basePlatformLink?.url)
              ? basePlatformLink!.url
              : null);

          specsToFetch.push({ platform, directRef });
        }
      }

      // B. Check nationwide Amazon link for this variant
      const amazonLink = baseLinks.find((l) => l.platform === "amazon");
      if (amazonLink) {
        const existingAsin = amazonLink.external_id || extractAsinFromUrl(amazonLink.url);
        const ttl = existingAsin ? LOCATION_PRICE_TTL_MS : AMAZON_KEYWORD_COOLDOWN_MS;
        const isFresh = isTimestampFresh(amazonLink.price_last_checked, ttl, nowMs);
        const missCoolingDown = (amazonMissUntil.get(variant.id) ?? 0) > nowMs;
        const amzLockKey = `amz:${variant.id}`;

        if (!AMAZON_LIVE_LOOKUPS_ENABLED || isFresh || missCoolingDown) {
          returnedAmazonLinks.push(amazonLink);
        } else if (!inflightLocks.has(amzLockKey)) {
          inflightLocks.add(amzLockKey);
          lockedMemKeys.push(amzLockKey);
          refreshingAmazonLink = amazonLink;
          specsToFetch.push({
            platform: "amazon",
            directRef: existingAsin || null,
          });
        }
      }

      if (specsToFetch.length === 0) return;

      try {
        // Only lookups that will spend Apify credit count against the visitor's hourly allowance.
        if (!rateLimiter.tryConsumeVariant(ip, nowMs)) {
          rateLimited = true;
          console.warn("[live-prices]", JSON.stringify({ rateLimited: "variants_per_hour", variantId: variant.id }));
          return;
        }

        // Mark quick-commerce rows as being refreshed before calling Apify
        if (qcPlatformsRefreshing.length > 0 && pincode) {
          const lockResults = await Promise.allSettled(
            qcPlatformsRefreshing.map((platform) => {
              const existingLoc = existingLocationRows.find(
                (r) => r.variant_id === variant.id && r.platform === platform
              );
              return db.from("location_prices").upsert(
                {
                  variant_id: variant.id,
                  platform,
                  pincode,
                  price_inr: existingLoc?.price_inr ?? null,
                  mrp_inr: existingLoc?.mrp_inr ?? null,
                  in_stock: existingLoc?.in_stock ?? null,
                  delivery_eta: existingLoc?.delivery_eta ?? null,
                  deep_link_url: existingLoc?.deep_link_url ?? null,
                  external_id: existingLoc?.external_id ?? null,
                  source: existingLoc?.source ?? LIVE_MATCH_SOURCE,
                  price_last_checked: existingLoc?.price_last_checked ?? null,
                  refresh_locked_until: lockUntilIso,
                },
                { onConflict: "variant_id,platform,pincode" }
              );
            })
          );
          lockResults.forEach((result, i) => {
            const platform = qcPlatformsRefreshing[i];
            if (result.status === "fulfilled" && result.value.error?.code === CHECK_VIOLATION) {
              platformsRejectedByDb.add(platform);
              console.warn(
                "[live-prices]",
                JSON.stringify({ platform, note: "database rejects this store (apply migration 019); its live lookups are skipped until restart" })
              );
            }
          });
        }
        // Stores the database just refused are not looked up, so no credit is spent on them.
        const specsToRun = specsToFetch.filter(
          (spec) => spec.platform === "amazon" || !platformsRejectedByDb.has(spec.platform)
        );

        // Saves one dark store's result as soon as that store answers.
        const persistQuickCommerce = async (
          platform: QuickCommercePlatform,
          offer: MatchedStorePrice | null
        ): Promise<void> => {
          const existingLoc = existingLocationRows.find(
            (r) => r.variant_id === variant.id && r.platform === platform
          );
          const write = buildLocationWrite(existingLoc, offer, nowIso);
          const key = { variantId: variant.id, platform, pincode };

          const saved =
            write.kind === "matched"
              ? await writeLocationRow(db, { variant_id: variant.id, platform, pincode, ...write.fields }, "upsert", key)
              : await writeLocationRow(db, write.fields, "update", key);

          if (saved) {
            upsertReturned(saved);
            anyRefreshed = true;
          }

          if (write.kind !== "matched") return;
          const nextPrice = write.fields.price_inr;

          if (
            nextPrice !== null &&
            (existingLoc?.price_inr !== nextPrice || existingLoc?.in_stock !== write.fields.in_stock)
          ) {
            await db.from("price_history").insert({
              variant_id: variant.id,
              platform,
              price_inr: nextPrice,
              in_stock: write.fields.in_stock,
              source: "apify",
              recorded_at: nowIso,
            });
          }

          // Save the store's product page on the nationwide store link (it was a search URL),
          // so the store button opens the product for everyone, not a search.
          const baseLink = baseLinks.find((l) => l.platform === platform);
          const productUrl = write.fields.deep_link_url;
          if (
            baseLink &&
            productUrl &&
            isSearchRedirectUrl(baseLink.url) &&
            isDirectQuickCommerceUrl(platform, productUrl)
          ) {
            const { error: linkError } = await db
              .from("redirect_links")
              .update({ url: productUrl, external_id: write.fields.external_id })
              .eq("id", baseLink.id);
            if (!linkError && productSlug) touchedSlugs.add(productSlug);
          }
        };

        // Saves the nationwide Amazon result (only runs when AMAZON_LIVE_LOOKUPS_ENABLED).
        const persistAmazon = async (offer: MatchedStorePrice | null): Promise<void> => {
          const amazonToRefresh = refreshingAmazonLink;
          if (!amazonToRefresh) return;
          if (offer && !offer.matched) {
            // Amazon listed nothing matching: keep the stored price and its timestamp untouched.
            amazonMissUntil.set(variant.id, nowMs + AMAZON_MISS_COOLDOWN_MS);
            returnedAmazonLinks.push(amazonToRefresh);
          } else if (offer) {
            const previousPrice =
              amazonToRefresh.platform_price_inr != null
                ? Number(amazonToRefresh.platform_price_inr)
                : null;
            const plausibleJump =
              offer.priceInr === null ||
              !previousPrice ||
              previousPrice <= 0 ||
              Math.abs(offer.priceInr - previousPrice) / previousPrice <= 0.5;

            if (plausibleJump) {
              const nextPrice =
                offer.priceInr !== null
                  ? offer.priceInr
                  : offer.inStock === false
                  ? previousPrice
                  : null;

              const updateFields: Record<string, unknown> = {
                platform_price_inr: nextPrice,
                in_stock: offer.inStock,
                price_last_checked: nowIso,
              };
              if (offer.externalId) {
                updateFields.external_id = offer.externalId;
              }
              if (offer.productUrl) {
                updateFields.url = offer.productUrl;
              }

              const { data: updatedAmzRows } = await db
                .from("redirect_links")
                .update(updateFields)
                .eq("id", amazonToRefresh.id)
                .select("*");

              if (updatedAmzRows && updatedAmzRows[0]) {
                returnedAmazonLinks.push(updatedAmzRows[0] as RedirectLink);
                anyRefreshed = true;
                if (productSlug) touchedSlugs.add(productSlug);
              }

              if (nextPrice !== null || offer.inStock === false) {
                const d2cLink = baseLinks.find((l) => l.platform === "d2c");
                const nationwidePrices = [
                  d2cLink && d2cLink.in_stock !== false && d2cLink.platform_price_inr
                    ? Number(d2cLink.platform_price_inr)
                    : null,
                  offer.inStock !== false && nextPrice ? Number(nextPrice) : null,
                ].filter((p): p is number => p !== null && p > 0);

                const bestPrice =
                  nationwidePrices.length > 0 ? Math.min(...nationwidePrices) : null;
                const packProtein =
                  variant.serving_size_g > 0
                    ? (Number(variant.protein_g) * Number(variant.net_weight_g)) /
                      Number(variant.serving_size_g)
                    : Number(variant.protein_g);
                const bestCost =
                  bestPrice !== null && packProtein > 0
                    ? Number((bestPrice / packProtein).toFixed(2))
                    : null;

                await db
                  .from("product_variants")
                  .update({
                    best_price_inr: bestPrice,
                    best_cost_per_g_protein: bestCost,
                  })
                  .eq("id", variant.id);
              }
            }
          }
        };

        // One Apify lookup per store, all started at once: each store's price is saved the moment
        // that store answers, so a slow or failing store no longer holds back the others. The
        // actor bills per result row, so this costs the same as one batched call.
        await Promise.all(
          specsToRun.map(async (spec) => {
            const offers = await fetchApifyOffersForVariant(target, [spec], {
              pincode: pincode || undefined,
              coords,
            });
            const offer = offers[spec.platform] ?? null;
            if (spec.platform === "amazon") await persistAmazon(offer);
            else await persistQuickCommerce(spec.platform, offer);
          })
        );
      } finally {
        for (const k of lockedMemKeys) {
          inflightLocks.delete(k);
        }
      }
    })
  );

  if (touchedSlugs.size > 0) {
    for (const slug of touchedSlugs) {
      revalidatePath(`/product/${slug}`);
    }
    revalidatePath("/api/catalog");
  }

  return Response.json({
    status: "ok",
    refreshed: anyRefreshed,
    rateLimited,
    locationPrices: returnedLocationPrices,
    amazonLinks: returnedAmazonLinks,
  });
}
