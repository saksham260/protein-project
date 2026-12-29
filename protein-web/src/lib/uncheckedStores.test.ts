import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { brandStoreMrpText, isBrandPriceConfirmed, isUncheckedStore, UNCHECKED_STORES } from "./uncheckedStores";

describe("uncheckedStores", () => {
  it("lists the same stores as the price check", () => {
    const poller = readFileSync(path.resolve(import.meta.dirname, "../../../protein-etl/src/pricing/d2c.py"), "utf8");
    const list = poller.match(/STORES_THAT_FORBID_BOTS = frozenset\(\{([^}]*)\}\)/)?.[1] ?? "";
    const stores = [...list.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
    expect(stores.length).toBeGreaterThan(0);
    expect([...UNCHECKED_STORES].sort()).toEqual(stores.sort());
  });

  it("covers subdomains, but not lookalike names", () => {
    const isUnchecked = (url: string) => isUncheckedStore({ platform: "d2c", url });
    expect(isUnchecked("https://maxprotein.in/products/bar")).toBe(true);
    expect(isUnchecked("https://www.maxprotein.in/products/bar")).toBe(true);
    expect(isUnchecked("https://notmaxprotein.in/products/bar")).toBe(false);
    expect(isUnchecked("not a link")).toBe(false);
  });

  it("counts a brand-store price for 14 days after a check, and never without one", () => {
    const now = Date.parse("2026-12-29T12:00:00Z");
    const isConfirmed = (daysAgo: number | null, url = "https://brand.in/products/bar", platform: "d2c" | "amazon" = "d2c") =>
      isBrandPriceConfirmed(
        { platform, url, price_last_checked: daysAgo === null ? null : new Date(now - daysAgo * 86400000).toISOString() },
        now
      );
    expect([13, 14, 15].map((days) => isConfirmed(days))).toEqual([true, true, false]);
    expect(isConfirmed(null)).toBe(false);
    expect(isConfirmed(0, "https://www.muscleblaze.com/sv/whey")).toBe(false);
    expect(isConfirmed(0, "https://www.amazon.in/dp/B07XJ8C8F5", "amazon")).toBe(false);
  });

  it("shows the MRP on a brand-store link without a price, and no number when there is none", () => {
    expect(brandStoreMrpText({ platform: "d2c", price: null }, 499)).toMatch(/^MRP ₹\s?499 · See price on site$/);
    expect(brandStoreMrpText({ platform: "d2c", price: null }, null)).toBe("See price on site");
    expect(brandStoreMrpText({ platform: "d2c", price: null }, 0)).toBe("See price on site");
    expect(brandStoreMrpText({ platform: "d2c", price: 450 }, 499)).toBeNull();
    expect(brandStoreMrpText({ platform: "amazon", price: null }, 499)).toBeNull();
    expect(brandStoreMrpText({ platform: "blinkit", price: null }, 499)).toBeNull();
  });
});
