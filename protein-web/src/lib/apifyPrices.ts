import "server-only";
import { QuickCommercePlatform } from "@/types/product";
import {
  buildSearchQuery,
  extractAsinFromUrl,
  isDirectQuickCommerceUrl,
  MatchedStorePrice,
  parseCurrencyNumber,
  scoreCandidate,
  VariantMatchTarget,
} from "@/lib/priceMatcher";

export type LiveFetchPlatform = QuickCommercePlatform | "amazon";
type ApifyPlatformName = "BlinkIt" | "Zepto" | "Swiggy" | "Amazon";

const APIFY_SYNC_URL =
  "https://api.apify.com/v2/acts/quickcommerceapi~quickcommerce-prices/run-sync-get-dataset-items?timeout=45&maxTotalChargeUsd=0.025";

const DEFAULT_INDIA_COORDS = { lat: 28.6139, lon: 77.209 };

const TO_APIFY_PLATFORM: Record<LiveFetchPlatform, ApifyPlatformName> = {
  blinkit: "BlinkIt",
  zepto: "Zepto",
  instamart: "Swiggy",
  amazon: "Amazon",
};

const FROM_APIFY_PLATFORM: Record<string, LiveFetchPlatform | undefined> = {
  blinkit: "blinkit",
  zepto: "zepto",
  swiggy: "instamart",
  "swiggy instamart": "instamart",
  instamart: "instamart",
  amazon: "amazon",
};

// Short cooldown if the monthly free $5.00 Apify quota is exhausted (HTTP 402/403)
let quotaExhaustedUntilMs = 0;
const QUOTA_COOLDOWN_MS = 30 * 60 * 1000; // 30 minutes

export function isApifyConfigured(): boolean {
  const token = process.env.APIFY_API_TOKEN?.trim() ?? "";
  return token.length >= 15 && !token.includes("your-token") && !token.includes("placeholder");
}

interface ApifyDatasetRow {
  mode?: string;
  status?: "ok" | "no_results" | "not_found" | "not_available" | "error" | string;
  platform?: string;
  productId?: string | number | null;
  name?: string | null;
  brand?: string | null;
  quantity?: string | null;
  price?: number | string | null;
  mrp?: number | string | null;
  currency?: string | null;
  available?: boolean | null;
  inventory?: number | null;
  deliveryEta?: string | null;
  url?: string | null;
}

async function runApifyActor(input: Record<string, unknown>): Promise<ApifyDatasetRow[] | null> {
  if (!isApifyConfigured()) return null;
  if (Date.now() < quotaExhaustedUntilMs) return null;

  const token = process.env.APIFY_API_TOKEN!.trim();
  try {
    const res = await fetch(APIFY_SYNC_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(input),
      cache: "no-store",
    });

    if (res.status === 402 || res.status === 403) {
      quotaExhaustedUntilMs = Date.now() + QUOTA_COOLDOWN_MS;
      return null;
    }
    if (!res.ok) return null;

    const rows = (await res.json()) as unknown;
    return Array.isArray(rows) ? (rows as ApifyDatasetRow[]) : null;
  } catch {
    return null;
  }
}

export interface PlatformLookupSpec {
  platform: LiveFetchPlatform;
  /** Optional saved external ID (e.g. "BlinkIt:160" or 10-char ASIN) or direct product URL */
  directRef?: string | null;
}

function resolveDirectItemRef(spec: PlatformLookupSpec): string | null {
  const raw = spec.directRef?.trim();
  if (!raw) return null;

  if (spec.platform === "amazon") {
    const asin = extractAsinFromUrl(raw);
    return asin ? `https://www.amazon.in/dp/${asin}` : null;
  }

  const apifyName = TO_APIFY_PLATFORM[spec.platform];
  if (raw.startsWith(`${apifyName}:`)) return raw;
  if (isDirectQuickCommerceUrl(spec.platform, raw)) return raw;
  if (/^[A-Za-z0-9_-]{2,40}$/.test(raw) && !raw.startsWith("http")) {
    return `${apifyName}:${raw}`;
  }
  return null;
}

function pickBestRowForPlatform(
  platform: LiveFetchPlatform,
  target: VariantMatchTarget,
  rows: ApifyDatasetRow[],
  isDirectUrlFetch: boolean,
  fallbackUrl?: string | null
): MatchedStorePrice | null {
  // If every row for this platform reported status === "error", treat as transient failure (null)
  const platformRows = rows.filter(
    (r) => FROM_APIFY_PLATFORM[(r.platform ?? "").trim().toLowerCase()] === platform
  );
  if (platformRows.length > 0 && platformRows.every((r) => r.status === "error")) {
    return null;
  }

  let bestRow: ApifyDatasetRow | null = null;
  let bestScore = -1;

  for (const row of platformRows) {
    if (row.status && row.status !== "ok") continue;
    if (row.currency && row.currency.toUpperCase() !== "INR") continue;

    const price = parseCurrencyNumber(row.price);
    const inStock =
      typeof row.available === "boolean"
        ? row.available
        : typeof row.inventory === "number"
        ? row.inventory > 0
        : price !== null
        ? true
        : null;

    if (price === null && inStock !== false) continue;

    const score = scoreCandidate(target, {
      title: row.name ?? "",
      brand: row.brand ?? "",
      packSizeText: row.quantity ?? "",
      price,
      inStock,
      isDirectUrlFetch,
    });

    if (score > bestScore) {
      bestScore = score;
      bestRow = row;
    }
  }

  if (!bestRow || bestScore < 0) {
    return {
      matched: false,
      priceInr: null,
      mrpInr: null,
      inStock: null,
      deliveryEta: null,
      productUrl: null,
      externalId: null,
    };
  }

  const price = parseCurrencyNumber(bestRow.price);
  const inStock =
    typeof bestRow.available === "boolean"
      ? bestRow.available
      : typeof bestRow.inventory === "number"
      ? bestRow.inventory > 0
      : price !== null
      ? true
      : null;

  const rawEta = typeof bestRow.deliveryEta === "string" ? bestRow.deliveryEta.trim() : "";
  const deliveryEta = platform !== "amazon" && rawEta ? rawEta : null;

  const rawId = bestRow.productId != null ? String(bestRow.productId).trim() : "";
  const rawUrl = typeof bestRow.url === "string" && bestRow.url.startsWith("http") ? bestRow.url.trim() : null;

  if (platform === "amazon") {
    const asin = extractAsinFromUrl(rawId) ?? extractAsinFromUrl(rawUrl) ?? extractAsinFromUrl(fallbackUrl);
    return {
      matched: true,
      priceInr: price,
      mrpInr: parseCurrencyNumber(bestRow.mrp),
      inStock,
      deliveryEta: null,
      productUrl: asin ? `https://www.amazon.in/dp/${asin}` : rawUrl ?? fallbackUrl ?? null,
      externalId: asin,
    };
  }

  const apifyName = TO_APIFY_PLATFORM[platform];
  return {
    matched: true,
    priceInr: price,
    mrpInr: parseCurrencyNumber(bestRow.mrp),
    inStock,
    deliveryEta,
    productUrl: rawUrl ?? fallbackUrl ?? null,
    externalId: rawId ? `${apifyName}:${rawId}` : null,
  };
}

/**
 * Fetches live prices, stock, and delivery ETAs across any subset of
 * (blinkit, zepto, instamart, amazon) for one variant using batched Apify calls.
 * Returns a map of platform -> MatchedStorePrice (or null when the API call itself failed).
 */
export async function fetchApifyOffersForVariant(
  target: VariantMatchTarget,
  specs: PlatformLookupSpec[],
  location?: { pincode?: string; coords?: { lat: number; lon: number } | null }
): Promise<Partial<Record<LiveFetchPlatform, MatchedStorePrice | null>>> {
  const results: Partial<Record<LiveFetchPlatform, MatchedStorePrice | null>> = {};
  if (specs.length === 0 || !isApifyConfigured()) return results;

  const coords = location?.coords ?? DEFAULT_INDIA_COORDS;
  const pincode = location?.pincode?.trim() || undefined;

  const directSpecs: Array<{ spec: PlatformLookupSpec; itemRef: string }> = [];
  const searchSpecs: PlatformLookupSpec[] = [];

  for (const spec of specs) {
    const itemRef = resolveDirectItemRef(spec);
    if (itemRef) directSpecs.push({ spec, itemRef });
    else searchSpecs.push(spec);
  }

  // 1. Batched direct item lookup (`mode: "items"`)
  if (directSpecs.length > 0) {
    const itemPayload: Record<string, unknown> = {
      mode: "items",
      itemIds: directSpecs.map((d) => d.itemRef),
      platforms: directSpecs.map((d) => TO_APIFY_PLATFORM[d.spec.platform]),
      latitude: coords.lat,
      longitude: coords.lon,
      ...(pincode ? { pincode } : {}),
    };

    const rows = await runApifyActor(itemPayload);
    for (const { spec, itemRef } of directSpecs) {
      if (rows === null) {
        results[spec.platform] = null;
      } else {
        const picked = pickBestRowForPlatform(
          spec.platform,
          target,
          rows,
          true,
          itemRef.startsWith("http") ? itemRef : null
        );
        // If a saved item ID went stale (`not_found`), fall back to search in this run
        if (picked && !picked.matched) {
          searchSpecs.push(spec);
        } else {
          results[spec.platform] = picked;
        }
      }
    }
  }

  // 2. Batched search lookup (`mode: "search"`, max 4 rows per platform)
  if (searchSpecs.length > 0) {
    const searchPayload: Record<string, unknown> = {
      mode: "search",
      queries: [buildSearchQuery(target)],
      platforms: searchSpecs.map((s) => TO_APIFY_PLATFORM[s.platform]),
      latitude: coords.lat,
      longitude: coords.lon,
      maxResultsPerPlatform: 5,
      ...(pincode ? { pincode } : {}),
    };

    const rows = await runApifyActor(searchPayload);
    for (const spec of searchSpecs) {
      results[spec.platform] =
        rows === null ? null : pickBestRowForPlatform(spec.platform, target, rows, false, null);
    }
  }

  return results;
}
