"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { LocationPrice, RedirectLink } from "@/types/product";
import { PINCODE_PATTERN } from "@/lib/availability";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { usePincode } from "@/hooks/usePincode";
import { OtherAreaPriceMap, pickOtherAreaPrices } from "@/lib/otherAreaPrices";
import type { VarietyTarget } from "@/lib/varietyRules";

export type VariantLocationPriceMap = Record<string, LocationPrice[]>;
export type VariantAmazonLinkMap = Record<string, RedirectLink>;

const EMPTY_MAP: VariantLocationPriceMap = {};
const EMPTY_AMAZON_MAP: VariantAmazonLinkMap = {};
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SESSION_CHECK_COOLDOWN_MS = 15 * 60 * 1000; // 15 min client-side dedup per (variant, pincode)
const CLIENT_LIVE_FETCH_TIMEOUT_MS = 60_000;
const TIMEOUT_REREAD_DELAY_MS = 30_000; // after a timed-out live check, re-read saved prices once
// While a live check runs, re-read this pincode's saved rows for those variants every few seconds:
// the server saves each store's price as soon as that store answers, so rows fill in one by one.
const LIVE_POLL_INTERVAL_MS = 3_000;

// Shared module-level caches so 400+ ProductCards share ONE Supabase query and live updates broadcast everywhere.
const cacheByPincode = new Map<string, VariantLocationPriceMap>();
const inflightByPincode = new Map<string, Promise<void>>();
let amazonOverrides: VariantAmazonLinkMap = EMPTY_AMAZON_MAP;

// Tracks completed & in-flight live price checks globally across React Strict Mode mounts/remounts.
const recentLiveChecks = new Map<string, number>();
const inflightLiveChecks = new Map<string, Promise<void>>();
let liveApiUnconfigured = false;

const listeners = new Set<() => void>();

function emitChange() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function groupByVariant(rows: LocationPrice[]): VariantLocationPriceMap {
  const grouped: VariantLocationPriceMap = {};
  for (const row of rows) {
    if (!row.variant_id) continue;
    if (!grouped[row.variant_id]) grouped[row.variant_id] = [];
    grouped[row.variant_id].push(row);
  }
  return grouped;
}

async function fetchForPincode(pincode: string, force: boolean = false): Promise<void> {
  if (!PINCODE_PATTERN.test(pincode) || !isSupabaseConfigured()) return;
  if (!force && cacheByPincode.has(pincode)) return;
  const existingInflight = inflightByPincode.get(pincode);
  if (existingInflight) return existingInflight;

  const task = (async () => {
    try {
      const { data, error } = await createClient()
        .from("location_prices")
        // `*` so match_status / last_matched_at (migration 018) come through once applied,
        // without breaking the query while that migration is still pending.
        .select("*")
        .eq("pincode", pincode);

      if (error || !data) {
        if (!cacheByPincode.has(pincode)) {
          cacheByPincode.set(pincode, EMPTY_MAP);
          emitChange();
        }
        return;
      }

      const normalized: LocationPrice[] = (data as LocationPrice[]).map((row) => ({
        ...row,
        price_inr: row.price_inr != null ? Number(row.price_inr) : null,
        mrp_inr: row.mrp_inr != null ? Number(row.mrp_inr) : null,
      }));
      cacheByPincode.set(pincode, groupByVariant(normalized));
      emitChange();
    } catch {
      if (!cacheByPincode.has(pincode)) {
        cacheByPincode.set(pincode, EMPTY_MAP);
        emitChange();
      }
    } finally {
      inflightByPincode.delete(pincode);
    }
  })();

  inflightByPincode.set(pincode, task);
  return task;
}

/** Merge newly fetched live quick-commerce prices into the in-memory store immediately. */
export function upsertLocationPricesInCache(pincode: string, rows: LocationPrice[]): void {
  if (!PINCODE_PATTERN.test(pincode) || rows.length === 0) return;
  const prev = cacheByPincode.get(pincode) ?? {};
  const next: VariantLocationPriceMap = { ...prev };

  for (const row of rows) {
    const existingList = next[row.variant_id] ?? [];
    const filtered = existingList.filter((item) => item.platform !== row.platform);
    next[row.variant_id] = [
      ...filtered,
      {
        ...row,
        price_inr: row.price_inr != null ? Number(row.price_inr) : null,
        mrp_inr: row.mrp_inr != null ? Number(row.mrp_inr) : null,
      },
    ];
  }

  cacheByPincode.set(pincode, next);
  emitChange();
}

/** Merge newly fetched live Amazon redirect_links into the in-memory store immediately. */
export function upsertAmazonLinksInCache(links: RedirectLink[]): void {
  if (links.length === 0) return;
  const next: VariantAmazonLinkMap = { ...amazonOverrides };
  for (const link of links) {
    if (!link.variant_id) continue;
    next[link.variant_id] = {
      ...link,
      platform_price_inr: link.platform_price_inr != null ? Number(link.platform_price_inr) : null,
    };
  }
  amazonOverrides = next;
  emitChange();
}

/** Reads the saved rows of a few variants at one pincode and merges them into the shared cache. */
async function readSavedRowsForVariants(pincode: string, variantIds: string[]): Promise<void> {
  if (!PINCODE_PATTERN.test(pincode) || variantIds.length === 0 || !isSupabaseConfigured()) return;
  try {
    const { data, error } = await createClient()
      .from("location_prices")
      .select("*")
      .eq("pincode", pincode)
      .in("variant_id", variantIds);
    if (!error && data && data.length > 0) {
      upsertLocationPricesInCache(pincode, data as LocationPrice[]);
    }
  } catch {
    // A missed poll is fine: the next one, or the live check's own response, brings the rows.
  }
}

/** Force re-fetch cached location prices for a pincode from Supabase. */
export function refreshLocationPrices(pincode: string): Promise<void> {
  return fetchForPincode(pincode, true);
}

function triggerLivePriceBatch(
  ids: string[],
  pincode: string,
  lat: number | null,
  lon: number | null
): void {
  if (liveApiUnconfigured || !isSupabaseConfigured()) return;

  const scope = pincode || "nationwide";
  const now = Date.now();
  const pendingIds = ids.filter((id) => {
    const key = `${id}|${scope}`;
    if (inflightLiveChecks.has(key)) return false;
    const lastCompleted = recentLiveChecks.get(key) ?? 0;
    return now - lastCompleted > SESSION_CHECK_COOLDOWN_MS;
  });

  if (pendingIds.length === 0) return;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLIENT_LIVE_FETCH_TIMEOUT_MS);

  const task = (async () => {
    const poller = pincode
      ? setInterval(() => {
          void readSavedRowsForVariants(pincode, pendingIds);
        }, LIVE_POLL_INTERVAL_MS)
      : null;
    try {
      const res = await fetch("/api/prices/live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          variantIds: pendingIds,
          pincode: pincode || undefined,
          lat,
          lon,
        }),
        signal: controller.signal,
      });

      if (!res.ok) return;

      const payload = (await res.json()) as {
        status?: string;
        locationPrices?: LocationPrice[];
        amazonLinks?: RedirectLink[];
      };

      if (payload.status === "unconfigured") {
        liveApiUnconfigured = true;
        return;
      }

      if (payload.status === "ok") {
        const finishedAt = Date.now();
        for (const id of pendingIds) {
          recentLiveChecks.set(`${id}|${scope}`, finishedAt);
        }
      }

      if (pincode && Array.isArray(payload.locationPrices) && payload.locationPrices.length > 0) {
        upsertLocationPricesInCache(pincode, payload.locationPrices);
      }
      if (Array.isArray(payload.amazonLinks) && payload.amazonLinks.length > 0) {
        upsertAmazonLinksInCache(payload.amazonLinks);
      }
    } catch {
      // The browser gave up waiting, but the server keeps going and saves what it finds.
      // Re-read this pincode's saved prices a little later so they still appear without a reload.
      if (pincode) {
        setTimeout(() => {
          void refreshLocationPrices(pincode);
        }, TIMEOUT_REREAD_DELAY_MS);
      }
    } finally {
      clearTimeout(timer);
      if (poller) clearInterval(poller);
      for (const id of pendingIds) {
        inflightLiveChecks.delete(`${id}|${scope}`);
      }
      emitChange();
    }
  })();

  for (const id of pendingIds) {
    inflightLiveChecks.set(`${id}|${scope}`, task);
  }
  emitChange();
}

/**
 * Shared hook returning all cached quick-commerce prices for the viewer's exact 6-digit pincode
 * plus any live-refreshed Amazon prices in this session.
 */
export function useLocationPrices() {
  const { pincode } = usePincode();

  useEffect(() => {
    if (!pincode) return;
    void fetchForPincode(pincode);
  }, [pincode]);

  const byVariant = useSyncExternalStore(
    subscribe,
    () => (pincode ? cacheByPincode.get(pincode) ?? EMPTY_MAP : EMPTY_MAP),
    () => EMPTY_MAP
  );

  const amazonByVariant = useSyncExternalStore(
    subscribe,
    () => amazonOverrides,
    () => EMPTY_AMAZON_MAP
  );

  return {
    pincode,
    byVariant,
    amazonByVariant,
    getForVariant: (variantId?: string | null): LocationPrice[] =>
      variantId ? byVariant[variantId] ?? [] : [],
    getAmazonOverride: (variantId?: string | null): RedirectLink | null =>
      variantId ? amazonByVariant[variantId] ?? null : null,
  };
}

/**
 * Triggers a background Stale-While-Revalidate check via `POST /api/prices/live` for up to 4
 * high-intent variants (Product Detail, Cart Drawer, Compare Page).
 * Uses a module-level in-flight promise map so React 19 Strict Mode double-effects never
 * leave `isRefreshing` stuck at `true`.
 */
export function useLivePriceRefresh(
  variantIds: Array<string | null | undefined>,
  enabled: boolean = true
): { isRefreshing: boolean } {
  const { pincode, coords } = usePincode();

  const validIdsKey = useMemo(() => {
    const unique = [
      ...new Set(
        variantIds
          .filter((id): id is string => typeof id === "string" && UUID_RE.test(id.trim()))
          .map((id) => id.trim())
      ),
    ].slice(0, 4);
    return unique.join(",");
  }, [variantIds]);

  const lat = coords?.lat ?? null;
  const lon = coords?.lon ?? null;
  const scope = pincode || "nationwide";

  useEffect(() => {
    if (!enabled || !validIdsKey) return;
    const ids = validIdsKey.split(",").filter(Boolean);
    triggerLivePriceBatch(ids, pincode, lat, lon);
  }, [enabled, validIdsKey, pincode, lat, lon]);

  const isRefreshing = useSyncExternalStore(
    subscribe,
    () => {
      if (!enabled || !validIdsKey) return false;
      return validIdsKey
        .split(",")
        .filter(Boolean)
        .some((id) => inflightLiveChecks.has(`${id}|${scope}`));
    },
    () => false
  );

  return { isRefreshing };
}

// Saved quick-commerce prices for one variant at every pincode, for the product page's labelled
// "Last seen near <pincode>" fallback when the viewer's own pincode has no price yet.
// One read-only Supabase query per variant per page load; no Apify call.
const OTHER_AREA_ROW_LIMIT = 200;
const EMPTY_ROWS: LocationPrice[] = [];
const otherAreaRowsByVariant = new Map<string, LocationPrice[]>();
const otherAreaInflight = new Set<string>();

async function fetchOtherAreaRows(variantId: string): Promise<void> {
  if (!UUID_RE.test(variantId) || !isSupabaseConfigured()) return;
  if (otherAreaRowsByVariant.has(variantId) || otherAreaInflight.has(variantId)) return;
  otherAreaInflight.add(variantId);
  try {
    const { data, error } = await createClient()
      .from("location_prices")
      .select("*")
      .eq("variant_id", variantId)
      .gt("price_inr", 0)
      .not("price_last_checked", "is", null)
      .order("price_last_checked", { ascending: false })
      .limit(OTHER_AREA_ROW_LIMIT);
    otherAreaRowsByVariant.set(variantId, !error && data ? (data as LocationPrice[]) : EMPTY_ROWS);
  } catch {
    otherAreaRowsByVariant.set(variantId, EMPTY_ROWS);
  } finally {
    otherAreaInflight.delete(variantId);
    emitChange();
  }
}

/**
 * Newest saved Blinkit / Zepto / Instamart price for this variant from pincodes other than the
 * viewer's (all pincodes when none is set). Display-only fallback: never used for cheapest-store
 * or ₹/g calculations. `target` (keep it memoized) leaves out prices that may be a lookalike's.
 */
export function useOtherAreaPrices(variantId?: string | null, target?: VarietyTarget): OtherAreaPriceMap {
  const { pincode } = usePincode();

  useEffect(() => {
    if (!variantId) return;
    void fetchOtherAreaRows(variantId);
  }, [variantId]);

  const rows = useSyncExternalStore(
    subscribe,
    () => (variantId ? otherAreaRowsByVariant.get(variantId) ?? EMPTY_ROWS : EMPTY_ROWS),
    () => EMPTY_ROWS
  );

  return useMemo(() => pickOtherAreaPrices(rows, pincode, target), [rows, pincode, target]);
}
