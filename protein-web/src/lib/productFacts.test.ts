import { describe, expect, it } from "vitest";
import type { ProductVariant, ProductWithVariants, RedirectLink } from "@/types/product";
import { bestValueVariant } from "./bestLists";
import { COMPARE_ROWS } from "./compare";
import { effectiveCostPerGram, priceLabel, sellingPrice } from "./metrics";
import {
  cleanDietaryTags,
  correctedNetCarbs,
  normalizeVariantFacts,
  polyolLabel,
  withoutUnconfirmedPrices,
  withStockFacts,
} from "./productFacts";
import { resolveVariantStorePrices } from "./redirect";

const carbs = (ingredient_list: string[], non_glycemic_polyols_g: number) => ({
  ingredient_list,
  non_glycemic_polyols_g,
  total_carbs_g: 30,
  dietary_fiber_g: 5,
  true_net_carbs_g: 30 - 5 - non_glycemic_polyols_g,
});

describe("correctedNetCarbs", () => {
  it("keeps the subtraction for erythritol", () => {
    expect(correctedNetCarbs(carbs(["Erythritol"], 10))).toBe(15);
  });

  it("doesn't subtract maltitol, which raises blood sugar", () => {
    expect(correctedNetCarbs(carbs(["Maltitol Syrup"], 10))).toBe(25);
    expect(correctedNetCarbs(carbs(["Sweetener (INS 965)"], 10))).toBe(25);
  });

  it("leaves products with no polyols alone", () => {
    expect(correctedNetCarbs(carbs(["Whey"], 0))).toBe(25);
  });
});

describe("polyolLabel", () => {
  it("names the sweetener on the label", () => {
    expect(polyolLabel({ ingredient_list: ["Maltitol"] })).toBe("Polyols (Maltitol)");
    expect(polyolLabel({ ingredient_list: ["Erythritol", "Sorbitol"] })).toBe("Polyols (Sorbitol, Erythritol)");
    expect(polyolLabel({ ingredient_list: ["Sweetener (INS 965)"] })).toBe("Polyols (Maltitol)");
  });

  it("makes no claim when the label names none", () => {
    expect(polyolLabel({ ingredient_list: [] })).toBe("Polyols");
  });
});

describe("cleanDietaryTags", () => {
  const tags = (dietary_tags: string[], ingredient_list: string[], added_sugars_g = 0) =>
    cleanDietaryTags({ dietary_tags, ingredient_list, added_sugars_g });

  it("drops 'no added sugar' when a sugar is listed", () => {
    expect(tags(["No Added Sugar"], ["Jaggery"])).toEqual([]);
    expect(tags(["No Added Sugar"], ["Honey"])).toEqual([]);
    expect(tags(["No Added Sugar"], ["Date Syrup"])).toEqual([]);
    expect(tags(["No Added Sugar"], ["Coconut Sugar"])).toEqual([]);
    expect(tags(["No Added Sugar"], ["Brown Rice Syrup (Liquid Glucose)"])).toEqual([]);
  });

  it("drops it when the label shows added sugar", () => {
    expect(tags(["No Added Sugar"], ["Oats"], 2)).toEqual([]);
  });

  it("keeps it when the ingredient only says sugar-free", () => {
    expect(tags(["No Added Sugar"], ["Sugar-Free Chocolate"])).toEqual(["no-added-sugar"]);
  });

  it("keeps 'no refined sugar' as its own, weaker claim", () => {
    expect(tags(["No Refined Sugar"], ["Jaggery"])).toEqual(["no-refined-sugar"]);
  });

  it("drops 'vegetarian' when the label lists egg or gelatin", () => {
    expect(tags(["Vegetarian"], ["Egg Albumin"])).toEqual([]);
    expect(tags(["Vegetarian"], ["Gelatin"])).toEqual([]);
    expect(tags(["Vegetarian"], ["Whey Protein"])).toEqual(["vegetarian"]);
  });

  it("merges duplicate spellings", () => {
    expect(tags(["Gluten Free", "Gluten-Free"], ["Oats"])).toEqual(["gluten-free"]);
  });
});

describe("withStockFacts", () => {
  const link = (platform: RedirectLink["platform"], price: number | null, in_stock: boolean | null) =>
    ({ platform, platform_price_inr: price, in_stock }) as RedirectLink;
  const variant = (redirect_links: RedirectLink[], overrides: Partial<ProductVariant> = {}) =>
    ({
      mrp_inr: 500,
      best_price_inr: 400,
      best_cost_per_g_protein: 4,
      protein_g: 10,
      serving_size_g: 50,
      net_weight_g: 500,
      is_available: true,
      redirect_links,
      ...overrides,
    }) as ProductVariant;

  it("marks the brand store out of stock on a card added while it was sold out", () => {
    const v = withStockFacts(variant([link("d2c", 400, null), link("blinkit", null, null)], { is_available: false }));
    expect(v.redirect_links?.map((l) => l.in_stock)).toEqual([false, null]);
    expect(v.best_price_inr).toBeNull();
    expect(v.best_cost_per_g_protein).toBeNull();
  });

  it("uses the next store's price when the cheapest one is sold out", () => {
    const v = withStockFacts(variant([link("d2c", 400, false), link("amazon", 450, true)]));
    expect(v.best_price_inr).toBe(450);
    expect(v.best_cost_per_g_protein).toBe(4.5);
  });

  it("does not treat unknown stock as sold out", () => {
    const v = withStockFacts(variant([link("d2c", 400, null)]));
    expect(v.best_price_inr).toBe(400);
    expect(v.redirect_links?.[0].in_stock).toBeNull();
    expect(v.is_available).toBe(true);
  });

  it("shows a product as available again once its brand store has stock", () => {
    expect(withStockFacts(variant([link("d2c", 400, true)], { is_available: false })).is_available).toBe(true);
  });
});

describe("brand-store prices no recent check confirmed", () => {
  const NOW = Date.parse("2026-12-29T12:00:00Z");
  const daysAgo = (days: number | null) => (days === null ? null : new Date(NOW - days * 86400000).toISOString());
  const brand = (
    price: number | null,
    { checked = 1, in_stock = true, url = "https://brand.in/products/bar" }: { checked?: number | null; in_stock?: boolean | null; url?: string } = {}
  ) => ({ platform: "d2c", platform_price_inr: price, in_stock, url, price_last_checked: daysAgo(checked) }) as RedirectLink;
  const skipped = (price: number, in_stock: boolean | null = true) =>
    brand(price, { in_stock, url: "https://www.maxprotein.in/products/bar" });
  const amazon = (price: number, checked: number | null = 1) =>
    ({
      platform: "amazon",
      platform_price_inr: price,
      in_stock: true,
      url: "https://www.amazon.in/dp/B07XJ8C8F5",
      price_last_checked: daysAgo(checked),
    }) as RedirectLink;
  // 100g of protein in the pack, so the MRP of ₹500 is ₹5/g.
  const variant = (redirect_links: RedirectLink[], overrides: Partial<ProductVariant> = {}) =>
    ({
      id: "v-1",
      variant_name: "500g",
      mrp_inr: 500,
      best_price_inr: 400,
      best_cost_per_g_protein: 4,
      cost_per_g_protein: 5,
      protein_g: 10,
      serving_size_g: 50,
      net_weight_g: 500,
      servings_per_pack: 10,
      ingredient_list: [],
      dietary_tags: [],
      is_available: true,
      redirect_links,
      ...overrides,
    }) as ProductVariant;
  const load = (links: RedirectLink[], overrides: Partial<ProductVariant> = {}) =>
    normalizeVariantFacts(variant(links, overrides), NOW);

  it("keeps a price for 14 days after the check, then falls back to the MRP", () => {
    for (const days of [13, 14]) {
      const v = load([brand(400, { checked: days })]);
      expect([sellingPrice(v), effectiveCostPerGram(v), priceLabel(v)]).toEqual([400, 4, "From"]);
    }
    const expired = load([brand(400, { checked: 15 })]);
    expect(expired.redirect_links?.[0].platform_price_inr).toBeNull();
    expect([sellingPrice(expired), effectiveCostPerGram(expired), priceLabel(expired)]).toEqual([500, 5, "MRP"]);
  });

  it("does not count a price that was never checked, or a store the check skips", () => {
    for (const link of [brand(400, { checked: null }), skipped(400)]) {
      const v = load([link]);
      expect(v.redirect_links?.[0].platform_price_inr).toBeNull();
      expect([sellingPrice(v), effectiveCostPerGram(v), priceLabel(v)]).toEqual([500, 5, "MRP"]);
    }
  });

  it("uses Amazon's price instead, however old, even when the brand store's was lower", () => {
    for (const checked of [1, 40, null]) {
      const v = load([brand(400, { checked: 15 }), amazon(450, checked)]);
      expect(v.redirect_links?.[1].platform_price_inr).toBe(450);
      expect([v.best_price_inr, v.best_cost_per_g_protein]).toEqual([450, 4.5]);
    }
  });

  it("trusts a sold-out mark only as long as the price", () => {
    const soldOut = (checked: number | null) =>
      load([brand(400, { checked, in_stock: false })], { is_available: false });
    expect(soldOut(13).redirect_links?.[0].in_stock).toBe(false);
    expect(soldOut(13).is_available).toBe(false);
    expect(soldOut(13).best_price_inr).toBeNull();
    for (const v of [soldOut(15), soldOut(null), load([skipped(400, false)], { is_available: false })]) {
      expect(v.redirect_links?.[0].in_stock).toBeNull();
      expect(v.is_available).toBe(true);
    }
  });

  it("keeps a sold-out mark on a pack without a brand-store link", () => {
    expect(load([], { is_available: false, best_price_inr: null }).is_available).toBe(false);
  });

  it("works without an MRP", () => {
    const v = load([brand(400, { checked: 15 })], { mrp_inr: 0, cost_per_g_protein: null });
    expect([v.best_price_inr, effectiveCostPerGram(v)]).toEqual([null, null]);
  });

  it("drops an expired price from a saved cart, and gives the same answer when run twice", () => {
    const saved = JSON.parse(JSON.stringify(variant([brand(400, { checked: 10 }), amazon(450)]))) as ProductVariant;
    expect(withoutUnconfirmedPrices(saved, NOW)).toBe(saved);
    const later = withoutUnconfirmedPrices(saved, NOW + 5 * 86400000);
    expect(later.redirect_links?.[0].platform_price_inr).toBeNull();
    expect(later.best_price_inr).toBe(450);
    expect(withoutUnconfirmedPrices(later, NOW + 5 * 86400000)).toEqual(later);
  });

  it("compares packs at their MRP once the brand price has expired", () => {
    const price = COMPARE_ROWS.find((row) => row.label === "Price")!;
    if (price.kind !== "number") throw new Error("expected a number row");
    const item = (checked: number) => {
      const v = load([brand(400, { checked })]);
      const priceSummary = resolveVariantStorePrices(v, []);
      return { key: "k", product: {} as ProductWithVariants, variant: v, priceSummary };
    };
    expect([price.value(item(13)), price.isAtMrp?.(item(13))]).toEqual([400, false]);
    expect([price.value(item(15)), price.isAtMrp?.(item(15))]).toEqual([500, true]);
  });

  it("picks the best-value pack without an expired price", () => {
    const best = (checked: number) => {
      const discounted = load([brand(300, { checked })], { id: "discounted", best_price_inr: 300, best_cost_per_g_protein: 3 });
      const cheaperMrp = load([], { id: "cheaper-mrp", mrp_inr: 450, best_price_inr: null, best_cost_per_g_protein: null });
      return bestValueVariant({ variants: [discounted, cheaperMrp] } as ProductWithVariants, () => true)?.id;
    };
    expect(best(14)).toBe("discounted");
    expect(best(15)).toBe("cheaper-mrp");
  });

  it("works out ₹/g at MRP itself, in case the stored value is out of date", () => {
    expect(load([], { cost_per_g_protein: 9 }).cost_per_g_protein).toBe(5);
    expect(load([], { serving_size_g: 0, cost_per_g_protein: 9 }).cost_per_g_protein).toBe(9);
  });
});
