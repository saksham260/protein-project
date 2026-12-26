import type { LocationMatchStatus, LocationPrice } from "@/types/product";
import { LIVE_MATCH_SOURCE } from "@/lib/savedPriceTrust";

/**
 * Pure rules used by POST /api/prices/live to decide when a (variant, store, pincode) row is
 * looked up again and what a lookup result writes. Kept free of I/O so they can be unit tested.
 */

export const LOCATION_PRICE_TTL_MS = 6 * 60 * 60 * 1000; // a matched price is fresh for 6 hours
export const NOT_SOLD_RETRY_MS = 60 * 60 * 1000; // a store that doesn't list the variant: retry after 1 hour
export const STORE_ERROR_RETRY_MS = 15 * 60 * 1000; // a store that didn't answer: retry after 15 minutes

/** The minimal shape of a store lookup result this module needs (see MatchedStorePrice). */
export interface LookupOffer {
  matched: boolean;
  priceInr: number | null;
  mrpInr: number | null;
  inStock: boolean | null;
  deliveryEta: string | null;
  productUrl: string | null;
  externalId: string | null;
}

function msSince(iso: string | null | undefined, nowMs: number): number | null {
  if (!iso) return null;
  const ts = new Date(iso).getTime();
  return Number.isNaN(ts) ? null : nowMs - ts;
}

/** Why a row is skipped this time, or null when it should be looked up now. */
export function locationSkipReason(
  existing: Pick<LocationPrice, "price_last_checked" | "refresh_locked_until" | "match_status" | "updated_at"> | undefined,
  nowMs: number
): "fresh" | "locked" | "not_sold_wait" | "error_wait" | null {
  if (!existing) return null;

  const checkedAgo = msSince(existing.price_last_checked, nowMs);
  if (checkedAgo !== null && checkedAgo < LOCATION_PRICE_TTL_MS) return "fresh";

  const lockedFor = msSince(existing.refresh_locked_until, nowMs);
  if (lockedFor !== null && lockedFor < 0) return "locked";

  const lastAttemptAgo = msSince(existing.updated_at, nowMs);
  if (lastAttemptAgo !== null) {
    if (existing.match_status === "not_sold" && lastAttemptAgo < NOT_SOLD_RETRY_MS) return "not_sold_wait";
    if (existing.match_status === "error" && lastAttemptAgo < STORE_ERROR_RETRY_MS) return "error_wait";
  }
  return null;
}

export type LocationWrite =
  | {
      /** The store listed the variant: write the new price, stock, ETA and link. */
      kind: "matched";
      fields: Pick<
        LocationPrice,
        | "price_inr"
        | "mrp_inr"
        | "in_stock"
        | "delivery_eta"
        | "deep_link_url"
        | "external_id"
        | "price_last_checked"
        | "match_status"
        | "last_matched_at"
      > & { refresh_locked_until: null; source: string };
    }
  | {
      /** A miss or a store error: only the status changes; the last known price stays. */
      kind: "status_only";
      fields: { match_status: LocationMatchStatus; refresh_locked_until: null };
    };

/** What one lookup result writes to its location_prices row. */
export function buildLocationWrite(
  existing: Pick<LocationPrice, "price_inr" | "mrp_inr" | "delivery_eta" | "deep_link_url" | "external_id"> | undefined,
  offer: LookupOffer | null,
  nowIso: string
): LocationWrite {
  if (!offer) {
    return { kind: "status_only", fields: { match_status: "error", refresh_locked_until: null } };
  }
  if (!offer.matched) {
    return { kind: "status_only", fields: { match_status: "not_sold", refresh_locked_until: null } };
  }

  // Older values only carry over from the same listing: the row may have held a wrong match before.
  const previous =
    existing?.external_id != null && existing.external_id === offer.externalId ? existing : undefined;

  // Matched but out of stock with no price shown: keep the last known price next to "Out of stock".
  const nextPrice =
    offer.priceInr !== null ? offer.priceInr : offer.inStock === false ? previous?.price_inr ?? null : null;
  const nextEta = offer.inStock === false ? null : offer.deliveryEta ?? previous?.delivery_eta ?? null;

  return {
    kind: "matched",
    fields: {
      price_inr: nextPrice,
      mrp_inr: offer.mrpInr ?? previous?.mrp_inr ?? null,
      in_stock: offer.inStock,
      delivery_eta: nextEta,
      deep_link_url: offer.productUrl ?? previous?.deep_link_url ?? null,
      external_id: offer.externalId,
      source: LIVE_MATCH_SOURCE,
      price_last_checked: nowIso,
      match_status: "matched",
      last_matched_at: nowIso,
      refresh_locked_until: null,
    },
  };
}

/** Columns added by migration 018; dropped from writes while that migration is not applied yet. */
export const MIGRATION_018_COLUMNS = ["match_status", "last_matched_at"] as const;

export function withoutMigration018Columns<T extends Record<string, unknown>>(row: T): Partial<T> {
  const copy: Partial<T> = { ...row };
  for (const col of MIGRATION_018_COLUMNS) delete copy[col];
  return copy;
}

/** True when a PostgREST error says one of the migration 018 columns does not exist. */
export function isMissingMigration018Column(error: { message?: string; code?: string } | null | undefined): boolean {
  if (!error) return false;
  const text = `${error.code ?? ""} ${error.message ?? ""}`;
  return MIGRATION_018_COLUMNS.some((col) => text.includes(col));
}
