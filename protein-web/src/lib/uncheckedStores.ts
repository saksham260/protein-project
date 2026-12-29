import type { RedirectLink } from "@/types/product";
import { isPriceFresh, type ResolvedStoreOffer } from "@/lib/redirect";
import { formatPrice } from "@/lib/utils";

/**
 * Brand stores that the weekly check never opens, because their terms forbid automated reading or the
 * store refused our bot. The reasons and dates are next to the Python list. Nothing updates a price or a
 * "sold out" mark saved for them, so the site ignores both and shows the MRP (owner decisions, 29 Dec 2026).
 * Same list as STORES_THAT_FORBID_BOTS in protein-etl/src/pricing/d2c.py (a test compares the two).
 * Written without "www."; every subdomain is covered too.
 */
export const UNCHECKED_STORES = [
  "alpino.store",
  "anveshan.farm",
  "beastlife.in",
  "chaseprotein.com",
  "cosmix.in",
  "eatanytime.in",
  "eatbetterco.com",
  "fuelone.in",
  "getphab.com",
  "maxprotein.in",
  "milkymist.com",
  "muscleblaze.com",
  "nutrabay.com",
  "nutrabox.in",
  "opensecret.in",
  "originnutrition.in",
  "plantigo.in",
  "provilac.com",
  "scitron.com",
  "sleepyowl.co",
  "taalifoods.in",
  "thebutternutcompany.com",
  "theisopurecompany.com",
  "thewholetruthfoods.com",
  "twfflours.com",
  "wickedgud.com",
];

/** True for a brand's own store in UNCHECKED_STORES. */
export function isUncheckedStore({ platform, url }: Pick<RedirectLink, "platform" | "url">): boolean {
  if (platform !== "d2c") return false;
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  return UNCHECKED_STORES.some((store) => host === store || host.endsWith(`.${store}`));
}

/**
 * The one rule for brand-store prices: what is saved for a brand's own store counts only when our check
 * confirmed it in the last 14 days (owner decision, 29 Dec 2026). Never checked means not confirmed, also
 * for a price that was typed in by hand. Google's price markup has the same limit (isPriceFresh).
 */
export function isBrandPriceConfirmed(
  link: Pick<RedirectLink, "platform" | "url" | "price_last_checked">,
  now: number = Date.now()
): boolean {
  return link.platform === "d2c" && !isUncheckedStore(link) && isPriceFresh(link, now);
}

/** What a brand store's link shows when it has no confirmed price; null for every other link. */
export function brandStoreMrpText(
  offer: Pick<ResolvedStoreOffer, "platform" | "price">,
  mrpInr: number | null | undefined
): string | null {
  if (offer.platform !== "d2c" || offer.price !== null) return null;
  return mrpInr && mrpInr > 0 ? `MRP ${formatPrice(mrpInr)} · See price on site` : "See price on site";
}
