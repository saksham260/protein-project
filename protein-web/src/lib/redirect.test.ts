import { describe, it, expect } from "vitest";
import {
  buildRedirectUrl,
  getPriceDisplay,
  isPriceFresh,
  isSoldOutForVisitor,
  resolveVariantStorePrices,
  withAffiliateTag,
} from "./redirect";
import type { LocationPrice, ProductVariant } from "@/types/product";

function makeVariant(overrides: Partial<ProductVariant> = {}): ProductVariant {
  return {
    id: "v-1",
    product_id: "p-1",
    variant_name: "Chocolate 1kg",
    slug: "chocolate-1kg",
    sku: "SKU-1",
    barcode_ean: null,
    mrp_inr: 2999,
    net_weight_g: 1000,
    serving_size_g: 33,
    servings_per_pack: 30,
    serving_size_label: "1 scoop",
    calories_kcal: 120,
    protein_g: 24,
    total_fat_g: 1.5,
    saturated_fat_g: 1,
    trans_fat_g: 0,
    cholesterol_mg: 30,
    total_carbs_g: 3,
    dietary_fiber_g: 0,
    total_sugars_g: 1,
    added_sugars_g: 0,
    sodium_mg: 50,
    additional_nutrients: {},
    ingredient_list: ["Whey Protein Isolate"],
    ingredient_deck_raw: [],
    allergens: ["milk"],
    dietary_tags: ["vegetarian"],
    primary_protein_source: "Whey Protein Isolate",
    protein_tier: "Tier 1",
    has_added_free_form_aminos: false,
    cost_per_g_protein: 4.12,
    protein_density_pct: 80,
    true_net_carbs_g: 3,
    best_price_inr: 2499,
    best_cost_per_g_protein: 3.44,
    image_url: null,
    is_active: true,
    last_verified_at: "2026-11-01T00:00:00Z",
    created_at: "2026-11-01T00:00:00Z",
    updated_at: "2026-11-01T00:00:00Z",
    redirect_links: [],
    ...overrides,
  };
}

describe("Suite 15: Redirect URL and Price Display", () => {
  describe("buildRedirectUrl", () => {
    it("appends affiliate tag to direct Amazon URL", () => {
      const url = buildRedirectUrl("amazon", {
        brandName: "MuscleBlaze",
        productName: "Biozyme Whey",
        directUrl: "https://www.amazon.in/dp/B07XJ8C8F5",
      });
      expect(url).toContain("https://www.amazon.in/dp/B07XJ8C8F5");
      expect(url).toContain("tag=proteineng-21");
    });

    it("builds Amazon search URL with affiliate tag when directUrl is absent", () => {
      const url = buildRedirectUrl("amazon", {
        brandName: "Nakpro",
        productName: "Gold Whey",
      });
      expect(url).toContain("https://www.amazon.in/s?k=Nakpro%20Gold%20Whey");
      expect(url).toContain("tag=proteineng-21");
    });

    it("builds Blinkit search URL", () => {
      const url = buildRedirectUrl("blinkit", {
        brandName: "The Whole Truth",
        productName: "Cocoa Bar",
      });
      expect(url).toBe("https://blinkit.com/s/?q=The%20Whole%20Truth%20Cocoa%20Bar");
    });

    it("builds Zepto search URL", () => {
      const url = buildRedirectUrl("zepto", {
        brandName: "Yoga Bar",
        productName: "Whey Bar",
      });
      expect(url).toBe("https://www.zeptonow.com/search?query=Yoga%20Bar%20Whey%20Bar");
    });

    it("builds Instamart search URL", () => {
      const url = buildRedirectUrl("instamart", {
        brandName: "Amul",
        productName: "Protein Lassi",
      });
      expect(url).toBe("https://www.swiggy.com/instamart/search?query=Amul%20Protein%20Lassi");
    });

    it("returns direct D2C URL when provided", () => {
      const url = buildRedirectUrl("d2c", {
        brandName: "Brand",
        productName: "Product",
        directUrl: "https://brand.com/products/protein-bar",
      });
      expect(url).toBe("https://brand.com/products/protein-bar");
    });

    it("returns '#' for D2C when directUrl is missing", () => {
      const url = buildRedirectUrl("d2c", {
        brandName: "Brand",
        productName: "Product",
      });
      expect(url).toBe("#");
    });
  });

  describe("withAffiliateTag", () => {
    it("tags stored Amazon search and product links", () => {
      expect(withAffiliateTag("https://www.amazon.in/s?k=whey")).toContain("tag=proteineng-21");
      expect(withAffiliateTag("https://www.amazon.in/dp/B07XJ8C8F5")).toContain("tag=proteineng-21");
    });

    it("replaces a tag already on the link", () => {
      const url = withAffiliateTag("https://www.amazon.in/dp/B07XJ8C8F5?tag=someone-else-21");
      expect(url).not.toContain("someone-else");
    });

    it("leaves other stores and malformed links alone", () => {
      expect(withAffiliateTag("https://blinkit.com/s/?q=whey")).toBe("https://blinkit.com/s/?q=whey");
      expect(withAffiliateTag("https://notamazon.in/dp/1")).toBe("https://notamazon.in/dp/1");
      expect(withAffiliateTag("not a url")).toBe("not a url");
    });
  });

  describe("isPriceFresh", () => {
    const now = Date.parse("2026-11-01T12:00:00Z");

    it("drops Amazon prices after 24 hours", () => {
      const checked = (hours: number) => new Date(now - hours * 3600000).toISOString();
      expect(isPriceFresh({ platform: "amazon", price_last_checked: checked(23) }, now)).toBe(true);
      expect(isPriceFresh({ platform: "amazon", price_last_checked: checked(25) }, now)).toBe(false);
    });

    it("gives brand-store prices 14 days", () => {
      const checked = (days: number) => new Date(now - days * 86400000).toISOString();
      expect(isPriceFresh({ platform: "d2c", price_last_checked: checked(13) }, now)).toBe(true);
      expect(isPriceFresh({ platform: "d2c", price_last_checked: checked(14) }, now)).toBe(true);
      expect(isPriceFresh({ platform: "d2c", price_last_checked: checked(15) }, now)).toBe(false);
    });

    it("never relies on a price with no check time (uploaded or seed prices of unknown age)", () => {
      expect(isPriceFresh({ platform: "d2c", price_last_checked: null }, now)).toBe(false);
      expect(isPriceFresh({ platform: "amazon", price_last_checked: null }, now)).toBe(false);
    });

    it("rejects unreadable or future check times", () => {
      expect(isPriceFresh({ platform: "d2c", price_last_checked: "not a date" }, now)).toBe(false);
      const tomorrow = new Date(now + 86400000).toISOString();
      expect(isPriceFresh({ platform: "d2c", price_last_checked: tomorrow }, now)).toBe(false);
    });
  });

  describe("getPriceDisplay", () => {
    it("returns stored price when a positive price is provided for any platform", () => {
      expect(getPriceDisplay("amazon", 2499)).toEqual({ type: "stored", price: 2499 });
      expect(getPriceDisplay("d2c", 135)).toEqual({ type: "stored", price: 135 });
      expect(getPriceDisplay("blinkit", 99)).toEqual({ type: "stored", price: 99 });
      expect(getPriceDisplay("zepto", 150)).toEqual({ type: "stored", price: 150 });
      expect(getPriceDisplay("instamart", 200)).toEqual({ type: "stored", price: 200 });
    });

    it("returns check_local when price is null or zero", () => {
      expect(getPriceDisplay("amazon", null)).toEqual({ type: "check_local" });
      expect(getPriceDisplay("amazon", 0)).toEqual({ type: "check_local" });
      expect(getPriceDisplay("blinkit", null)).toEqual({ type: "check_local" });
    });
  });

  describe("resolveVariantStorePrices", () => {
    it("does not mark a single priced store as Cheapest Option", () => {
      const variant = makeVariant({
        redirect_links: [
          {
            id: "rl-1",
            variant_id: "v-1",
            platform: "d2c",
            url: "https://brand.com/products/whey",
            platform_price_inr: 2199,
            price_last_checked: "2026-11-01T10:00:00Z",
            in_stock: true,
            created_at: "2026-11-01T00:00:00Z",
          },
          {
            id: "rl-2",
            variant_id: "v-1",
            platform: "amazon",
            url: "https://www.amazon.in/s?k=whey",
            platform_price_inr: null,
            price_last_checked: null,
            created_at: "2026-11-01T00:00:00Z",
          },
        ],
      });

      const summary = resolveVariantStorePrices(variant, []);
      expect(summary.pricedInStockCount).toBe(1);
      expect(summary.hasComparison).toBe(false);
      expect(summary.offers.every((o) => !o.isCheapest)).toBe(true);
      expect(summary.effectiveSellingPrice).toBe(2199);
    });

    it("marks the lowest in-stock store as Cheapest Option while keeping fixed order and showing OOS stores", () => {
      const variant = makeVariant({
        redirect_links: [
          {
            id: "rl-1",
            variant_id: "v-1",
            platform: "d2c",
            url: "https://brand.com/products/whey",
            platform_price_inr: 2299,
            price_last_checked: "2026-10-20T10:00:00Z",
            in_stock: true,
            created_at: "2026-11-01T00:00:00Z",
          },
          {
            id: "rl-2",
            variant_id: "v-1",
            platform: "amazon",
            url: "https://www.amazon.in/dp/B07XJ8C8F5",
            platform_price_inr: 1999,
            price_last_checked: "2026-10-20T10:00:00Z",
            in_stock: false,
            created_at: "2026-11-01T00:00:00Z",
          },
          {
            id: "rl-3",
            variant_id: "v-1",
            platform: "zepto",
            url: "https://www.zeptonow.com/search?query=whey",
            platform_price_inr: 1800,
            price_last_checked: null,
            created_at: "2026-11-01T00:00:00Z",
          },
        ],
      });

      // Without viewer pincode locationPrices, zepto's un-scoped price is ignored; with locationPrices it competes:
      const summary = resolveVariantStorePrices(variant, [
        {
          id: "lp-1",
          variant_id: "v-1",
          platform: "zepto",
          pincode: "560034",
          price_inr: 2099,
          in_stock: true,
          delivery_eta: "9 mins",
          deep_link_url: "https://www.zeptonow.com/pn/whey/pvid/123",
          price_last_checked: "2026-11-01T11:00:00Z",
        },
      ]);

      expect(summary.offers.map((o) => o.platform)).toEqual(["d2c", "amazon", "zepto"]);
      expect(summary.hasComparison).toBe(true);
      expect(summary.lowestPrice).toBe(2099);
      expect(summary.cheapestOffer?.platform).toBe("zepto");
      expect(summary.cheapestOffer?.deliveryEta).toBe("9 mins");
      expect(summary.offers.find((o) => o.platform === "amazon")?.inStock).toBe(false);
      expect(summary.offers.find((o) => o.platform === "amazon")?.isCheapest).toBe(false);
    });
  });
});

describe("resolveVariantStorePrices includePlatforms (product page extra stores)", () => {
  const variantWithLinks = (): ProductVariant =>
    makeVariant({
      redirect_links: [
        {
          id: "rl-1",
          variant_id: "v-1",
          platform: "blinkit",
          url: "https://blinkit.com/s/?q=whey",
          platform_price_inr: null,
          price_last_checked: null,
          created_at: "2026-11-01T00:00:00Z",
        },
      ],
    });

  it("lists Flipkart Minutes with its search link when asked, even without a saved link", () => {
    const summary = resolveVariantStorePrices(variantWithLinks(), [], {
      brandName: "Brand",
      productName: "Whey",
      includePlatforms: ["flipkart_minutes"],
    });
    const minutes = summary.offers.find((o) => o.platform === "flipkart_minutes");
    expect(minutes).toBeDefined();
    expect(minutes?.price).toBeNull();
    expect(minutes?.isSearchUrl).toBe(true);
    expect(minutes?.url).toContain("flipkart.com/search?q=");
    expect(summary.offers.map((o) => o.platform)).toEqual(["blinkit", "flipkart_minutes"]);
  });

  it("does not list Flipkart Minutes when not asked and nothing is saved for it", () => {
    const summary = resolveVariantStorePrices(variantWithLinks(), []);
    expect(summary.offers.some((o) => o.platform === "flipkart_minutes")).toBe(false);
  });

  it("adds the extra store to the default list for a variant with no links", () => {
    const summary = resolveVariantStorePrices(makeVariant({ redirect_links: [] }), [], {
      includePlatforms: ["flipkart_minutes"],
    });
    expect(summary.offers.map((o) => o.platform)).toEqual([
      "amazon",
      "blinkit",
      "zepto",
      "instamart",
      "flipkart_minutes",
    ]);
  });
});

describe("resolveVariantStorePrices: lookalikes and stores that dropped the product", () => {
  const savedRow = (overrides: Partial<LocationPrice> = {}): LocationPrice => ({
    id: "lp-1",
    variant_id: "v-1",
    platform: "blinkit",
    pincode: "560034",
    price_inr: 2099,
    mrp_inr: 2999,
    in_stock: true,
    source: "apify",
    match_status: "matched",
    deep_link_url: "https://blinkit.com/prn/x/prid/1",
    price_last_checked: "2026-12-15T11:00:00Z",
    ...overrides,
  });
  const resolve = (row: LocationPrice) =>
    resolveVariantStorePrices(makeVariant({ best_price_inr: null }), [row], {
      brandName: "Brand",
      productName: "Whey",
      includePlatforms: ["blinkit"],
    });

  it("shows neither the price nor the link of an old match that may be another product", () => {
    const summary = resolve(savedRow({ mrp_inr: 2499 }));
    expect(summary.lowestPrice).toBeNull();
    expect(summary.offers.find((o) => o.platform === "blinkit")?.isSearchUrl).toBe(true);
    expect(resolve(savedRow()).lowestPrice).toBe(2099);
  });

  it("drops an older price once the store no longer lists the product", () => {
    const summary = resolve(savedRow({ source: "apify-v2", match_status: "not_sold" }));
    const blinkit = summary.offers.find((o) => o.platform === "blinkit");
    expect(blinkit).toMatchObject({ price: null, notSoldHere: true, isSearchUrl: true });
    expect(summary.effectiveSellingPrice).toBe(2999);
  });

  it("keeps another store's offer when the brand store is sold out", () => {
    const variant = makeVariant({
      best_price_inr: null,
      redirect_links: [
        {
          id: "rl-1",
          variant_id: "v-1",
          platform: "d2c",
          url: "https://brand.com/products/whey",
          platform_price_inr: 1999,
          price_last_checked: "2026-12-15T10:00:00Z",
          in_stock: false,
          created_at: "2026-11-01T00:00:00Z",
        },
      ],
    });
    const summary = resolveVariantStorePrices(variant, [savedRow()], { brandName: "Brand", productName: "Whey" });
    expect(summary.cheapestOffer?.platform).toBe("blinkit");
    expect(summary.effectiveSellingPrice).toBe(2099);
    expect(summary.offers.find((o) => o.platform === "d2c")).toMatchObject({ inStock: false, isCheapest: false });
  });
});

describe("isSoldOutForVisitor", () => {
  const now = Date.parse("2027-01-02T12:00:00Z");
  const hoursAgo = (hours: number) => new Date(now - hours * 60 * 60 * 1000).toISOString();
  const soldOut = { is_available: false };
  const offer = (platform: "blinkit" | "amazon" | "d2c", inStock: boolean | null, checked: string | null) => ({
    platform,
    inStock,
    priceLastChecked: checked,
  });

  it("never labels a pack that is not marked sold out", () => {
    expect(isSoldOutForVisitor({ is_available: true }, [offer("blinkit", false, hoursAgo(1))], now)).toBe(false);
    expect(isSoldOutForVisitor({}, [], now)).toBe(false);
    expect(isSoldOutForVisitor(undefined, [], now)).toBe(false);
  });

  it("keeps the label when no store has answered, or the stores say sold out", () => {
    expect(isSoldOutForVisitor(soldOut, [], now)).toBe(true);
    expect(isSoldOutForVisitor(soldOut, [offer("blinkit", null, null)], now)).toBe(true);
    expect(isSoldOutForVisitor(soldOut, [offer("blinkit", false, hoursAgo(1))], now)).toBe(true);
  });

  it("hides it when one store has the pack in stock now", () => {
    const offers = [offer("amazon", false, hoursAgo(1)), offer("blinkit", true, hoursAgo(1))];
    expect(isSoldOutForVisitor(soldOut, offers, now)).toBe(false);
    expect(isSoldOutForVisitor(soldOut, [offer("amazon", true, hoursAgo(23))], now)).toBe(false);
  });

  it("does not trust an old answer, or one without a check time", () => {
    expect(isSoldOutForVisitor(soldOut, [offer("blinkit", true, hoursAgo(7))], now)).toBe(true);
    expect(isSoldOutForVisitor(soldOut, [offer("amazon", true, hoursAgo(25))], now)).toBe(true);
    expect(isSoldOutForVisitor(soldOut, [offer("blinkit", true, null)], now)).toBe(true);
  });
});
