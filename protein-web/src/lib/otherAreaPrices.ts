import type { LocationPrice, QuickCommercePlatform } from "@/types/product";

/** Newest saved quick-commerce price per store, taken from pincodes other than the viewer's. */
export type OtherAreaPriceMap = Partial<Record<QuickCommercePlatform, LocationPrice>>;

const QUICK_PLATFORMS: QuickCommercePlatform[] = ["blinkit", "zepto", "instamart", "flipkart_minutes"];

function checkedAtMs(row: Pick<LocationPrice, "price_last_checked">): number {
  if (!row.price_last_checked) return Number.NaN;
  return new Date(row.price_last_checked).getTime();
}

/**
 * Picks, for each quick-commerce store, the most recently checked saved price from another pincode.
 * Used only as a labelled fallback on the product page when the viewer's own pincode has no price
 * for that store yet; it never feeds the cheapest-store or ₹/g calculations.
 *
 * Rows are skipped when they belong to the viewer's pincode, have no positive price, or have no
 * valid check time.
 */
export function pickOtherAreaPrices(rows: LocationPrice[], viewerPincode: string): OtherAreaPriceMap {
  const picked: OtherAreaPriceMap = {};
  for (const row of rows) {
    if (!QUICK_PLATFORMS.includes(row.platform)) continue;
    if (viewerPincode && row.pincode === viewerPincode) continue;
    const price = row.price_inr != null ? Number(row.price_inr) : null;
    if (price === null || !(price > 0)) continue;
    const checkedAt = checkedAtMs(row);
    if (Number.isNaN(checkedAt)) continue;

    const current = picked[row.platform];
    if (!current || checkedAt > checkedAtMs(current)) {
      picked[row.platform] = { ...row, price_inr: price };
    }
  }
  return picked;
}
