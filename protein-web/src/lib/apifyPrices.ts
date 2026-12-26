import "server-only";
import { QuickCommercePlatform } from "@/types/product";
import {
  buildSearchQuery,
  explainCandidate,
  extractAsinFromUrl,
  isDirectQuickCommerceUrl,
  MatchedStorePrice,
  parseCurrencyNumber,
  VariantMatchTarget,
} from "@/lib/priceMatcher";
import { createConcurrencyLimiter } from "@/lib/concurrencyLimit";

export type LiveFetchPlatform = QuickCommercePlatform | "amazon";
type ApifyPlatformName = "BlinkIt" | "Zepto" | "Swiggy" | "Minutes" | "Amazon";

const APIFY_SYNC_URL =
  "https://api.apify.com/v2/acts/quickcommerceapi~quickcommerce-prices/run-sync-get-dataset-items?timeout=45&maxTotalChargeUsd=0.025";

const DEFAULT_INDIA_COORDS = { lat: 28.6139, lon: 77.209 };

const TO_APIFY_PLATFORM: Record<LiveFetchPlatform, ApifyPlatformName> = {
  blinkit: "BlinkIt",
  zepto: "Zepto",
  instamart: "Swiggy",
  // Flipkart Minutes needs a 6-digit pincode (the route only looks up dark stores when one is set).
  flipkart_minutes: "Minutes",
  amazon: "Amazon",
};

const FROM_APIFY_PLATFORM: Record<string, LiveFetchPlatform | undefined> = {
  blinkit: "blinkit",
  zepto: "zepto",
  swiggy: "instamart",
  "swiggy instamart": "instamart",
  instamart: "instamart",
  minutes: "flipkart_minutes",
  "flipkart minutes": "flipkart_minutes",
  flipkart_minutes: "flipkart_minutes",
  amazon: "amazon",
};

// Each store is looked up in its own actor run, so one product page can start 3-4 runs at once.
// Apify's Free plan allows 5 concurrent runs; keep one spare. Extra lookups wait their turn.
const MAX_CONCURRENT_APIFY_RUNS = 4;
const limitApifyRuns = createConcurrencyLimiter(MAX_CONCURRENT_APIFY_RUNS);

// Short cooldown if the monthly free $5.00 Apify quota is exhausted (HTTP 402/403)
let quotaExhaustedUntilMs = 0;
const QUOTA_COOLDOWN_MS = 30 * 60 * 1000; // 30 minutes

// Actor pay-per-event prices (apify.com/quickcommerceapi/quickcommerce-prices, read 2026-12-15):
// $0.99 per 1,000 search results, $1.99 per 1,000 item lookups; error / no_results / not_found
// rows are not charged. Used only to log an estimate; the Apify console has the real bill.
const USD_PER_SEARCH_RESULT = 0.00099;
const USD_PER_ITEM_LOOKUP = 0.00199;
let spendDay = "";
let spendTodayUsd = 0;

/** Logs this call's estimated Apify cost and the running total for the UTC day (in this process). */
function logEstimatedSpend(mode: string, rows: ApifyDatasetRow[]): void {
  const chargedRows = rows.filter((r) => r.status === "ok").length;
  const callUsd = chargedRows * (mode === "items" ? USD_PER_ITEM_LOOKUP : USD_PER_SEARCH_RESULT);
  const today = new Date().toISOString().slice(0, 10);
  if (today !== spendDay) {
    spendDay = today;
    spendTodayUsd = 0;
  }
  spendTodayUsd += callUsd;
  console.info(
    "[live-prices]",
    JSON.stringify({
      apifySpend: { mode, rows: rows.length, chargedRows, estUsd: Number(callUsd.toFixed(5)), todayEstUsd: Number(spendTodayUsd.toFixed(4)) },
    })
  );
}

export function isApifyConfigured(): boolean {
  const token = process.env.APIFY_API_TOKEN?.trim() ?? "";
  return token.length >= 15 && !token.includes("your-token") && !token.includes("placeholder");
}

interface ApifyDatasetRow {
  mode?: string;
  query?: string | null;
  error?: string | null;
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

function runApifyActor(input: Record<string, unknown>): Promise<ApifyDatasetRow[] | null> {
  return limitApifyRuns(() => runApifyActorNow(input));
}

async function runApifyActorNow(input: Record<string, unknown>): Promise<ApifyDatasetRow[] | null> {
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
      // A run refused for too many concurrent runs or too much memory is temporary: treat it as
      // a store error (retried later), not as spent credit, so live prices are not paused.
      const body = await res.text().catch(() => "");
      if (/concurrent|memory/i.test(body)) {
        console.warn(
          "[live-prices]",
          JSON.stringify({ apifyHttpStatus: res.status, note: "run refused for account limits (concurrency/memory); not paused", detail: body.slice(0, 200) })
        );
        return null;
      }
      quotaExhaustedUntilMs = Date.now() + QUOTA_COOLDOWN_MS;
      console.warn(
        "[live-prices]",
        JSON.stringify({ apifyHttpStatus: res.status, note: "credit exhausted or token refused; live prices paused 30 min" })
      );
      return null;
    }
    if (!res.ok) {
      console.warn("[live-prices]", JSON.stringify({ apifyHttpStatus: res.status, mode: input.mode ?? null }));
      return null;
    }

    const rows = (await res.json()) as unknown;
    if (!Array.isArray(rows)) return null;
    logEstimatedSpend(String(input.mode ?? ""), rows as ApifyDatasetRow[]);
    return rows as ApifyDatasetRow[];
  } catch (err) {
    console.warn(
      "[live-prices]",
      JSON.stringify({ apifyFetchError: err instanceof Error ? err.message : String(err), mode: input.mode ?? null })
    );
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

/**
 * One server-log line per store per lookup: what the store answered (status counts and the
 * actor's error text), which rules rejected its rows, and what was picked. Logs only; no data
 * is written. Search the server log for "[live-prices]".
 */
function logPlatformOutcome(
  platform: LiveFetchPlatform,
  target: VariantMatchTarget,
  allRows: ApifyDatasetRow[],
  platformRows: ApifyDatasetRow[],
  picked: ApifyDatasetRow | null,
  pickedScore: number,
  rejects: Record<string, number>
): void {
  const statusCounts: Record<string, number> = {};
  const errors = new Set<string>();
  for (const row of platformRows) {
    const status = row.status ?? "unknown";
    statusCounts[status] = (statusCounts[status] ?? 0) + 1;
    if (row.error) errors.add(String(row.error).slice(0, 160));
  }
  const firstRow = allRows[0];
  console.info(
    "[live-prices]",
    JSON.stringify({
      platform,
      variantId: target.variantId,
      mode: firstRow?.mode ?? null,
      query: firstRow?.query ?? null,
      rows: platformRows.length,
      status: statusCounts,
      errors: [...errors],
      rejects,
      picked: picked
        ? { name: picked.name ?? null, price: picked.price ?? null, productId: picked.productId ?? null, score: pickedScore }
        : null,
    })
  );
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
    logPlatformOutcome(platform, target, rows, platformRows, null, -1, {});
    return null;
  }

  let bestRow: ApifyDatasetRow | null = null;
  let bestScore = -1;
  let runnerUpRow: ApifyDatasetRow | null = null;
  let runnerUpScore = -1;
  const rejects: Record<string, number> = {};

  for (const row of platformRows) {
    if (row.status && row.status !== "ok") continue;
    if (row.currency && row.currency.toUpperCase() !== "INR") {
      rejects.currency = (rejects.currency ?? 0) + 1;
      continue;
    }

    const price = parseCurrencyNumber(row.price);
    const inStock =
      typeof row.available === "boolean"
        ? row.available
        : typeof row.inventory === "number"
        ? row.inventory > 0
        : price !== null
        ? true
        : null;

    if (price === null && inStock !== false) {
      rejects.no_price = (rejects.no_price ?? 0) + 1;
      continue;
    }

    const { score, reason } = explainCandidate(target, {
      title: row.name ?? "",
      brand: row.brand ?? "",
      packSizeText: row.quantity ?? "",
      price,
      mrp: parseCurrencyNumber(row.mrp),
      inStock,
      isDirectUrlFetch,
    });
    if (reason) rejects[reason] = (rejects[reason] ?? 0) + 1;

    if (score > bestScore) {
      runnerUpScore = bestScore;
      runnerUpRow = bestRow;
      bestScore = score;
      bestRow = row;
    } else if (score > runnerUpScore) {
      runnerUpScore = score;
      runnerUpRow = row;
    }
  }

  // Two different listings scoring the same at different prices: we can't tell which one is the
  // variant, so report no match rather than show a price that may belong to another flavour or size.
  const isAmbiguous =
    !isDirectUrlFetch &&
    bestRow !== null &&
    runnerUpRow !== null &&
    bestScore >= 0 &&
    runnerUpScore === bestScore &&
    parseCurrencyNumber(runnerUpRow.price) !== parseCurrencyNumber(bestRow.price);
  if (isAmbiguous) rejects.ambiguous_tie = (rejects.ambiguous_tie ?? 0) + 1;

  logPlatformOutcome(platform, target, rows, platformRows, isAmbiguous || bestScore < 0 ? null : bestRow, bestScore, rejects);

  if (!bestRow || bestScore < 0 || isAmbiguous) {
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
 * (blinkit, zepto, instamart, flipkart_minutes, amazon) for one variant. The live route calls it
 * once per store so each store's answer can be saved as soon as it arrives.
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

  const storeErrors = new Set<LiveFetchPlatform>();
  await lookupOnce(target, specs, coords, pincode, results, storeErrors);

  // Zepto and Instamart often answer "The platform didn't respond. Not charged; try again later."
  // Those rows cost nothing, so retry just the stores that failed, once.
  const retrySpecs = specs.filter((s) => storeErrors.has(s.platform));
  if (retrySpecs.length > 0) {
    await lookupOnce(target, retrySpecs, coords, pincode, results, new Set());
  }

  return results;
}

/**
 * One round of lookups: saved item IDs/URLs first (`items` mode), then a search for the rest.
 * Writes each store's outcome into `results`; adds a store to `storeErrors` when the store
 * itself failed (every row an error) while the Apify call succeeded.
 */
async function lookupOnce(
  target: VariantMatchTarget,
  specs: PlatformLookupSpec[],
  coords: { lat: number; lon: number },
  pincode: string | undefined,
  results: Partial<Record<LiveFetchPlatform, MatchedStorePrice | null>>,
  storeErrors: Set<LiveFetchPlatform>
): Promise<void> {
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
        // If a saved item ID went stale (`not_found`) or is not our product, search in this run
        if (picked && !picked.matched) {
          searchSpecs.push(spec);
        } else {
          results[spec.platform] = picked;
          if (picked === null) storeErrors.add(spec.platform);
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
      if (rows === null) {
        results[spec.platform] = null;
        continue;
      }
      const picked = pickBestRowForPlatform(spec.platform, target, rows, false, null);
      results[spec.platform] = picked;
      if (picked === null) storeErrors.add(spec.platform);
    }
  }
}
