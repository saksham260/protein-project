import { describe, it, expect } from "vitest";
import { pickOtherAreaPrices } from "./otherAreaPrices";
import type { LocationPrice } from "@/types/product";

function row(overrides: Partial<LocationPrice>): LocationPrice {
  return {
    id: "r",
    variant_id: "v-1",
    platform: "blinkit",
    pincode: "122017",
    price_inr: 349,
    in_stock: true,
    price_last_checked: "2026-12-14T10:00:00Z",
    ...overrides,
  };
}

describe("pickOtherAreaPrices", () => {
  it("returns the newest priced row per store from other pincodes", () => {
    const result = pickOtherAreaPrices(
      [
        row({ id: "old", pincode: "560001", price_inr: 399, price_last_checked: "2026-12-10T10:00:00Z" }),
        row({ id: "new", pincode: "122017", price_inr: 349, price_last_checked: "2026-12-14T10:00:00Z" }),
        row({ id: "z", platform: "zepto", pincode: "400001", price_inr: 355 }),
      ],
      "110001"
    );
    expect(result.blinkit?.id).toBe("new");
    expect(result.zepto?.id).toBe("z");
    expect(result.instamart).toBeUndefined();
  });

  it("skips the viewer's own pincode", () => {
    const result = pickOtherAreaPrices([row({ pincode: "110001" })], "110001");
    expect(result.blinkit).toBeUndefined();
  });

  it("uses every pincode when the viewer has none", () => {
    const result = pickOtherAreaPrices([row({ pincode: "110001" })], "");
    expect(result.blinkit?.pincode).toBe("110001");
  });

  it("skips rows without a positive price or a valid check time", () => {
    const result = pickOtherAreaPrices(
      [
        row({ id: "null", price_inr: null }),
        row({ id: "zero", price_inr: 0 }),
        row({ id: "unchecked", price_last_checked: null }),
        row({ id: "bad-date", price_last_checked: "not a date" }),
      ],
      "110001"
    );
    expect(result.blinkit).toBeUndefined();
  });

  it("skips a store that no longer lists the product, and a price that may be a lookalike's", () => {
    expect(pickOtherAreaPrices([row({ match_status: "not_sold" })], "110001").blinkit).toBeUndefined();
    const target = { brandName: "Yoga Bar", productName: "Protein Oats", variantName: "1kg", mrpInr: 490 };
    expect(pickOtherAreaPrices([row({ source: "apify", mrp_inr: 450 })], "110001", target).blinkit).toBeUndefined();
    expect(pickOtherAreaPrices([row({ source: "apify", mrp_inr: 490 })], "110001", target).blinkit?.price_inr).toBe(349);
  });

  it("turns string prices from the database into numbers", () => {
    const result = pickOtherAreaPrices([row({ price_inr: "349.00" as unknown as number })], "110001");
    expect(result.blinkit?.price_inr).toBe(349);
  });
});
