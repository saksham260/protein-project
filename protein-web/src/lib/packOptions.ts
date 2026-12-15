/**
 * Pack-size ("buy as bundle") options for a product card.
 *
 * A card shows one flavour at a time. Its bundle options are the variants of that same flavour that differ
 * only in how many units come in the pack: a single bar, a pack of 8, a pack of 16. The options only appear
 * when at least one of them is a multi-unit pack, so cards whose variants are just different tub sizes
 * (1 kg / 2 kg) or different flavours show no picker.
 */

export interface PackVariant {
  id: string;
  variant_name?: string | null;
  net_weight_g?: number | null;
  is_available?: boolean | null;
}

export interface PackOption<T extends PackVariant> {
  variant: T;
  count: number;
  label: string;
}

const COUNT_PATTERNS: RegExp[] = [
  /\b(?:pack|box|set|case|carton)\s+of\s+(\d+)\b/i, // Pack of 8, Box of 5
  /\b(\d+)\s*x\s*\d/i, // 6 x 250ml, 2 x 1kg
  /\d\s*(?:k?g|ml|l)\s*x\s*(\d+)\b/i, // 1kg x 2, 320g x 3
  /\b(\d+)\s*(?:sachets|bars|packs|bottles|pieces|pcs|cans|cookies|wraps|units|pouches)\b/i, // 30 Sachets
];

/** How many units a variant's pack holds, read from its name. Unnamed counts are 1 (a single item). */
export function packCount(variantName?: string | null): number {
  const name = variantName || "";
  if (/\bsingle\b/i.test(name)) return 1;
  for (const re of COUNT_PATTERNS) {
    const m = name.match(re);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > 0) return n;
    }
  }
  return 1;
}

/** The flavour part of a variant name, with every pack, unit and size word removed. */
export function flavourKey(variantName?: string | null): string {
  return (variantName || "")
    .toLowerCase()
    .replace(/[()[\],/]/g, " ")
    .replace(/\b(?:pack|box|set|case|carton)\s+of\s+\d+\b/g, " ")
    .replace(/\b\d+(?:\.\d+)?\s*(?:k?g|ml|l|lbs?)\b/g, " ")
    .replace(/\bx\s*\d+\b|\b\d+\s*x\b|\bx\b/g, " ")
    .replace(
      /\b(?:single|individual|each|flavour|flavor|bars?|bottles?|packs?|sachets?|pieces?|pcs|cans?|tubs?|jars?|pouch(?:es)?|units?|cookies?|wraps?|boxes|box)\b/g,
      " "
    )
    .replace(/\b\d+\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Weight of one unit in the pack (net weight divided by the unit count), or null when the weight is unknown. */
function unitWeight(v: PackVariant, count = packCount(v.variant_name)): number | null {
  return v.net_weight_g && v.net_weight_g > 0 ? v.net_weight_g / count : null;
}

/** Units within 15% of each other count as the same item (label weights are often rounded). */
function sameUnit(a: number | null, b: number | null): boolean {
  if (a === null || b === null) return true;
  return Math.abs(a - b) <= 0.15 * Math.max(a, b);
}

/** Short chip text: "Single" or "Pack of 8". */
export function packLabel(count: number): string {
  return count <= 1 ? "Single" : `Pack of ${count}`;
}

/**
 * The bundle options for the variant a card is showing, smallest pack first.
 * Returns an empty list when there is nothing to choose (fewer than two options, or no multi-unit pack).
 */
export function packOptionsFor<T extends PackVariant>(
  variants: T[] | null | undefined,
  current: T | null | undefined
): PackOption<T>[] {
  if (!variants || variants.length < 2 || !current) return [];
  const key = flavourKey(current.variant_name);
  const currentUnit = unitWeight(current);
  const options = variants
    .filter((v) => flavourKey(v.variant_name) === key)
    .map((v) => ({ variant: v, count: packCount(v.variant_name) }))
    // Every option must hold the same item: its weight per unit has to match the card's item, so a
    // "Pack of 5" of sachets is never offered as a bundle of a 2 lb tub.
    .filter((o) => sameUnit(currentUnit, unitWeight(o.variant, o.count)))
    .sort((a, b) => a.count - b.count || (a.variant.net_weight_g ?? 0) - (b.variant.net_weight_g ?? 0));

  if (options.length < 2 || !options.some((o) => o.count > 1)) return [];

  // Two variants with the same count (e.g. two tub sizes of a single item) would give two identical chips.
  const seen = new Set<number>();
  const unique = options.filter((o) => (seen.has(o.count) ? false : (seen.add(o.count), true)));
  if (unique.length < 2) return [];

  return unique.map((o) => ({ ...o, label: packLabel(o.count) }));
}
