import "server-only";
import { QuickCommercePlatform } from "@/types/product";

export interface VariantMatchTarget {
  variantId: string;
  brandName: string;
  productName: string;
  variantName: string;
  netWeightG: number;
  servingsPerPack: number;
  mrpInr: number;
  isCombo?: boolean;
}

export interface MatchedStorePrice {
  matched: boolean;
  priceInr: number | null;
  mrpInr: number | null;
  inStock: boolean | null;
  deliveryEta: string | null;
  productUrl: string | null;
  externalId: string | null;
}

const ASIN_URL_RE = /\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:[/?#]|$)/i;

export function extractAsinFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (/^[A-Z0-9]{10}$/i.test(trimmed)) return trimmed.toUpperCase();
  const m = trimmed.match(ASIN_URL_RE);
  return m ? m[1].toUpperCase() : null;
}

export function isDirectQuickCommerceUrl(
  platform: QuickCommercePlatform,
  url: string | null | undefined
): boolean {
  if (!url || !url.startsWith("http")) return false;
  if (/\/s\?k=|\/s\/\?q=|\/search\?|[?&]q=|\/search\//i.test(url)) return false;
  if (platform === "blinkit") return /blinkit\.com\/prn\//i.test(url);
  if (platform === "zepto") return /zeptonow\.com\/pn\//i.test(url) || /zepto\.com\/pn\//i.test(url);
  if (platform === "instamart") return /swiggy\.com\/instamart\/item\//i.test(url);
  if (platform === "flipkart_minutes") return /flipkart\.com\/.+\/p\/itm/i.test(url);
  return false;
}

export function parseCurrencyNumber(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) && raw > 0 ? raw : null;
  if (typeof raw === "string") {
    const cleaned = raw.replace(/[^0-9.]/g, "");
    const num = Number(cleaned);
    return Number.isFinite(num) && num > 0 ? num : null;
  }
  return null;
}

const MULTI_SIZE_RE =
  /(\d+)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*(kgs?|kilograms?|grams?|gms?|gm|g|ml|ltrs?|litres?|liters?|l|lbs?)\b/gi;
const SINGLE_SIZE_RE =
  /(\d+(?:\.\d+)?)\s*(kgs?|kilograms?|grams?|gms?|gm|g|ml|ltrs?|litres?|liters?|l|lbs?)\b/gi;

const UNIT_TO_G: Record<string, number> = {
  kg: 1000,
  kgs: 1000,
  kilogram: 1000,
  kilograms: 1000,
  g: 1,
  gm: 1,
  gms: 1,
  gram: 1,
  grams: 1,
  ml: 1,
  l: 1000,
  ltr: 1000,
  ltrs: 1000,
  litre: 1000,
  litres: 1000,
  liter: 1000,
  liters: 1000,
  lb: 453.6,
  lbs: 453.6,
};

export function extractWeightsInGrams(text: string): number[] {
  const weights: number[] = [];
  let remainder = text || "";

  remainder = remainder.replace(MULTI_SIZE_RE, (_full, countStr, qtyStr, unitStr) => {
    const count = Number(countStr);
    const qty = Number(qtyStr);
    const factor = UNIT_TO_G[String(unitStr).toLowerCase()] ?? 1;
    if (count > 0 && qty > 0) weights.push(Math.round(count * qty * factor));
    return " ";
  });

  let m: RegExpExecArray | null;
  SINGLE_SIZE_RE.lastIndex = 0;
  while ((m = SINGLE_SIZE_RE.exec(remainder)) !== null) {
    const qty = Number(m[1]);
    const factor = UNIT_TO_G[m[2].toLowerCase()] ?? 1;
    if (qty > 0) weights.push(Math.round(qty * factor));
  }

  return weights;
}

// Nutrition claims such as "30 g Protein", "8.8g Fiber" or "High Protein 26g" are not pack sizes.
// Only amounts up to MAX_CLAIM_G are treated as claims, so "Max Protein 100g" or "510g High Protein"
// keep their real pack weight.
const MAX_CLAIM_G = 60;
const CLAIM_NUTRIENTS =
  "proteins?|fib(?:re|er)s?|dietary\\s+fib(?:re|er)|bcaas?|eaas?|carbs?|carbohydrates?|sugars?|fats?|creatine|glutamine|caffeine|leucine";
const CLAIM_BEFORE_RE = new RegExp(
  `(\\d+(?:\\.\\d+)?)\\s*(g|gm|gms|grams?|mg)\\s*(?:of\\s+)?(?:high\\s+)?(?:${CLAIM_NUTRIENTS})\\b`,
  "gi"
);
const CLAIM_AFTER_RE = new RegExp(
  `\\b(?:${CLAIM_NUTRIENTS})\\s*[:\\-]?\\s*(\\d+(?:\\.\\d+)?)\\s*(g|gm|gms|grams?|mg)\\b`,
  "gi"
);
const PER_AMOUNT_RE = /\bper\s+(?:\d+(?:\.\d+)?\s*(?:g|gm|gms|grams?|ml)\b|serving|scoop|bar)/gi;
const LB_CONVERSION_RE = /\(\s*\d+(?:\.\d+)?\s*lbs?\s*\)/gi;

function isClaimAmount(qtyStr: string, unitStr: string): boolean {
  if (/^mg$/i.test(unitStr)) return true;
  const qty = Number(qtyStr);
  return Number.isFinite(qty) && qty > 0 && qty <= MAX_CLAIM_G;
}

/** Removes nutrition-claim amounts ("30 g Protein", "8.8g Fiber", "per 100g") so they are not read as pack sizes. */
export function stripNutritionClaims(text: string): string {
  return (text || "")
    .replace(CLAIM_BEFORE_RE, (full, qty: string, unit: string) => (isClaimAmount(qty, unit) ? " " : full))
    .replace(CLAIM_AFTER_RE, (full, qty: string, unit: string) => (isClaimAmount(qty, unit) ? " " : full))
    .replace(PER_AMOUNT_RE, " ")
    .replace(LB_CONVERSION_RE, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isNearWeight(a: number, b: number, tolerance = 0.08): boolean {
  return b > 0 && Math.abs(a - b) / b <= tolerance;
}

/** Number of different pack sizes in a list, treating sizes within 8% (e.g. 1kg and 2.2 lbs) as one. */
function countDistinctSizes(weights: number[]): number {
  const clusters: number[] = [];
  for (const w of weights) {
    if (!clusters.some((c) => isNearWeight(w, c))) clusters.push(w);
  }
  return clusters.length;
}

function extractPackCount(text: string): number | null {
  const s = (text || "").toLowerCase();
  const m =
    s.match(/\b(?:pack|box|set|combo)\s+of\s+(\d+)\b/) ||
    s.match(/\b(\d+)\s*[x×]\s*\d+/) ||
    s.match(/\b(\d+)\s*(?:bars|sachets|bottles|packs|cookies|pieces|pcs|units|jars|tubs)\b/);
  return m ? parseInt(m[1], 10) : null;
}

/**
 * Detects multi-product combo titles such as "1250g + 1250g", "1250g & 510g", or "1 Combo".
 * Expects text that already went through stripNutritionClaims, so "29g Protein & 8.8g Fiber"
 * is no longer read as two packs.
 */
function isLikelyMultiProductBundle(text: string): boolean {
  const s = (text || "").toLowerCase();
  if (/\bcombos?\b/.test(s)) return true;
  return /\b\d+(?:\.\d+)?\s*(?:kgs?|g|gm|gms|grams?|ml|l|ltrs?)\b[^|]{0,45}[+&][^|]{0,45}\b\d+(?:\.\d+)?\s*(?:kgs?|g|gm|gms|grams?|ml|l|ltrs?)\b/i.test(
    s
  );
}

const UNFLAVOURED_GROUP_INDEX = 0;

const FLAVOUR_GROUPS: string[][] = [
  ["unflavoured", "unflavored", "raw"],
  ["chocolate", "choco", "cocoa"],
  ["vanilla"],
  ["mango"],
  ["coffee", "mocha", "espresso", "cafe", "cappuccino", "kappi"],
  ["strawberry"],
  ["banana"],
  ["blueberry", "berry", "mixed berry"],
  ["cookies", "cookies & cream", "cookie"],
  ["kesar", "saffron"],
  ["badam", "almond"],
  ["pista", "pistachio"],
  ["kulfi"],
  ["malai"],
  ["elaichi", "cardamom"],
  ["hazelnut"],
  ["caramel", "salted caramel", "butterscotch"],
  ["coconut"],
  ["orange"],
  ["pineapple"],
  ["rose"],
  ["thandai"],
  ["matcha", "green tea"],
  ["masala", "chatpata", "achari", "pudina", "mint"],
  ["peri peri", "peri-peri"],
  ["cheese"],
  ["cream & onion", "sour cream"],
  ["tomato", "tangy"],
  ["fruit", "fruits"],
  ["gochujang"],
  ["chilli", "chili"],
  ["barbeque", "barbecue", "bbq"],
  ["manchurian"],
];

const TEXTURE_GROUPS: string[][] = [
  ["smooth", "creamy"],
  ["crunchy", "crispy", "chunky"],
];

function detectGroupIndexes(text: string, groups: string[][]): Set<number> {
  const lower = ` ${(text || "").toLowerCase().replace(/[^a-z0-9&]+/g, " ")} `;
  const matched = new Set<number>();
  groups.forEach((synonyms, idx) => {
    for (const syn of synonyms) {
      const normalizedSyn = syn.replace(/[^a-z0-9&]+/g, " ").trim();
      if (lower.includes(` ${normalizedSyn} `)) {
        matched.add(idx);
        break;
      }
    }
  });
  return matched;
}

function normalizeWords(text: string): string[] {
  return (text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

const MIN_COMPACT_BRAND_LENGTH = 4;

function brandMatches(targetBrand: string, candidateBrand: string, candidateTitle: string): boolean {
  const brandTokens = normalizeWords(targetBrand).filter(
    (t) => !["nutrition", "foods", "india", "the", "co", "labs", "wellness", "health"].includes(t)
  );
  if (brandTokens.length === 0) return true;
  const hayWords = normalizeWords(`${candidateBrand} ${candidateTitle}`);
  const hay = ` ${hayWords.join(" ")} `;
  const compactHay = hayWords.join("");
  if (brandTokens.every((t) => hay.includes(` ${t} `) || (t.length >= 5 && compactHay.includes(t)))) {
    return true;
  }
  // Joined-up spellings: "Yogabar" for "Yoga Bar", "MaxProtein" for "Max Protein".
  const compactBrand = brandTokens.join("");
  return compactBrand.length >= MIN_COMPACT_BRAND_LENGTH && compactHay.includes(compactBrand);
}

function isPricePlausibleForVariant(price: number, targetMrp: number): boolean {
  if (price <= 0) return false;
  if (!targetMrp || targetMrp <= 0) return true;
  return price >= targetMrp * 0.3 && price <= targetMrp * 1.35;
}

export interface MatchCandidate {
  title: string;
  brand: string;
  packSizeText: string;
  price: number | null;
  inStock: boolean | null;
  isDirectUrlFetch: boolean;
}

export type MatchRejectReason =
  | "brand"
  | "combo"
  | "multiple_sizes"
  | "weight"
  | "no_weight"
  | "pack_count"
  | "multipack"
  | "flavour"
  | "texture"
  | "price";

export interface MatchExplanation {
  /** -1 when rejected, otherwise a relevance score (higher is better). */
  score: number;
  /** Why the row was rejected, or null when it was accepted. */
  reason: MatchRejectReason | null;
}

function reject(reason: MatchRejectReason): MatchExplanation {
  return { score: -1, reason };
}

/** Singular form for word overlap, so "Fruits, Nuts" scores against "Fruit & Nut". */
function stemWord(word: string): string {
  return word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word;
}

/**
 * Scores one store listing against a catalogue variant and says which rule rejected it.
 * Rules, in order: brand, combo, pack size, pack count, flavour/texture, price vs MRP.
 */
export function explainCandidate(target: VariantMatchTarget, candidate: MatchCandidate): MatchExplanation {
  const cleanTitle = stripNutritionClaims(candidate.title);
  const cleanPack = stripNutritionClaims(candidate.packSizeText);
  const fullCandidateText = `${cleanTitle} ${cleanPack}`.trim();

  if (!candidate.isDirectUrlFetch) {
    if (!brandMatches(target.brandName, candidate.brand, candidate.title)) {
      return reject("brand");
    }
  }

  // Reject multi-product combo bundles (e.g. "1250g + 1250g", "1250g & 510g", "1 Combo") for single variants
  if (!target.isCombo && isLikelyMultiProductBundle(fullCandidateText)) {
    return reject("combo");
  }

  // Weights named in the catalogue product name that are not the pack size (e.g. the "30g" in
  // "Turbo 30g Protein Milkshake") are claims; ignore the same numbers in store titles.
  const targetClaimWeights =
    target.netWeightG > 0
      ? extractWeightsInGrams(`${target.productName}`).filter((w) => !isNearWeight(w, target.netWeightG))
      : [];
  const dropClaimWeights = (weights: number[]) =>
    weights.filter((w) => !targetClaimWeights.some((c) => isNearWeight(w, c, 0.02)));

  const titleWeights = dropClaimWeights(extractWeightsInGrams(cleanTitle));
  const packWeights = dropClaimWeights(extractWeightsInGrams(cleanPack));
  // A weight in the title wins; the store's quantity field is only used when the title has none
  // (Amazon sometimes copies the protein claim into `quantity`).
  const candidateWeights = titleWeights.length > 0 ? titleWeights : packWeights;

  if (target.netWeightG > 0) {
    // If the title itself lists two different pack sizes (e.g. "1250g & 510g"), reject for non-combo variants
    if (!target.isCombo && countDistinctSizes(titleWeights) >= 2) {
      return reject("multiple_sizes");
    }

    if (candidateWeights.length > 0) {
      if (!candidateWeights.some((w) => isNearWeight(w, target.netWeightG))) return reject("weight");
    } else if (!candidate.isDirectUrlFetch && target.netWeightG >= 100) {
      return reject("no_weight");
    }
  }

  const targetPackCount = extractPackCount(`${target.productName} ${target.variantName}`);
  const candPackCount = extractPackCount(fullCandidateText);
  if (targetPackCount !== null && candPackCount !== null && targetPackCount !== candPackCount) {
    return reject("pack_count");
  }
  if (targetPackCount === null && !target.isCombo && candPackCount !== null && candPackCount > 1) {
    const totalMatched =
      target.netWeightG > 0 && candidateWeights.some((w) => isNearWeight(w, target.netWeightG));
    if (!totalMatched) return reject("multipack");
  }

  // Exact flavour & texture verification (Rule #11)
  if (!candidate.isDirectUrlFetch) {
    const targetText = `${target.variantName} ${target.productName}`;
    const targetFlavours = detectGroupIndexes(targetText, FLAVOUR_GROUPS);
    const candFlavours = detectGroupIndexes(fullCandidateText, FLAVOUR_GROUPS);

    if (targetFlavours.size > 0) {
      for (const fIdx of targetFlavours) {
        if (!candFlavours.has(fIdx)) return reject("flavour");
      }
      for (const cIdx of candFlavours) {
        if (!targetFlavours.has(cIdx)) return reject("flavour");
      }
    } else {
      // Target has no added flavour (e.g. Original / Classic / Natural / Plain):
      // reject flavoured store listings such as Chocolate, Mango, Coffee, etc.
      for (const cIdx of candFlavours) {
        if (cIdx !== UNFLAVOURED_GROUP_INDEX) return reject("flavour");
      }
    }

    // Texture guard (Smooth/Creamy vs Crunchy/Crispy)
    const targetTextures = detectGroupIndexes(targetText, TEXTURE_GROUPS);
    const candTextures = detectGroupIndexes(fullCandidateText, TEXTURE_GROUPS);
    if (targetTextures.size > 0) {
      for (const tIdx of targetTextures) {
        if (!candTextures.has(tIdx)) return reject("texture");
      }
      for (const cIdx of candTextures) {
        if (!targetTextures.has(cIdx)) return reject("texture");
      }
    }
  }

  if (candidate.price !== null && !isPricePlausibleForVariant(candidate.price, target.mrpInr)) {
    return reject("price");
  }

  const targetTokens = new Set(
    normalizeWords(`${target.brandName} ${target.productName} ${target.variantName}`).map(stemWord)
  );
  const candTokens = new Set(normalizeWords(fullCandidateText).map(stemWord));
  let overlap = 0;
  for (const t of candTokens) {
    if (targetTokens.has(t)) overlap += 1;
  }

  const stockBonus = candidate.inStock === false ? 0 : 2;
  return { score: overlap * 10 + stockBonus, reason: null };
}

/** Relevance score of one store listing for a variant; -1 means "not this product". */
export function scoreCandidate(target: VariantMatchTarget, candidate: MatchCandidate): number {
  return explainCandidate(target, candidate).score;
}

const CONTAINER_NOISE_WORDS = new Set(["jar", "tub", "pouch", "container", "tin", "bottle", "pack"]);

/**
 * Builds a clean, single-weight search string without duplicate weight tokens or packaging noise.
 * Example: ("MyFitness", "Original Peanut Butter Smooth", "1.25kg jar", 1250)
 *       -> "MyFitness Original Peanut Butter Smooth 1250g"
 */
// "1 bar", "2 pack", "1 pc" in a variant name: the count adds nothing to a store search.
const SINGLE_UNIT_COUNT_RE = /\b1\s*(?:bars?|packs?|pcs?|pieces?|jars?|bottles?|cans?|tubs?|pouch(?:es)?|sachets?)\b/gi;

export function buildSearchQuery(target: VariantMatchTarget): string {
  const isLiquid = /\d\s*(?:ml|ltrs?|litres?|liters?|l)\b/i.test(`${target.productName} ${target.variantName}`);
  const strippedVariant = (target.variantName || "")
    .replace(MULTI_SIZE_RE, " ")
    .replace(SINGLE_SIZE_RE, " ")
    .replace(SINGLE_UNIT_COUNT_RE, " ");
  const strippedProduct = (target.productName || "")
    .replace(MULTI_SIZE_RE, " ")
    .replace(SINGLE_SIZE_RE, " ");

  const unitSmall = isLiquid ? "ml" : "g";
  const unitLarge = isLiquid ? "l" : "kg";
  const weightLabel =
    target.netWeightG >= 1000 && target.netWeightG % 1000 === 0
      ? `${target.netWeightG / 1000}${unitLarge}`
      : target.netWeightG > 0
      ? `${target.netWeightG}${unitSmall}`
      : "";

  const preservePackPhrase = /\b(?:pack|box)\s+of\s+\d+\b/i.test(
    `${target.productName} ${target.variantName}`
  );

  const base = `${target.brandName} ${strippedProduct} ${strippedVariant} ${weightLabel}`;
  const seen = new Set<string>();
  const deduped: string[] = [];
  for (const word of base.split(/\s+/)) {
    const clean = word.replace(/[(),]/g, "").trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!preservePackPhrase && CONTAINER_NOISE_WORDS.has(key)) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(clean);
  }
  return deduped.join(" ").slice(0, 110);
}
