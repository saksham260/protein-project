import { describe, expect, it } from "vitest";
import { LEGACY_MATCH_SOURCE, LIVE_MATCH_SOURCE, savedPriceProblem } from "./savedPriceTrust";

const turboCoffee = {
  brandName: "Epigamia",
  productName: "Turbo 30g Protein Milkshake Coffee",
  variantName: "250ml bottle",
  mrpInr: 165,
  netWeightG: 250,
};
const zeptoLink = (name: string) => `https://www.zeptonow.com/pn/${name}/pvid/1`;
const row = (overrides = {}) => ({
  source: LEGACY_MATCH_SOURCE,
  price_inr: 139,
  mrp_inr: 165,
  in_stock: true,
  deep_link_url: "https://blinkit.com/prn/x/prid/1",
  ...overrides,
});

describe("savedPriceProblem", () => {
  it("hides an old price saved from the 25g bottle", () => {
    const zepto = row({ price_inr: 109, mrp_inr: 141, deep_link_url: zeptoLink("epigamia-turbo-coffee-protein-milkshake") });
    expect(savedPriceProblem(zepto, turboCoffee)).toBe("does not show 30g");
    expect(savedPriceProblem(row({ price_inr: 115, mrp_inr: 141 }), turboCoffee)).toContain("MRP differs");
  });

  it("keeps an old price whose link name or MRP is ours", () => {
    const zepto = row({ deep_link_url: zeptoLink("epigamia-turbo-30gm-protein-coffee-milkshake") });
    expect(savedPriceProblem(zepto, turboCoffee)).toBeNull();
    expect(savedPriceProblem(row(), turboCoffee)).toBeNull();
  });

  it("hides an old price whose link names another flavour", () => {
    const zepto = row({ deep_link_url: zeptoLink("epigamia-turbo-30gm-protein-mango-milkshake") });
    expect(savedPriceProblem(zepto, turboCoffee)).toBe("flavour");
  });

  it("trusts prices matched with the new rules, and rows that only record a status", () => {
    expect(savedPriceProblem(row({ source: LIVE_MATCH_SOURCE, mrp_inr: 141 }), turboCoffee)).toBeNull();
    expect(savedPriceProblem(row({ price_inr: null, mrp_inr: null, in_stock: null }), turboCoffee)).toBeNull();
  });
});
