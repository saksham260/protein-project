import {
  LocationPrice,
  Platform,
  ProductVariant,
  QuickCommercePlatform,
  RedirectLink,
} from "@/types/product";
import { PLATFORM_INFO } from "@/lib/constants";
import { effectiveCostPerGram, proteinInPack, sellingPrice } from "@/lib/metrics";
import { LOCATION_PRICE_TTL_MS } from "@/lib/livePriceRules";
import { savedPriceProblem } from "@/lib/savedPriceTrust";

export type PriceDisplay =
  | { type: "stored"; price: number }
  | { type: "check_local" };

export interface RedirectLinkOption {
  platform: Platform;
  url: string;
  priceDisplay: PriceDisplay;
  label: string;
}

/**
 * Stores the product page lists on every product even without a saved link: Flipkart Minutes has
 * no saved store links, so it shows its search link until a live check at the viewer's pincode
 * finds the product (owner decision, 15 Dec 2026). Cart and Compare do not use this.
 */
export const PRODUCT_PAGE_EXTRA_STORES: Platform[] = ["flipkart_minutes"];

/** Fixed display order across Product Detail, Cart Drawer, and Compare views. */
export const PLATFORM_ORDER: Platform[] = [
  "d2c",
  "amazon",
  "blinkit",
  "zepto",
  "instamart",
  "flipkart_minutes",
];

const QUICK_COMMERCE_PLATFORMS: QuickCommercePlatform[] = [
  "blinkit",
  "zepto",
  "instamart",
  "flipkart_minutes",
];

/**
 * How long a checked price counts. The brand-store limit applies to the whole site (isBrandPriceConfirmed);
 * the Amazon one is used for JSON-LD structured data & live revalidation TTL checks.
 */
export const AMAZON_PRICE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
export const STORE_PRICE_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

const AMAZON_HOST = /(^|\.)amazon\.(in|com)$/;
const SEARCH_URL_PATTERN = /\/s\?k=|\/s\/\?q=|\/search\?|[?&]q=|\/search\//i;

export function isQuickCommercePlatform(platform: Platform): platform is QuickCommercePlatform {
  return (QUICK_COMMERCE_PLATFORMS as Platform[]).includes(platform);
}

export function isSearchRedirectUrl(url: string): boolean {
  return SEARCH_URL_PATTERN.test(url || "");
}

function amazonTag(): string {
  return process.env.NEXT_PUBLIC_AMAZON_AFFILIATE_TAG || "proteineng-21";
}

/** Adds our Associates tag to Amazon links. Every other store's link comes back unchanged. */
export function withAffiliateTag(url: string): string {
  try {
    const parsed = new URL(url);
    if (!AMAZON_HOST.test(parsed.hostname)) return url;
    parsed.searchParams.set("tag", amazonTag());
    return parsed.toString();
  } catch {
    return url;
  }
}

export function buildRedirectUrl(
  platform: Platform,
  ctx: {
    brandName: string;
    productName: string;
    directUrl?: string | null;
  }
): string {
  const query = encodeURIComponent(`${ctx.brandName} ${ctx.productName}`.trim());

  switch (platform) {
    case "amazon":
      if (ctx.directUrl && ctx.directUrl.startsWith("http")) {
        return withAffiliateTag(ctx.directUrl);
      }
      return `https://www.amazon.in/s?k=${query}&tag=${amazonTag()}`;
    case "blinkit":
      return ctx.directUrl && ctx.directUrl.startsWith("http")
        ? ctx.directUrl
        : `https://blinkit.com/s/?q=${query}`;
    case "zepto":
      return ctx.directUrl && ctx.directUrl.startsWith("http")
        ? ctx.directUrl
        : `https://www.zeptonow.com/search?query=${query}`;
    case "instamart":
      return ctx.directUrl && ctx.directUrl.startsWith("http")
        ? ctx.directUrl
        : `https://www.swiggy.com/instamart/search?query=${query}`;
    case "flipkart_minutes":
      // marketplace=HYPERLOCAL limits Flipkart's search to Minutes (quick-commerce) listings.
      return ctx.directUrl && ctx.directUrl.startsWith("http")
        ? ctx.directUrl
        : `https://www.flipkart.com/search?q=${query}&marketplace=HYPERLOCAL`;
    case "d2c":
      return ctx.directUrl && ctx.directUrl.startsWith("http") ? ctx.directUrl : "#";
  }
}

export function getPriceDisplay(_platform: Platform, storedPrice?: number | null): PriceDisplay {
  if (storedPrice !== null && storedPrice !== undefined && storedPrice > 0) {
    return { type: "stored", price: storedPrice };
  }
  return { type: "check_local" };
}

/**
 * Whether a stored price was checked within the source's fresh window. Used for Google SEO Offer markup and,
 * through isBrandPriceConfirmed, for every brand-store price on the site.
 */
export function isPriceFresh(
  link: Pick<RedirectLink, "platform" | "price_last_checked">,
  now: number = Date.now()
): boolean {
  if (!link.price_last_checked) return false;
  const checkedAt = new Date(link.price_last_checked).getTime();
  if (Number.isNaN(checkedAt) || checkedAt > now + 60_000) return false;
  const age = now - checkedAt;
  return age <= (link.platform === "amazon" ? AMAZON_PRICE_MAX_AGE_MS : STORE_PRICE_MAX_AGE_MS);
}

export interface ResolvedStoreOffer {
  platform: Platform;
  platformName: string;
  icon: string;
  color: string;
  url: string;
  isSearchUrl: boolean;
  price: number | null;
  inStock: boolean | null;
  deliveryEta: string | null;
  priceLastChecked: string | null;
  /**
   * Quick-commerce only: the store answered for the viewer's pincode but lists no matching product.
   */
  notSoldHere: boolean;
  /** True ONLY when >= 2 in-stock stores have known prices and this store matches the lowest price. */
  isCheapest: boolean;
}

/**
 * Whether to label a pack "Out of stock" for this visitor: it is marked sold out, and no store has it in
 * stock for them right now. Only a fresh answer counts (a quick-commerce one for the visitor's own pincode,
 * or Amazon's), so an older price or one from another area never hides the label.
 */
export function isSoldOutForVisitor(
  variant: Pick<ProductVariant, "is_available"> | undefined,
  offers: Pick<ResolvedStoreOffer, "platform" | "inStock" | "priceLastChecked">[],
  now: number = Date.now()
): boolean {
  if (variant?.is_available !== false) return false;
  return !offers.some(({ platform, inStock, priceLastChecked }) => {
    if (platform === "d2c" || inStock !== true || !priceLastChecked) return false;
    const age = now - new Date(priceLastChecked).getTime();
    return age <= (platform === "amazon" ? AMAZON_PRICE_MAX_AGE_MS : LOCATION_PRICE_TTL_MS);
  });
}

export interface VariantPriceSummary {
  offers: ResolvedStoreOffer[];
  lowestPrice: number | null;
  pricedInStockCount: number;
  /** True when at least 2 in-stock stores have selling prices to compare. */
  hasComparison: boolean;
  /** Lowest-priced in-stock store (first in fixed PLATFORM_ORDER on ties), or null if no store is priced. */
  cheapestOffer: ResolvedStoreOffer | null;
  /** Lowest known store price (including location-exact quick-commerce), falling back to variant sellingPrice(). */
  effectiveSellingPrice: number;
  /** ₹/g protein at effectiveSellingPrice, falling back to variant effectiveCostPerGram(). */
  effectiveCostPerGram: number | null;
}

/**
 * Merges nationwide `redirect_links` (`d2c`, `amazon`) with viewer-pincode `location_prices`
 * (`blinkit`, `zepto`, `instamart`) in fixed `PLATFORM_ORDER` and resolves cheapest-store state.
 *
 * Quick-commerce prices come exclusively from `locationPrices` (already scoped to the viewer's
 * exact 6-digit pincode) so a shopper never sees another city's dark-store price.
 */
export function resolveVariantStorePrices(
  variant: ProductVariant | undefined,
  savedPrices: LocationPrice[] = [],
  ctx: {
    brandName?: string;
    productName?: string;
    amazonOverride?: RedirectLink | null;
    /**
     * Stores to list even when this variant has no saved link or local price for them (they get
     * the store's search link until a live check finds the product). The product page passes
     * PRODUCT_PAGE_EXTRA_STORES so Flipkart Minutes shows on every product.
     */
    includePlatforms?: Platform[];
  } = {}
): VariantPriceSummary {
  if (!variant) {
    return {
      offers: [],
      lowestPrice: null,
      pricedInStockCount: 0,
      hasComparison: false,
      cheapestOffer: null,
      effectiveSellingPrice: 0,
      effectiveCostPerGram: null,
    };
  }

  const rawLinks = variant.redirect_links ?? [];
  const baseLinks = ctx.amazonOverride
    ? rawLinks.some((l) => l.platform === "amazon")
      ? rawLinks.map((l) => (l.platform === "amazon" ? ctx.amazonOverride! : l))
      : [...rawLinks, ctx.amazonOverride]
    : rawLinks;
  const brandName = ctx.brandName ?? "";
  const productName = ctx.productName ?? variant.variant_name;

  // Saved prices that may belong to a lookalike product are left out until a live check replaces them.
  const target = {
    brandName,
    productName,
    variantName: variant.variant_name,
    mrpInr: variant.mrp_inr,
    netWeightG: variant.net_weight_g,
    proteinG: variant.protein_g,
  };
  const locationPrices = savedPrices.filter((row) => !savedPriceProblem(row, target));

  // Determine which platforms exist for this variant (keeping fixed PLATFORM_ORDER).
  const extraPlatforms = ctx.includePlatforms ?? [];
  const hasExplicitLinks = baseLinks.length > 0 || locationPrices.length > 0;
  const platformsToInclude: Platform[] = hasExplicitLinks
    ? PLATFORM_ORDER.filter(
        (p) =>
          baseLinks.some((l) => l.platform === p) ||
          (isQuickCommercePlatform(p) && locationPrices.some((lp) => lp.platform === p)) ||
          extraPlatforms.includes(p)
      )
    : PLATFORM_ORDER.filter(
        (p) => (["amazon", "blinkit", "zepto", "instamart"] as Platform[]).includes(p) || extraPlatforms.includes(p)
      );

  const draftOffers = platformsToInclude.map((platform) => {
    const base = baseLinks.find((l) => l.platform === platform);
    const saved = isQuickCommercePlatform(platform)
      ? locationPrices.find((lp) => lp.platform === platform)
      : undefined;
    // The store's latest answer was that it doesn't list this product: an older price no longer stands.
    const isNotSold = saved?.match_status === "not_sold";
    const loc = isNotSold ? undefined : saved;

    // Quick-commerce prices MUST come from the viewer's exact pincode (`locationPrices`).
    const rawPrice = isQuickCommercePlatform(platform)
      ? loc?.price_inr ?? null
      : base?.platform_price_inr ?? null;
    const price = rawPrice !== null && rawPrice > 0 ? Number(rawPrice) : null;

    const inStock = isQuickCommercePlatform(platform)
      ? loc?.in_stock ?? null
      : base?.in_stock ?? null;

    const priceLastChecked = isQuickCommercePlatform(platform)
      ? loc?.price_last_checked ?? null
      : base?.price_last_checked ?? null;

    const deliveryEta =
      isQuickCommercePlatform(platform) && inStock !== false && loc?.delivery_eta
        ? loc.delivery_eta
        : null;

    const directUrl = loc?.deep_link_url || base?.url || null;
    const url = directUrl
      ? withAffiliateTag(directUrl)
      : buildRedirectUrl(platform, { brandName, productName });

    const info = PLATFORM_INFO[platform];

    return {
      platform,
      platformName: platform === "d2c" && brandName ? `${brandName} Official Store` : info.name,
      icon: info.icon,
      color: info.color,
      url,
      isSearchUrl: isSearchRedirectUrl(url),
      price,
      inStock,
      deliveryEta,
      priceLastChecked,
      notSoldHere: isNotSold,
      isCheapest: false,
    };
  });

  const pricedInStock = draftOffers.filter((o) => o.price !== null && o.inStock !== false);
  const pricedInStockCount = pricedInStock.length;
  const hasComparison = pricedInStockCount >= 2;
  const lowestPrice =
    pricedInStockCount > 0 ? Math.min(...pricedInStock.map((o) => o.price!)) : null;

  const offers: ResolvedStoreOffer[] = draftOffers.map((offer) => ({
    ...offer,
    isCheapest:
      hasComparison &&
      lowestPrice !== null &&
      offer.inStock !== false &&
      offer.price === lowestPrice,
  }));

  const cheapestOffer =
    lowestPrice !== null
      ? offers.find((o) => o.inStock !== false && o.price === lowestPrice) ?? null
      : null;

  const resolvedSellingPrice = lowestPrice ?? sellingPrice(variant);
  // null when a multi-serve pack has no serving size (main's 2026-12-02 rule): no trustworthy ₹/g then.
  const packProtein = proteinInPack(variant);
  const resolvedCostPerGram =
    lowestPrice !== null && packProtein !== null && packProtein > 0
      ? lowestPrice / packProtein
      : effectiveCostPerGram(variant);

  return {
    offers,
    lowestPrice,
    pricedInStockCount,
    hasComparison,
    cheapestOffer,
    effectiveSellingPrice: resolvedSellingPrice,
    effectiveCostPerGram: resolvedCostPerGram,
  };
}
