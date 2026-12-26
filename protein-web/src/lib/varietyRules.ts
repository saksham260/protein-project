/**
 * Decides from the words alone whether a store listing is our product or a lookalike from the same
 * brand in the same size ("High Protein Oat Beverage" against "Unsweetened Oat Beverage").
 * Pure and safe in the browser: the live lookup uses it on store results, and the site uses it on
 * prices saved before it existed. When the words leave a doubt, the answer is "not the same product".
 */

export const UNFLAVOURED_GROUP_INDEX = 0;

export const FLAVOUR_GROUPS: string[][] = [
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

export const TEXTURE_GROUPS: string[][] = [
  ["smooth", "creamy"],
  ["crunchy", "crispy", "chunky"],
];

export function detectGroupIndexes(text: string, groups: string[][]): Set<number> {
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

/** Which of flavour or texture disagrees between our product and a listing, or null when both agree. */
export function flavourOrTextureConflict(targetText: string, listingText: string): "flavour" | "texture" | null {
  const targetFlavours = detectGroupIndexes(targetText, FLAVOUR_GROUPS);
  const listedFlavours = detectGroupIndexes(listingText, FLAVOUR_GROUPS);
  if (targetFlavours.size > 0) {
    for (const idx of targetFlavours) if (!listedFlavours.has(idx)) return "flavour";
    for (const idx of listedFlavours) if (!targetFlavours.has(idx)) return "flavour";
  } else {
    // No flavour in our name (Original / Classic / Natural / Plain): a flavoured listing is another product.
    for (const idx of listedFlavours) if (idx !== UNFLAVOURED_GROUP_INDEX) return "flavour";
  }

  const targetTextures = detectGroupIndexes(targetText, TEXTURE_GROUPS);
  const listedTextures = detectGroupIndexes(listingText, TEXTURE_GROUPS);
  if (targetTextures.size > 0) {
    for (const idx of targetTextures) if (!listedTextures.has(idx)) return "texture";
    for (const idx of listedTextures) if (!targetTextures.has(idx)) return "texture";
  }
  return null;
}

// "Zero trans fat, no palm oil" says nothing about which variety this is.
const NOISE_DENIALS =
  /\b(?:no|zero|0\s*%?|without)\s+(?:trans\s*fats?|cholest\w*|maida|palm\s+oil|oil\s+separation|preservatives?|artificial\s+\w+)\b|\bprimary\s+source\s+(?:whey\s+)?(?:protein\s+)?isolate\b/g;

/** Claims stores word differently, each folded into one marker so "Unsweetened" equals "0% Added Sugar". */
const CLAIM_MARKERS: Array<[RegExp, string]> = [
  [/\b(?:no|zero|0\s*%?|without)\s+(?:added\s+)?sugars?(?:\s+added)?\b|\bsugar\s*free\b|\bunsweetened\b/g, " nosugar "],
  [/\b(?:no|zero|0\s*%?|without)\s+caffeine\b|\bcaffeine\s*free\b|\bdecaf\w*\b/g, " nocaffeine "],
  [/\blow\s*fat\b|\breduced\s+fat\b/g, " lowfat "],
  [/\b(?:no|zero|0\s*%?|non)\s*fat\b|\bfat\s*free\b/g, " nofat "],
  [/\blactose\s*free\b|\b(?:no|zero)\s+lactose\b/g, " nolactose "],
  [/\bgluten\s*free\b|\b(?:no|zero)\s+gluten\b/g, " noglutenclaim "],
  [/\bplant\s*based\b|\bvegan\b/g, " plant "],
  [/\bzero\b/g, " nosugar "],
];

/** One spelling per word, so "Yoghurt" and "Yogurt" or "Soya" and "Soy" count as the same word. */
const SPELLINGS: Record<string, string> = {
  yoghurt: "yogurt",
  dahi: "curd",
  soya: "soy",
  soyabean: "soy",
  soybean: "soy",
  hydrolyzed: "hydrolysed",
  hydrolysate: "hydrolysed",
  fiber: "fibre",
  flavored: "flavoured",
  iced: "ice",
  women: "woman",
  men: "man",
  diabetic: "diabetes",
};

/** Words that never tell two products apart: packaging, units and filler. */
const NEUTRAL_WORDS = new Set(
  (
    "the and with of for in by from to your each per or n a an g gm gms gram kg kgs ml l ltr litre liter lb lbs mg x " +
    "pack packet box jar tub tin bottle can carton cup pouch bag sachet stick single serving scoop glass block piece pc pcs unit " +
    "powder supplement nutrition nutritional drink beverage food snack health healthy tasty spread bar flavour flavoured " +
    "noglutenclaim plain protein shaker free travel combo multipack"
  ).split(" ")
);

/**
 * Words brands and stores add or drop freely ("Classic", "Extra", "High"). One missing from a listing
 * is a doubt, not a difference: it needs other evidence that this is our product.
 */
const SOFT_WORDS = new Set(
  (
    "high classic original natural extra artisanal ultimate daily active premium probiotic icelandic turbo rich pure rolled " +
    "advanced new super balanced delicious authentic real"
  ).split(" ")
);

/** Names of a product line. Sharing one ties a listing to our line even when it adds a claim. */
const LINE_WORDS = new Set("original classic turbo ultimate daily active skyr icelandic".split(" "));

/** A listing that names one of these when our product does not is a different product. */
const VARIETY_WORDS = new Set(
  (
    "nosugar nocaffeine lowfat nofat nolactose skyr greek diet millet quinoa isolate hydrolysed casein soy pea plant yeast " +
    "gainer mass kid junior woman diabetes buffalo a2 cube granule lassi buttermilk mini xl ultimate daily active " +
    "kimchi garlic cranberry lime lemon honey tiramisu fudge brownie truffle gelato cheesecake jalapeno schezwan ube " +
    "biscoff cinnamon dark white peanut crispy beginner pro gold platinum"
  ).split(" ")
);
const PLANT_FOODS = ["soy", "almond", "oat", "pea", "peanut", "coconut", "quinoa", "badam"];
const PROTEIN_LINES = ["whey", "casein", "isolate", "gainer", "mass", "protein"];

/** Single-word flavours and textures: flavourOrTextureConflict() already compares these with their synonyms. */
const FLAVOUR_WORDS = new Set(
  [...FLAVOUR_GROUPS, ...TEXTURE_GROUPS].flat().filter((s) => /^[a-z]+$/.test(s)).map(stem)
);

function stem(word: string): string {
  const singular = word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word;
  return SPELLINGS[word] ?? SPELLINGS[singular] ?? singular;
}

/** Lower-case text with the brand's own words taken out ("Max Protein" must not count as "protein"). */
function withoutBrand(text: string, brandName: string): string {
  const plain = (s: string) =>
    s.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9%.]+/g, " ").replace(/\.(?!\d)/g, " ").replace(/\s+/g, " ").trim();
  const brand = plain(brandName);
  const lower = ` ${plain(text)} `;
  if (!brand) return lower;
  const pattern = brand.split(" ").map((w) => w.replace(/[.%]/g, "\\$&")).join("\\s*");
  return lower.replace(new RegExp(` ${pattern}(?= )`, "g"), " ");
}

function wordsOf(text: string): Set<string> {
  let folded = text.replace(NOISE_DENIALS, " ");
  for (const [pattern, marker] of CLAIM_MARKERS) folded = folded.replace(pattern, marker);
  return new Set(
    folded
      .replace(/[^a-z0-9]+/g, " ")
      .split(" ")
      .filter((w) => /[a-z]/.test(w) && !/^\d+(?:\.\d+)?[a-z]+$/.test(w))
      .map(stem)
  );
}

interface NumberClaim {
  value: number;
  unit: "%" | "g";
}

/** The protein figure in a product name: "26%" in "26% High Protein Oats", "30g" in "Turbo 30g Protein". */
function nameClaims(text: string, netWeightG: number): NumberClaim[] {
  const claims: NumberClaim[] = [];
  for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s*(%|gm?\b)/g)) {
    const value = Number(m[1]);
    const unit = m[2] === "%" ? "%" : "g";
    if (value <= 0 || (unit === "%" && value >= 100) || (unit === "g" && (value > 60 || value === netWeightG))) continue;
    claims.push({ value, unit });
  }
  return claims;
}

/** Protein figures a listing states. A bare number ("26 high protein" in a link) has no unit. */
function listedProteinClaims(text: string): Array<{ value: number; unit: "%" | "g" | null }> {
  const found: Array<{ value: number; unit: "%" | "g" | null }> = [];
  for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s*(%|g|gms?|grams?)?\s+(?:of\s+)?(?:high\s+)?protein\b/g)) {
    found.push({ value: Number(m[1]), unit: m[2] === "%" ? "%" : m[2] ? "g" : null });
  }
  return found;
}

export interface VarietyTarget {
  brandName: string;
  productName: string;
  variantName: string;
  mrpInr: number;
  netWeightG?: number;
  /** Protein per serving on our label: a listing stating the same figure is good evidence. */
  proteinG?: number;
}

export interface VarietyListing {
  title: string;
  mrpInr?: number | null;
}

const MRP_TOLERANCE = 0.015;

export function sameMrp(ours: number, theirs: number | null | undefined): boolean {
  return ours > 0 && theirs != null && theirs > 0 && Math.abs(theirs - ours) / ours <= MRP_TOLERANCE;
}

/**
 * Why a listing is a different variety from our product, as a short note for logs and tests, or null
 * when nothing sets them apart. Brand, size, pack count and flavour are checked elsewhere.
 */
export function varietyConflict(target: VarietyTarget, listing: VarietyListing): string | null {
  const name = withoutBrand(target.productName, target.brandName);
  const title = withoutBrand(listing.title, target.brandName);
  const ourName = wordsOf(name);
  const ourPack = wordsOf(withoutBrand(target.variantName, target.brandName));
  const ours = new Set([...ourName, ...ourPack]);
  const listed = wordsOf(title);
  // "Premium blend with whey isolate": what follows "with" describes the product, it doesn't name it.
  const listedName = wordsOf(title.split(" with ")[0]);
  if (listed.size === 0) return "no name to check";

  // 1. Protein figures in the name ("Turbo 30g" against "Turbo 25g").
  const ourClaims = nameClaims(name, target.netWeightG ?? 0);
  const theirClaims = listedProteinClaims(title);
  const listsOurFigure = (c: NumberClaim) =>
    theirClaims.some((t) => t.value === c.value && (t.unit === null || t.unit === c.unit)) ||
    new RegExp(` ${String(c.value).replace(".", "\\.")}\\s*${c.unit === "%" ? "%" : "gm?s?"}(?= )`).test(title);
  const sharesFigure = ourClaims.some(listsOurFigure);
  const missingFigures = ourClaims.filter((c) => !listsOurFigure(c));
  for (const claim of missingFigures) {
    if (theirClaims.some((t) => t.unit === claim.unit && t.value !== claim.value)) {
      return `states another protein figure than ${claim.value}${claim.unit}`;
    }
  }

  const statesOurProtein =
    target.proteinG != null && theirClaims.some((t) => t.unit !== "%" && t.value === target.proteinG);
  const hasEvidence = sharesFigure || statesOurProtein || sameMrp(target.mrpInr, listing.mrpInr);
  if (missingFigures.length > 0 && !hasEvidence) return `does not show ${missingFigures[0].value}${missingFigures[0].unit}`;

  // 2. Words of ours the listing leaves out.
  let hasDoubt = false;
  for (const word of ours) {
    if (listed.has(word) || (FLAVOUR_WORDS.has(word) && !VARIETY_WORDS.has(word))) continue;
    if (word === "protein") {
      if (!sharesFigure && theirClaims.length === 0 && ourName.has(word)) return "does not say protein";
      continue;
    }
    if (NEUTRAL_WORDS.has(word)) continue;
    // Pack names carry shop wording ("Belgian", "Rich"), so an unmatched one is a doubt unless it names a variety.
    if (SOFT_WORDS.has(word) || (!ourName.has(word) && !VARIETY_WORDS.has(word))) hasDoubt = true;
    else return `does not say ${word}`;
  }
  if (hasDoubt && !hasEvidence) return "leaves out part of our name";

  // 3. Words that name another variety.
  const sharesLine = [...LINE_WORDS].some((w) => ours.has(w) && listed.has(w));
  for (const word of listed) {
    if (!VARIETY_WORDS.has(word) || ours.has(word)) continue;
    if (word === "nosugar") {
      // "No added sugar" on the very line our name identifies by its protein figure is only a claim.
      if (sharesFigure && !/\bunsweetened\b/.test(title)) continue;
    } else if (!listedName.has(word)) {
      continue;
    } else if (word === "plant" && PLANT_FOODS.some((f) => ours.has(f))) {
      continue;
    }
    return `says ${word}`;
  }

  // 4. "High Protein Paneer" is not the plain "Paneer", unless other evidence says it is the same pack.
  const isProteinLine = PROTEIN_LINES.some((w) => ours.has(w));
  const nameWithoutFigures = title.replace(/\d+(?:\.\d+)?\s*(?:%|g|gms?|grams?)\s+(?:of\s+)?protein\b/g, " ");
  if (!isProteinLine && !sharesLine && !hasEvidence && /\bprotein\b/.test(nameWithoutFigures)) return "says protein";

  return null;
}

const NAME_IN_LINK = [
  /zepto(?:now)?\.com\/pn\/([^/?#]+)\//i,
  /flipkart\.com\/([^/?#]+)\/p\/itm/i,
  /blinkit\.com\/prn\/([^/?#]+)\/prid\//i,
];

/** The product name inside a store link ("nutrela-soya-chunks"), or null when the link has none. */
export function nameFromStoreLink(url: string | null | undefined): string | null {
  for (const pattern of NAME_IN_LINK) {
    const slug = url?.match(pattern)?.[1];
    if (slug && slug.length > 2) return slug.replace(/-+/g, " ").trim() || null;
  }
  return null;
}
