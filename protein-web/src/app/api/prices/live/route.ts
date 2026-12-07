import { NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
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
  VariantMatchTarget,
} from "@/lib/priceMatcher";
import {
  fetchApifyOffersForVariant,
  isApifyConfigured,
  PlatformLookupSpec,
} from "@/lib/apifyPrices";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const QUICK_PLATFORMS: QuickCommercePlatform[] = ["blinkit", "zepto", "instamart"];

const MAX_VARIANTS_PER_REQUEST = 4;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const AMAZON_KEYWORD_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 hours when no ASIN is mapped yet
const LOCK_DURATION_MS = 2 * 60 * 1000; // 2 minutes

// In-process lock set guarding concurrent hits within the same Node worker
const inflightLocks = new Set<string>();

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
  product?:
    | {
        name?: string;
        slug?: string;
        brand?: { name?: string } | Array<{ name?: string }>;
      }
    | Array<{
        name?: string;
        slug?: string;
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

function isLocked(lockedUntilIso: string | null | undefined, nowMs: number): boolean {
  if (!lockedUntilIso) return false;
  const ts = new Date(lockedUntilIso).getTime();
  return !Number.isNaN(ts) && ts > nowMs;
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
 * POST /api/prices/live
 * Refreshes stale (>6h) quick-commerce dark-store prices & delivery ETAs for the viewer's
 * exact 6-digit pincode (Blinkit, Zepto, Instamart) and nationwide Amazon India prices via
 * Apify's free-tier `quickcommerceapi~quickcommerce-prices` actor, persisting results in Supabase.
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
      product:products(name, slug, brand:brands(name)),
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

  const variants = variantData as unknown as DbVariantRow[];

  // 2. Check existing location_prices for (variantIds, pincode)
  // IMPORTANT: If migration 017 hasn't been applied yet (`locError` present), skip
  // quick-commerce Apify calls so free monthly credits are never spent without persistent caching.
  let existingLocationRows: LocationPrice[] = [];
  let canPersistLocationPrices = false;

  if (pincode) {
    const { data: locData, error: locError } = await db
      .from("location_prices")
      .select("*")
      .in("variant_id", variantIds)
      .eq("pincode", pincode);

    if (!locError) {
      canPersistLocationPrices = true;
      existingLocationRows = (locData ?? []) as LocationPrice[];
    }
  }

  const coords =
    pincode && canPersistLocationPrices
      ? await resolvePincodeToCoords(pincode, { lat: latHint, lon: lonHint })
      : null;

  const returnedLocationPrices: LocationPrice[] = [...existingLocationRows];
  const returnedAmazonLinks: RedirectLink[] = [];
  const touchedSlugs = new Set<string>();
  let anyRefreshed = false;

  for (const variant of variants) {
    const { productName, productSlug, brandName } = unpackProductInfo(variant);
    const target: VariantMatchTarget = {
      variantId: variant.id,
      brandName,
      productName,
      variantName: variant.variant_name,
      netWeightG: Number(variant.net_weight_g) || 0,
      servingsPerPack: Number(variant.servings_per_pack) || 1,
      mrpInr: Number(variant.mrp_inr) || 0,
      isCombo: Boolean(variant.is_combo),
    };

    const baseLinks = variant.redirect_links ?? [];
    const specsToFetch: PlatformLookupSpec[] = [];
    const lockedMemKeys: string[] = [];
    const qcPlatformsRefreshing: QuickCommercePlatform[] = [];
    let refreshingAmazonLink: RedirectLink | null = null;

    // A. Collect stale, unlocked quick-commerce platforms for this variant + pincode
    if (pincode && canPersistLocationPrices && coords) {
      for (const platform of QUICK_PLATFORMS) {
        const existingLoc = existingLocationRows.find(
          (r) => r.variant_id === variant.id && r.platform === platform
        );
        if (existingLoc && isTimestampFresh(existingLoc.price_last_checked, CACHE_TTL_MS, nowMs)) {
          continue;
        }
        if (existingLoc && isLocked(existingLoc.refresh_locked_until, nowMs)) {
          continue;
        }

        const memLockKey = `qc:${variant.id}:${platform}:${pincode}`;
        if (inflightLocks.has(memLockKey)) continue;

        inflightLocks.add(memLockKey);
        lockedMemKeys.push(memLockKey);
        qcPlatformsRefreshing.push(platform);

        const basePlatformLink = baseLinks.find((l) => l.platform === platform);
        const directRef =
          existingLoc?.external_id ||
          existingLoc?.deep_link_url ||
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
      const ttl = existingAsin ? CACHE_TTL_MS : AMAZON_KEYWORD_COOLDOWN_MS;
      const isFresh = isTimestampFresh(amazonLink.price_last_checked, ttl, nowMs);
      const amzLockKey = `amz:${variant.id}`;

      if (isFresh) {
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

    if (specsToFetch.length === 0) continue;

    try {
      // Acquire DB refresh locks on quick-commerce rows before calling Apify
      if (qcPlatformsRefreshing.length > 0 && pincode) {
        await Promise.allSettled(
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
                source: existingLoc?.source ?? "apify",
                price_last_checked: existingLoc?.price_last_checked ?? null,
                refresh_locked_until: lockUntilIso,
              },
              { onConflict: "variant_id,platform,pincode" }
            );
          })
        );
      }

      // Single batched Apify execution covering all stale platforms for this variant
      const offersByPlatform = await fetchApifyOffersForVariant(target, specsToFetch, {
        pincode: pincode || undefined,
        coords,
      });

      // Persist quick-commerce results
      for (const platform of qcPlatformsRefreshing) {
        const existingLoc = existingLocationRows.find(
          (r) => r.variant_id === variant.id && r.platform === platform
        );
        const offer = offersByPlatform[platform] ?? null;

        if (!offer) {
          await db
            .from("location_prices")
            .update({ refresh_locked_until: null })
            .eq("variant_id", variant.id)
            .eq("platform", platform)
            .eq("pincode", pincode);
          continue;
        }

        const nextPrice =
          offer.priceInr !== null
            ? offer.priceInr
            : offer.inStock === false
            ? existingLoc?.price_inr ?? null
            : null;

        const nextEta =
          offer.inStock === false
            ? null
            : offer.deliveryEta ?? (offer.matched ? existingLoc?.delivery_eta ?? null : null);

        const upsertPayload = {
          variant_id: variant.id,
          platform,
          pincode,
          price_inr: nextPrice,
          mrp_inr: offer.mrpInr ?? existingLoc?.mrp_inr ?? null,
          in_stock: offer.inStock,
          delivery_eta: nextEta,
          deep_link_url: offer.productUrl ?? existingLoc?.deep_link_url ?? null,
          external_id: offer.externalId ?? existingLoc?.external_id ?? null,
          source: "apify",
          price_last_checked: nowIso,
          refresh_locked_until: null,
        };

        const { data: savedRows } = await db
          .from("location_prices")
          .upsert(upsertPayload, { onConflict: "variant_id,platform,pincode" })
          .select("*");

        if (savedRows && savedRows[0]) {
          const saved = savedRows[0] as LocationPrice;
          const idx = returnedLocationPrices.findIndex(
            (r) => r.variant_id === variant.id && r.platform === platform
          );
          if (idx >= 0) returnedLocationPrices[idx] = saved;
          else returnedLocationPrices.push(saved);
          anyRefreshed = true;
        }

        if (
          nextPrice !== null &&
          (existingLoc?.price_inr !== nextPrice || existingLoc?.in_stock !== offer.inStock)
        ) {
          await db.from("price_history").insert({
            variant_id: variant.id,
            platform,
            price_inr: nextPrice,
            in_stock: offer.inStock,
            source: "apify",
            recorded_at: nowIso,
          });
        }
      }

      // Persist nationwide Amazon result
      if (refreshingAmazonLink) {
        const offer = offersByPlatform.amazon ?? null;
        if (offer) {
          const previousPrice =
            refreshingAmazonLink.platform_price_inr != null
              ? Number(refreshingAmazonLink.platform_price_inr)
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
              .eq("id", refreshingAmazonLink.id)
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
      }
    } finally {
      for (const k of lockedMemKeys) {
        inflightLocks.delete(k);
      }
    }
  }

  if (touchedSlugs.size > 0) {
    for (const slug of touchedSlugs) {
      revalidatePath(`/product/${slug}`);
    }
    revalidatePath("/api/catalog");
  }

  return Response.json({
    status: "ok",
    refreshed: anyRefreshed,
    locationPrices: returnedLocationPrices,
    amazonLinks: returnedAmazonLinks,
  });
}
