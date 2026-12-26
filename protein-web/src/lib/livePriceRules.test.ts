import { describe, it, expect } from "vitest";
import {
  buildLocationWrite,
  isMissingMigration018Column,
  locationSkipReason,
  withoutMigration018Columns,
  type LookupOffer,
} from "./livePriceRules";

const NOW = Date.parse("2026-12-15T12:00:00Z");
const minutesAgo = (m: number) => new Date(NOW - m * 60_000).toISOString();

const matchedOffer: LookupOffer = {
  matched: true,
  priceInr: 446,
  mrpInr: 490,
  inStock: true,
  deliveryEta: "12 mins",
  productUrl: "https://blinkit.com/prn/x/prid/782872",
  externalId: "BlinkIt:782872",
};

const existingRow = {
  price_inr: 429,
  mrp_inr: 490,
  delivery_eta: "10 mins",
  deep_link_url: "https://blinkit.com/prn/x/prid/782872",
  external_id: "BlinkIt:782872",
};

describe("locationSkipReason", () => {
  it("looks up a row that doesn't exist yet", () => {
    expect(locationSkipReason(undefined, NOW)).toBeNull();
  });

  it("skips a price matched less than 6 hours ago", () => {
    expect(locationSkipReason({ price_last_checked: minutesAgo(60), match_status: "matched" }, NOW)).toBe("fresh");
    expect(locationSkipReason({ price_last_checked: minutesAgo(7 * 60), match_status: "matched" }, NOW)).toBeNull();
  });

  it("skips a row another request is refreshing", () => {
    const lockedUntil = new Date(NOW + 60_000).toISOString();
    expect(locationSkipReason({ price_last_checked: null, refresh_locked_until: lockedUntil }, NOW)).toBe("locked");
  });

  it("waits 1 hour after 'not sold' and 15 minutes after a store error", () => {
    expect(locationSkipReason({ price_last_checked: null, match_status: "not_sold", updated_at: minutesAgo(30) }, NOW)).toBe(
      "not_sold_wait"
    );
    expect(locationSkipReason({ price_last_checked: null, match_status: "not_sold", updated_at: minutesAgo(61) }, NOW)).toBeNull();
    expect(locationSkipReason({ price_last_checked: null, match_status: "error", updated_at: minutesAgo(10) }, NOW)).toBe(
      "error_wait"
    );
    expect(locationSkipReason({ price_last_checked: null, match_status: "error", updated_at: minutesAgo(16) }, NOW)).toBeNull();
  });

  it("treats rows from before migration 018 as before (no status, no wait)", () => {
    expect(locationSkipReason({ price_last_checked: null, updated_at: minutesAgo(1) }, NOW)).toBeNull();
  });
});

describe("buildLocationWrite", () => {
  const nowIso = new Date(NOW).toISOString();

  it("writes price, stock, link and match time when the store lists the variant", () => {
    const write = buildLocationWrite(existingRow, matchedOffer, nowIso);
    expect(write.kind).toBe("matched");
    if (write.kind !== "matched") return;
    expect(write.fields).toMatchObject({
      price_inr: 446,
      in_stock: true,
      delivery_eta: "12 mins",
      match_status: "matched",
      last_matched_at: nowIso,
      price_last_checked: nowIso,
      refresh_locked_until: null,
    });
  });

  it("keeps the last price when the store reports the variant out of stock without a price", () => {
    const write = buildLocationWrite(existingRow, { ...matchedOffer, priceInr: null, inStock: false }, nowIso);
    if (write.kind !== "matched") throw new Error("expected matched");
    expect(write.fields.price_inr).toBe(429);
    expect(write.fields.delivery_eta).toBeNull();
  });

  it("does not carry an old price over from a different listing", () => {
    const soldOut = { ...matchedOffer, externalId: "BlinkIt:1", priceInr: null, mrpInr: null, inStock: false };
    const write = buildLocationWrite(existingRow, soldOut, nowIso);
    if (write.kind !== "matched") throw new Error("expected matched");
    expect(write.fields).toMatchObject({ price_inr: null, mrp_inr: null, external_id: "BlinkIt:1", source: "apify-v2" });
  });

  it("a miss only records 'not_sold' and never touches the price", () => {
    const write = buildLocationWrite(existingRow, { ...matchedOffer, matched: false, priceInr: null }, nowIso);
    expect(write).toEqual({ kind: "status_only", fields: { match_status: "not_sold", refresh_locked_until: null } });
  });

  it("a store error only records 'error'", () => {
    expect(buildLocationWrite(existingRow, null, nowIso)).toEqual({
      kind: "status_only",
      fields: { match_status: "error", refresh_locked_until: null },
    });
  });
});

describe("migration 018 fallback", () => {
  it("recognises the PostgREST missing-column error", () => {
    expect(
      isMissingMigration018Column({ code: "PGRST204", message: "Could not find the 'match_status' column of 'location_prices'" })
    ).toBe(true);
    expect(isMissingMigration018Column({ message: "duplicate key value" })).toBe(false);
    expect(isMissingMigration018Column(null)).toBe(false);
  });

  it("drops only the new columns", () => {
    expect(withoutMigration018Columns({ price_inr: 1, match_status: "matched", last_matched_at: "x" })).toEqual({ price_inr: 1 });
  });
});
