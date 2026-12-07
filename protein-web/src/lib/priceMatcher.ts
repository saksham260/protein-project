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

function extractPackCount(text: string): number | null {
  const s = (text || "").toLowerCase();
  const m =
    s.match(/\b(?:pack|box|set|combo)\s+of\s+(\d+)\b/) ||
    s.match(/\b(\d+)\s*[x×]\s*\d+/) ||
    s.match(/\b(\d+)\s*(?:bars|sachets|bottles|packs|cookies|pieces|pcs|units|jars|tubs)\b/);
  return m ? parseInt(m[1], 10) : null;
}

/** Detects multi-product combo titles such as "1250g + 1250g", "1250g & 510g", or "1 Combo". */
function isLikelyMultiProductBundle(text: string): boolean {
  const s = (text || "").toLowerCase();
  if (/\b\d*\s*combos?\b/.test(s) || /\bfree\s+shaker\b/.test(s) === false && /\bwith\s+free\b/.test(s)) {
    if (/\bcombos?\b/.test(s)) return true;
  }
  if (/\b\d+(?:\.\d+)?\s*(?:kg|g|gm|ml)\b[^|]{0,45}[+&][^|]{0,45}\b\d+(?:\.\d+)?\s*(?:kg|g|gm|ml)\b/i.test(s)) {
    return true;
  }
  return false;
}

const UNFLAVOURED_GROUP_INDEX = 0;

const FLAVOUR_GROUPS: string[][] = [
  ["unflavoured", "unflavored", "raw"],
  ["chocolate", "choco", "cocoa"],
  ["vanilla"],
  ["mango"],
  ["coffee", "mocha", "espresso", "cafe", "cappuccino"],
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

function brandMatches(targetBrand: string, candidateBrand: string, candidateTitle: string): boolean {
  const brandTokens = normalizeWords(targetBrand).filter(
    (t) => !["nutrition", "foods", "india", "the", "co", "labs", "wellness", "health"].includes(t)
  );
  if (brandTokens.length === 0) return true;
  const hayWords = normalizeWords(`${candidateBrand} ${candidateTitle}`);
  const hay = ` ${hayWords.join(" ")} `;
  const compactHay = hayWords.join("");
  return brandTokens.every((t) => hay.includes(` ${t} `) || (t.length >= 5 && compactHay.includes(t)));
}

function isPricePlausibleForVariant(price: number, targetMrp: number): boolean {
  if (price <= 0) return false;
  if (!targetMrp || targetMrp <= 0) return true;
  return price >= targetMrp * 0.3 && price <= targetMrp * 1.35;
}

export function scoreCandidate(
  target: VariantMatchTarget,
  candidate: {
    title: string;
    brand: string;
    packSizeText: string;
    price: number | null;
    inStock: boolean | null;
    isDirectUrlFetch: boolean;
  }
): number {
  const fullCandidateText = `${candidate.title} ${candidate.packSizeText}`.trim();

  if (!candidate.isDirectUrlFetch) {
    if (!brandMatches(target.brandName, candidate.brand, candidate.title)) {
      return -1;
    }
  }

  // Reject multi-product combo bundles (e.g. "1250g + 1250g", "1250g & 510g", "1 Combo") for single variants
  if (!target.isCombo && isLikelyMultiProductBundle(fullCandidateText)) {
    return -1;
  }

  if (target.netWeightG > 0) {
    const titleWeights = extractWeightsInGrams(candidate.title);
    const packWeights = extractWeightsInGrams(candidate.packSizeText);
    const candidateWeights = [...titleWeights, ...packWeights];

    // If title itself lists two different weights (e.g. "1250g & 510g"), reject for non-combo variants
    if (!target.isCombo && titleWeights.length >= 2) {
      const distinctSizes = new Set(titleWeights.map((w) => Math.round(w / 25) * 25));
      if (distinctSizes.size >= 2) return -1;
    }

    if (candidateWeights.length > 0) {
      const matchesWeight = candidateWeights.some(
        (w) => Math.abs(w - target.netWeightG) / target.netWeightG <= 0.08
      );
      if (!matchesWeight) return -1;
    } else if (!candidate.isDirectUrlFetch && target.netWeightG >= 100) {
      return -1;
    }
  }

  const targetPackCount = extractPackCount(`${target.productName} ${target.variantName}`);
  const candPackCount = extractPackCount(fullCandidateText);
  if (targetPackCount !== null && candPackCount !== null && targetPackCount !== candPackCount) {
    return -1;
  }
  if (targetPackCount === null && !target.isCombo && candPackCount !== null && candPackCount > 1) {
    const candidateWeights = extractWeightsInGrams(fullCandidateText);
    const totalMatched =
      target.netWeightG > 0 &&
      candidateWeights.some((w) => Math.abs(w - target.netWeightG) / target.netWeightG <= 0.08);
    if (!totalMatched) return -1;
  }

  // Exact flavour & texture verification (Rule #11)
  if (!candidate.isDirectUrlFetch) {
    const targetText = `${target.variantName} ${target.productName}`;
    const targetFlavours = detectGroupIndexes(targetText, FLAVOUR_GROUPS);
    const candFlavours = detectGroupIndexes(fullCandidateText, FLAVOUR_GROUPS);

    if (targetFlavours.size > 0) {
      for (const fIdx of targetFlavours) {
        if (!candFlavours.has(fIdx)) return -1;
      }
      for (const cIdx of candFlavours) {
        if (!targetFlavours.has(cIdx)) return -1;
      }
    } else {
      // Target has no added flavour (e.g. Original / Classic / Natural / Plain):
      // reject flavoured store listings such as Chocolate, Mango, Coffee, etc.
      for (const cIdx of candFlavours) {
        if (cIdx !== UNFLAVOURED_GROUP_INDEX) return -1;
      }
    }

    // Texture guard (Smooth/Creamy vs Crunchy/Crispy)
    const targetTextures = detectGroupIndexes(targetText, TEXTURE_GROUPS);
    const candTextures = detectGroupIndexes(fullCandidateText, TEXTURE_GROUPS);
    if (targetTextures.size > 0) {
      for (const tIdx of targetTextures) {
        if (!candTextures.has(tIdx)) return -1;
      }
      for (const cIdx of candTextures) {
        if (!targetTextures.has(cIdx)) return -1;
      }
    }
  }

  if (candidate.price !== null && !isPricePlausibleForVariant(candidate.price, target.mrpInr)) {
    return -1;
  }

  const targetTokens = new Set(
    normalizeWords(`${target.brandName} ${target.productName} ${target.variantName}`)
  );
  const candTokens = normalizeWords(fullCandidateText);
  let overlap = 0;
  for (const t of candTokens) {
    if (targetTokens.has(t)) overlap += 1;
  }

  const stockBonus = candidate.inStock === false ? 0 : 2;
  return overlap * 10 + stockBonus;
}

const CONTAINER_NOISE_WORDS = new Set(["jar", "tub", "pouch", "container", "tin", "bottle", "pack"]);

/**
 * Builds a clean, single-weight search string without duplicate weight tokens or packaging noise.
 * Example: ("MyFitness", "Original Peanut Butter Smooth", "1.25kg jar", 1250)
 *       -> "MyFitness Original Peanut Butter Smooth 1250g"
 */
export function buildSearchQuery(target: VariantMatchTarget): string {
  const strippedVariant = (target.variantName || "")
    .replace(MULTI_SIZE_RE, " ")
    .replace(SINGLE_SIZE_RE, " ");
  const strippedProduct = (target.productName || "")
    .replace(MULTI_SIZE_RE, " ")
    .replace(SINGLE_SIZE_RE, " ");

  const weightLabel =
    target.netWeightG >= 1000 && target.netWeightG % 1000 === 0
      ? `${target.netWeightG / 1000}kg`
      : target.netWeightG > 0
      ? `${target.netWeightG}g`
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
