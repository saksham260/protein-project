import { beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProductCard } from "@/components/product/ProductCard";
import { ProductDetail } from "@/components/product/ProductDetail";
import { getProductBySlug } from "@/lib/data";
import type { LocationPrice, ProductVariant, ProductWithVariants } from "@/types/product";

// The seed catalogue is used whatever .env.local holds, and nothing here may reach a store or the database.
vi.mock("@/lib/supabase/client", async (original) => ({
  ...(await original<typeof import("@/lib/supabase/client")>()),
  isSupabaseConfigured: () => false,
}));
vi.mock("@/context/CartContext", () => ({
  useCart: () => ({ isInCart: () => false, addItem: vi.fn(), removeItem: vi.fn(), openCart: vi.fn() }),
}));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ user: null }) }));
/** What the stores answered for the visitor's pincode; empty until a check finishes. */
let nearby: LocationPrice[] = [];
vi.mock("@/hooks/useLocationPrices", async (original) => ({
  ...(await original<typeof import("@/hooks/useLocationPrices")>()),
  useLocationPrices: () => ({
    getForVariant: (id?: string | null) => nearby.filter((row) => row.variant_id === id),
    getAmazonOverride: () => null,
  }),
}));

const LABEL = "Out of stock";
const count = (html: string) => html.split(LABEL).length - 1;
const page = (product: ProductWithVariants) => renderToStaticMarkup(createElement(ProductDetail, { product }));
const card = (product: ProductWithVariants) => renderToStaticMarkup(createElement(ProductCard, { product }));
/** The name block: from the page's h1 to the price strip. */
const nameBlock = (html: string) => html.slice(html.indexOf("<h1"), html.indexOf("Calories", html.indexOf("<h1")));

describe("Out of stock on the product page", () => {
  let base: ProductWithVariants;
  const withPacks = (...stock: boolean[]): ProductWithVariants => ({
    ...base,
    variants: stock.map(
      (is_available, i): ProductVariant => ({
        ...base.variants[0],
        id: `pack-${i}`,
        variant_name: `Pack ${i}`,
        is_available,
        redirect_links: [],
      })
    ),
  });

  const blinkit = (variantId: string, in_stock: boolean, hoursAgo = 1): LocationPrice => ({
    id: `row-${variantId}`,
    variant_id: variantId,
    platform: "blinkit",
    pincode: "000000",
    price_inr: 139,
    in_stock,
    source: "apify-v2",
    price_last_checked: new Date(Date.now() - hoursAgo * 60 * 60 * 1000).toISOString(),
    match_status: "matched",
  });

  beforeEach(async () => {
    nearby = [];
    base = (await getProductBySlug("id-fresh-soft-creamy-paneer"))!;
    expect(base).toBeTruthy();
  });

  it("shows for a sold-out product with one pack, as its card does", () => {
    const product = withPacks(false);
    expect(count(card(product))).toBe(1);
    expect(count(nameBlock(page(product)))).toBe(1);
  });

  it("does not show when the pack is available", () => {
    expect(count(card(withPacks(true)))).toBe(0);
    expect(count(page(withPacks(true)))).toBe(0);
  });

  it("does not put another pack's label next to the name", () => {
    const html = page(withPacks(true, false));
    expect(count(nameBlock(html))).toBe(0);
    expect(count(html)).toBe(1); // only on the sold-out pack in the picker
  });

  it("goes away on the page and the card when a store near the visitor has it, with a price to buy at", () => {
    const product = withPacks(false);
    expect(count(nameBlock(page(product)))).toBe(1); // before the store has answered
    nearby = [blinkit("pack-0", true)];
    expect(count(page(product))).toBe(0);
    expect(count(card(product))).toBe(0);
    expect(page(product)).toContain("139");
    expect(page(product)).toContain("<span>Buy</span>");
  });

  it("stays when the nearby store is sold out too, or its answer is old", () => {
    const product = withPacks(false);
    nearby = [blinkit("pack-0", false)];
    expect(count(nameBlock(page(product)))).toBe(1);
    expect(page(product)).not.toContain("<span>Buy</span>");
    nearby = [blinkit("pack-0", true, 48)];
    expect(count(nameBlock(page(product)))).toBe(1);
    expect(count(card(product))).toBe(1);
  });

  it("clears only the pack the store has, in the picker too", () => {
    nearby = [blinkit("pack-0", true)];
    const html = page(withPacks(false, false));
    expect(count(nameBlock(html))).toBe(0);
    expect(count(html)).toBe(1); // the other pack, in the picker
  });

  it("is right for the iD paneer in the catalogue", () => {
    expect(base.variants).toHaveLength(1);
    expect(count(nameBlock(page(base)))).toBe(1);
  });
});
