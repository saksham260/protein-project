import type { LocationPrice } from "@/types/product";
import {
  flavourOrTextureConflict,
  nameFromStoreLink,
  sameMrp,
  varietyConflict,
  type VarietyTarget,
} from "@/lib/varietyRules";

/** `source` on prices matched with the variety rules. Older matches carry LEGACY_MATCH_SOURCE. */
export const LIVE_MATCH_SOURCE = "apify-v2";
export const LEGACY_MATCH_SOURCE = "apify";

type SavedRow = Pick<LocationPrice, "source" | "price_inr" | "mrp_inr" | "in_stock" | "deep_link_url">;

/**
 * Why a saved quick-commerce price can't be shown, or null when it can. Prices saved before the
 * variety rules may belong to a lookalike and the listing's name was not kept, so they are checked
 * against what the row does hold: the name inside the store link, else the listing's MRP.
 * A live check at that pincode replaces the row with a properly matched one.
 */
export function savedPriceProblem(row: SavedRow, target: VarietyTarget): string | null {
  if (row.source !== LEGACY_MATCH_SOURCE) return null;
  const isStatusOnly = row.price_inr == null && row.in_stock == null;
  if (isStatusOnly) return null;

  const mrpInr = row.mrp_inr != null ? Number(row.mrp_inr) : null;
  const title = nameFromStoreLink(row.deep_link_url);
  if (title === null) return sameMrp(target.mrpInr, mrpInr) ? null : "no name saved and the MRP differs";
  return (
    varietyConflict(target, { title, mrpInr }) ??
    flavourOrTextureConflict(`${target.variantName} ${target.productName}`, title)
  );
}
