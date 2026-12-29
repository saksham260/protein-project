import type { ProductVariant, RedirectLink } from "@/types/product";
import { proteinInPack } from "@/lib/metrics";
import { isBrandPriceConfirmed } from "@/lib/uncheckedStores";
import { canonicalDietaryTag } from "@/lib/utils";

// Corrections applied to every variant as it is loaded, so the live database and the seed catalog read the same.

const GLYCEMIC_POLYOLS = /\b(maltitol|sorbitol|xylitol|isomalt|lactitol|mannitol|hydrogenated glucose syrup|ins 965)\b/;
const POLYOL_NAMES = ["maltitol", "sorbitol", "xylitol", "isomalt", "lactitol", "mannitol", "erythritol"];
const SUGAR_DENIALS = /sugar[- ]?free|no added sugar|no sugar|without sugar|sugar alcohol|sugar substitute/g;
const ADDED_SUGARS =
  /(?<![a-z-])(sugar|jaggery|gur|honey|glucose|dextrose|fructose|corn syrup|invert syrup|date syrup|rice syrup|maple syrup)\b/;
const NOT_VEGETARIAN = /\b(eggs?|albumen|gelatine?|collagen)\b/;

function ingredientText(v: Pick<ProductVariant, "ingredient_list">): string {
  return (v.ingredient_list ?? []).join(" , ").toLowerCase();
}

/** The sweeteners behind the polyol figure, as named on the ingredient list. */
export function polyolLabel(v: Pick<ProductVariant, "ingredient_list">): string {
  const text = ingredientText(v);
  const named = POLYOL_NAMES.filter((name) => text.includes(name));
  if (text.includes("ins 965") && !named.includes("maltitol")) named.unshift("maltitol");
  if (named.length === 0) return "Polyols";
  return `Polyols (${named.map((n) => n[0].toUpperCase() + n.slice(1)).join(", ")})`;
}

/** Only sweeteners the body barely absorbs come off net carbs; maltitol and friends still raise blood sugar. */
export function correctedNetCarbs(
  v: Pick<
    ProductVariant,
    "ingredient_list" | "total_carbs_g" | "dietary_fiber_g" | "non_glycemic_polyols_g" | "true_net_carbs_g"
  >
): number | null {
  if (!v.non_glycemic_polyols_g || !GLYCEMIC_POLYOLS.test(ingredientText(v))) return v.true_net_carbs_g;
  return Number(Math.max(0, v.total_carbs_g - v.dietary_fiber_g).toFixed(2));
}

/** Canonical tags, minus any the variant's own label contradicts. */
export function cleanDietaryTags(
  v: Pick<ProductVariant, "dietary_tags" | "ingredient_list" | "added_sugars_g">
): string[] {
  const text = ingredientText(v);
  const hasAddedSugar = (v.added_sugars_g ?? 0) > 0 || ADDED_SUGARS.test(text.replace(SUGAR_DENIALS, " "));
  const tags = (v.dietary_tags ?? []).map(canonicalDietaryTag);
  return [...new Set(tags)].filter((tag) => {
    if (tag === "no-added-sugar") return !hasAddedSugar;
    if (tag === "vegetarian") return !NOT_VEGETARIAN.test(text);
    return Boolean(tag);
  });
}

/** The best price fields for these store prices; empty when there are none, so pages fall back to the MRP. */
function bestPriceFields(v: ProductVariant, prices: number[]) {
  const best = prices.length > 0 ? Math.min(...prices) : null;
  return { best_price_inr: best, best_cost_per_g_protein: best === null ? null : costPerGram(v, best) };
}

function costPerGram(v: ProductVariant, price: number): number | null {
  const protein = proteinInPack(v);
  return protein ? Number((price / protein).toFixed(2)) : null;
}

/** Brand-store and Amazon prices a shopper can pay now. */
function buyablePrices(links: RedirectLink[]): number[] {
  return links
    .filter((l) => (l.platform === "d2c" || l.platform === "amazon") && l.in_stock !== false)
    .map((l) => Number(l.platform_price_inr))
    .filter((price) => price > 0);
}

/**
 * Leaves out what was saved for a brand store when no recent check confirmed it (isBrandPriceConfirmed):
 * its price, its sold-out mark, and the stored best price, which may have come from it.
 */
export function withoutUnconfirmedPrices<T extends ProductVariant>(v: T, now: number = Date.now()): T {
  const isUnconfirmed = (l: RedirectLink) => l.platform === "d2c" && !isBrandPriceConfirmed(l, now);
  if (!v.redirect_links?.some(isUnconfirmed)) return v;
  const links = v.redirect_links.map((l) =>
    isUnconfirmed(l) ? { ...l, platform_price_inr: null, in_stock: null } : l
  );
  return { ...v, redirect_links: links, is_available: true, ...bestPriceFields(v, buyablePrices(links)) };
}

/**
 * Lines up a variant's stock and best price with its brand-store and Amazon links:
 * - A card added while its brand store was sold out (`is_available` false) marks that store's link as
 *   out of stock until a price check says otherwise. Stock nobody has checked stays unknown (null).
 * - The best price never comes from a store that is out of stock. Another store's price takes its
 *   place, or none, so pages fall back to the MRP.
 */
export function withStockFacts<T extends ProductVariant>(v: T): T {
  if (!v.redirect_links?.length) return v;
  const links = v.redirect_links.map((l) =>
    l.platform === "d2c" && l.in_stock == null && v.is_available === false ? { ...l, in_stock: false } : l
  );
  const isBackInStock = links.some((l) => l.platform === "d2c" && l.in_stock === true);
  const checked = { ...v, redirect_links: links, is_available: isBackInStock ? true : v.is_available };

  if (v.best_price_inr == null) return checked;
  const bestPrice = Number(v.best_price_inr);
  const priced = links.filter((l) => (l.platform === "d2c" || l.platform === "amazon") && Number(l.platform_price_inr) > 0);
  const isSoldOutPrice = priced.some((l) => l.in_stock === false && Number(l.platform_price_inr) <= bestPrice);
  const buyable = buyablePrices(links);
  if (!isSoldOutPrice || buyable.some((price) => price <= bestPrice)) return checked;

  return { ...checked, ...bestPriceFields(v, buyable) };
}

export function normalizeVariantFacts<T extends ProductVariant>(v: T, now: number = Date.now()): T {
  return {
    ...withStockFacts(withoutUnconfirmedPrices(v, now)),
    // Worked out here because a few stored values were not updated when the MRP was.
    cost_per_g_protein: (v.mrp_inr > 0 ? costPerGram(v, v.mrp_inr) : null) ?? v.cost_per_g_protein,
    dietary_tags: cleanDietaryTags(v),
    true_net_carbs_g: correctedNetCarbs(v),
  };
}
