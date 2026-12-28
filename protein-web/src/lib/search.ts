import type { ProductVariant, ProductWithVariants } from "@/types/product";
import { headlineNutrition, sellingPrice } from "@/lib/metrics";
import {
  BRAND_ALIASES,
  CHEAP_WORDS,
  DIET_WORD,
  FILLER_WORDS,
  PRODUCT_TYPES,
  SYNONYMS,
  TRAITS,
  cheapOrder,
  isFreeFrom,
  type ProductType,
  type Trait,
} from "@/lib/searchTerms";

// How a search is read:
//   "amul low calorie milk under 100"  ->  brand Amul, trait low calorie, type milk, price up to 100
// Each part narrows the results. Words that are none of these must be in the product's own name, brand,
// flavour or main protein. Ingredients are only looked at when that finds nothing, so "paneer" never brings
// up yogurts that happen to list milk solids. The vocabulary lives in lib/searchTerms.ts.

export interface SearchHit {
  /** Higher comes first; products are sorted the usual way within a rank. */
  rank: number;
  /** The variants the search is about, so a card can show the right flavour or pack. */
  variants: Set<ProductVariant>;
  /** Replaces the default "featured" order when the search asks for its own ("cheap", closest matches). */
  order?: number;
}

export type SearchHits = Map<ProductWithVariants, SearchHit>;

/** How many products to show when none passes and the closest are listed instead. */
const CLOSEST_SHOWN = 12;

/* ---------- Words ---------- */

/** Evens out plurals, applied to queries and names alike: "cookies" and "cookie" both become "cooky". */
function singular(word: string): string {
  let w = word;
  if (w.length > 3 && w.endsWith("s") && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
  return w.length > 3 && w.endsWith("ie") ? `${w.slice(0, -2)}y` : w;
}

const synonyms = new Map(Object.entries(SYNONYMS).map(([from, to]) => [singular(from), singular(to)]));

function toWords(text: string | null | undefined): string[] {
  return (text ?? "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/(\d)\s+(kg|g|gm|ml|l|lb|lbs)\b/g, "$1$2")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w) => w && w !== "and")
    .map((w) => synonyms.get(singular(w)) ?? singular(w));
}

/** Where `phrase` starts in `words`, or -1. */
function phraseIndex(words: string[], phrase: string[]): number {
  for (let i = 0; phrase.length > 0 && i + phrase.length <= words.length; i++) {
    if (phrase.every((word, j) => words[i + j] === word)) return i;
  }
  return -1;
}

const hasPhrase = (words: string[], phrase: string[]) => phraseIndex(words, phrase) >= 0;

/** Edit distance where swapping two neighbouring letters counts as one slip ("protien" vs "protein"). */
export function editDistance(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array<number>(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
      }
    }
  }
  return rows[a.length][b.length];
}

/* ---------- Vocabulary, prepared once ---------- */

interface CompiledRule {
  in: string[];
  named?: string[][];
  except?: string[][];
}

interface CompiledType {
  rules: CompiledRule[];
  widerRules: CompiledRule[];
}

const compileRules = (rules: ProductType["rules"]): CompiledRule[] =>
  rules.map((rule) => ({ in: rule.in, named: rule.named?.map(toWords), except: rule.except?.map(toWords) }));

/** Longest phrases first, so "peanut butter" is read before "butter". */
function byLength<T>(entries: { phrase: string[]; value: T }[]) {
  return entries.sort((a, b) => b.phrase.length - a.phrase.length);
}

const typePhrases = byLength(
  PRODUCT_TYPES.flatMap((type) => {
    const value: CompiledType = {
      rules: compileRules(type.rules),
      widerRules: compileRules(type.widerRules ?? []),
    };
    return type.words.map((words) => ({ phrase: toWords(words), value }));
  })
);
const traitPhrases = byLength(
  TRAITS.flatMap((trait) => trait.phrases.map((phrase) => ({ phrase: toWords(phrase), value: trait })))
);
const namesTrait = (words: string[]) => traitPhrases.some((trait) => hasPhrase(words, trait.phrase));
const cheapPhrases = byLength(CHEAP_WORDS.map((words) => ({ phrase: toWords(words), value: true })));
const fillers = new Set(toWords(FILLER_WORDS));
const brandAliases = new Map(Object.entries(BRAND_ALIASES).map(([from, to]) => [singular(from), toWords(to)]));

const conceptWords = new Set([
  ...[...typePhrases, ...traitPhrases, ...cheapPhrases].flatMap((entry) => entry.phrase),
  ...synonyms.values(),
  ...brandAliases.keys(),
]);

/* ---------- The catalog, prepared once per download ---------- */

interface VariantIndex {
  variant: ProductVariant;
  /** The main protein, for powders only: elsewhere it reads "Whole Dairy (Milk / Paneer / Cheese / Curd)". */
  protein: string[];
  /** Flavour, pack and main protein. */
  words: Set<string>;
  ingredients: string[];
}

interface ProductIndex {
  product: ProductWithVariants;
  name: string[];
  brand: string;
  brandWords: string[];
  /** Name, brand and category. */
  words: Set<string>;
  variants: VariantIndex[];
}

interface CatalogIndex {
  products: ProductIndex[];
  brands: { phrase: string[]; value: string }[];
  categories: { phrase: string[]; value: string }[];
  /** Every word used in a name, brand, category or flavour. */
  known: Set<string>;
}

/** Endings that people leave off a brand: "Origin" for Origin Nutrition, "Whole Truth" for The Whole Truth. */
const BRAND_EXTRAS = new Set(toWords("the nutrition foods flours farms india company sports"));

function indexProduct(p: ProductWithVariants): ProductIndex {
  const name = toWords(p.name);
  const brandWords = toWords(p.brand?.name);
  return {
    product: p,
    name,
    brand: p.brand?.name ?? "",
    brandWords,
    words: new Set([...name, ...brandWords, ...toWords(p.category?.name)]),
    variants: p.variants.map((variant) => {
      const protein = p.category?.slug === "protein-powders" ? toWords(variant.primary_protein_source) : [];
      return {
        variant,
        protein,
        words: new Set([...toWords(variant.variant_name), ...protein]),
        ingredients: [...new Set(toWords((variant.ingredient_list ?? []).join(" ")))],
      };
    }),
  };
}

function indexCatalog(products: ProductWithVariants[]): CatalogIndex {
  const brands = new Map<string, { phrase: string[]; value: string }>();
  const categories = new Map<string, { phrase: string[]; value: string }>();
  const known = new Set(conceptWords);
  const indexed = products.map(indexProduct);
  for (const p of indexed) {
    const full = p.brandWords;
    const short = full.filter((word) => !BRAND_EXTRAS.has(word));
    for (const phrase of [full, short]) {
      // "Lo! Foods" is only a brand when written in full; "lo" alone could be anything.
      if (phrase.join("").length >= 3) brands.set(`${phrase.join(" ")}|${p.brand}`, { phrase, value: p.brand });
    }
    const { category } = p.product;
    if (category) categories.set(category.slug, { phrase: toWords(category.name), value: category.slug });
    for (const word of p.words) known.add(word);
    for (const v of p.variants) for (const word of v.words) known.add(word);
  }
  return { products: indexed, brands: byLength([...brands.values()]), categories: [...categories.values()], known };
}

const catalogIndexes = new WeakMap<ProductWithVariants[], CatalogIndex>();

function getIndex(products: ProductWithVariants[]): CatalogIndex {
  let index = catalogIndexes.get(products);
  if (!index) catalogIndexes.set(products, (index = indexCatalog(products)));
  return index;
}

/* ---------- Reading the query ---------- */

interface Limits {
  maxPrice?: number;
  maxCalories?: number;
}

const LIMIT =
  /\b(?:under|below|less than|within|up ?to)\s*(?:rs\.?|inr|₹)?\s*(\d[\d,]*)\s*(rupees|rs|inr|k?cals?|calories|calorie)?(?![\w.])/i;

/** Takes "under 500" or "under 100 calories" out of the query. */
function readLimits(query: string): { text: string; limits: Limits } {
  const found = query.match(LIMIT);
  if (!found) return { text: query, limits: {} };
  const amount = Number(found[1].replace(/,/g, ""));
  const isCalories = /cal/i.test(found[2] ?? "");
  return {
    text: query.replace(found[0], " "),
    limits: isCalories ? { maxCalories: amount } : { maxPrice: amount },
  };
}

/** Joins and splits words the way the catalog writes them: "muscle blaze" and "yogabar" both work. */
function fitToCatalog(words: string[], known: Set<string>): string[] {
  const joined: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const pair = i + 1 < words.length ? words[i] + words[i + 1] : "";
    if (pair.length >= 6 && known.has(pair)) {
      joined.push(pair);
      i++;
    } else {
      joined.push(words[i]);
    }
  }
  return joined.flatMap((word) => {
    if (known.has(word) || word.length < 6) return [word];
    for (let cut = word.length - 2; cut >= 2; cut--) {
      const [head, tail] = [word.slice(0, cut), word.slice(cut)];
      if (known.has(head) && known.has(tail)) return [head, tail];
    }
    return [word];
  });
}

/** Finishes or fixes words the catalog doesn't know: "calo" -> "calorie", "protien" -> "protein". */
function correctSpelling(words: string[], known: Set<string>): string[] {
  return words.map((word) => {
    if (word.length < 3 || known.has(word) || /\d/.test(word)) return word;
    const finished = [...conceptWords].filter((w) => w.startsWith(word)).sort((a, b) => a.length - b.length)[0];
    if (finished) return finished;
    if (word.length < 4) return word;

    let best = word;
    let bestDistance = word.length >= 8 ? 2.5 : 1.5;
    for (const candidate of known) {
      // Four letters leave little to go on ("meat" is not a typo of "meal"), so those only fix to search terms.
      if (candidate[0] !== word[0] || candidate.length < 4) continue;
      if (word.length === 4 && !conceptWords.has(candidate)) continue;
      if (Math.abs(candidate.length - word.length) > 2) continue;
      const distance = editDistance(word, candidate) - (conceptWords.has(candidate) ? 0.5 : 0);
      if (distance < bestDistance) [best, bestDistance] = [candidate, distance];
    }
    return best;
  });
}

interface Reading {
  brands: string[];
  category?: string;
  traits: { trait: Trait; phrase: string[] }[];
  type?: CompiledType;
  /** Everything else; each must be on the product. */
  words: string[];
  /** The query without its brand, before traits and types were taken out. */
  plainWords: string[];
  isCheap: boolean;
}

function cut<T>(words: string[], entry: { phrase: string[]; value: T }): string[] {
  const at = phraseIndex(words, entry.phrase);
  return [...words.slice(0, at), ...words.slice(at + entry.phrase.length)];
}

function readQuery(query: string[], index: CatalogIndex): Reading {
  let words = query;
  const reading: Reading = { brands: [], traits: [], words: [], plainWords: [], isCheap: false };

  // A category typed in full, unless it is also a kind of product ("protein bars" are not all filed there).
  const spelled = words.filter((word) => !fillers.has(word)).join(" ");
  const category = index.categories.find((c) => c.phrase.join(" ") === spelled);
  if (category && !typePhrases.some((t) => t.phrase.join(" ") === spelled)) {
    return { ...reading, category: category.value };
  }

  const brand = index.brands.find((b) => hasPhrase(words, b.phrase));
  if (brand) {
    const spelling = brand.phrase.join(" ");
    reading.brands = index.brands.filter((b) => b.phrase.join(" ") === spelling).map((b) => b.value);
    words = cut(words, brand);
  }
  reading.plainWords = words.filter((word) => !fillers.has(word));
  for (const entry of cheapPhrases) {
    if (!hasPhrase(words, entry.phrase)) continue;
    reading.isCheap = true;
    words = cut(words, entry);
  }
  // Types whose words contain a trait ("vegan milk") are read first.
  let type = typePhrases.find((t) => namesTrait(t.phrase) && hasPhrase(words, t.phrase));
  if (type) words = cut(words, type);
  for (const entry of traitPhrases) {
    if (!hasPhrase(words, entry.phrase)) continue;
    reading.traits.push({ trait: entry.value, phrase: entry.phrase });
    words = cut(words, entry);
  }
  words = words.filter((word) => !fillers.has(word));
  if (!type) {
    // The last kind named is what the product is; the words before it describe it ("peanut butter cookies").
    let end = 0;
    for (const entry of typePhrases) {
      const at = phraseIndex(words, entry.phrase);
      if (at >= 0 && at + entry.phrase.length > end) [type, end] = [entry, at + entry.phrase.length];
    }
    if (type) words = cut(words, type);
  }
  reading.type = type?.value;
  reading.words = words;
  return reading;
}

/* ---------- Matching ---------- */

function fitsRules(p: ProductIndex, rules: CompiledRule[]): boolean {
  return rules.some(
    (rule) =>
      rule.in.includes(p.product.category?.slug) &&
      !rule.except?.some((phrase) => hasPhrase(p.name, phrase)) &&
      (!rule.named ||
        rule.named.some(
          (phrase) =>
            hasPhrase(p.name, phrase) ||
            hasPhrase(p.brandWords, phrase) ||
            p.variants.some((v) => hasPhrase(v.protein, phrase))
        ))
  );
}

interface MatchOptions {
  known: Set<string>;
  limits: Limits;
  /** Only the name and flavour count, not the brand or category. */
  nameOnly?: boolean;
  /** Also accept words found only in the ingredients. */
  inIngredients?: boolean;
  /** Skip the tests of traits that are a matter of degree, and order by how close products come. */
  closest?: boolean;
}

function matchCatalog(index: CatalogIndex, reading: Reading, options: MatchOptions): SearchHits {
  const { known, limits, nameOnly, inIngredients, closest } = options;
  const hits: SearchHits = new Map();

  /** A word the catalog uses must match exactly; anything else may be a word still being typed. */
  const has = (words: Iterable<string>, word: string) => {
    for (const candidate of words) {
      if (candidate === word) return true;
      if (known.has(word)) continue;
      if (word.length >= 2 && candidate.startsWith(word)) return true;
      if (word.length >= 4 && candidate.includes(word)) return true;
    }
    return false;
  };

  for (const p of index.products) {
    if (reading.brands.length > 0 && !reading.brands.includes(p.brand)) continue;
    if (reading.category && p.product.category?.slug !== reading.category) continue;

    let isWider = false;
    if (reading.type && !fitsRules(p, reading.type.rules)) {
      if (reading.traits.length === 0 || !fitsRules(p, reading.type.widerRules)) continue;
      isWider = true;
    }

    const variants = new Set<ProductVariant>();
    let isNamed = true;
    let usedIngredients = false;
    let order: number | undefined;

    for (const v of p.variants) {
      const { variant } = v;
      if (limits.maxPrice !== undefined && !(sellingPrice(variant) <= limits.maxPrice)) continue;
      if (limits.maxCalories !== undefined) {
        const calories = headlineNutrition(variant, p.product.category?.slug).caloriesKcal;
        if (calories === null || calories > limits.maxCalories) continue;
      }

      let variantIsNamed = true;
      let variantUsedIngredients = false;
      const hasWords = reading.words.every((word) => {
        if (has(nameOnly ? p.name : p.words, word)) return true;
        variantIsNamed = false;
        if (has(v.words, word)) return true;
        variantUsedIngredients = true;
        return Boolean(inIngredients) && has(v.ingredients, word);
      });
      if (!hasWords) continue;

      let distance: number | undefined;
      const hasTraits = reading.traits.every(({ trait, phrase }) => {
        if (!isFreeFrom(trait, variant)) return false;
        const isInName = hasPhrase(p.name, phrase);
        if (!isInName) variantIsNamed = false;
        if (trait.nameCounts && isInName) return true;
        if (closest && trait.distance) {
          const value = trait.distance(variant);
          if (value === null) return false;
          distance ??= value;
          return true;
        }
        return trait.test(variant, p.product);
      });
      if (!hasTraits) continue;

      const variantOrder = closest ? distance ?? 0 : reading.isCheap ? cheapOrder(variant) : undefined;
      if (variants.size === 0) {
        isNamed = variantIsNamed;
        usedIngredients = variantUsedIngredients;
        order = variantOrder;
      }
      variants.add(variant);
    }

    if (variants.size > 0) {
      const rank = closest ? 2 : isWider || usedIngredients ? 1 : isNamed ? 3 : 2;
      hits.set(p.product, { rank, variants, order });
    }
  }

  if (!closest) return hits;
  const nearest = [...hits].sort(([, a], [, b]) => (a.order ?? 0) - (b.order ?? 0));
  return new Map(nearest.slice(0, CLOSEST_SHOWN));
}

/**
 * Products whose full name was typed, with or without the brand and flavour. Short names ("Oats") need the
 * brand too, or they would jump the queue in a search for that kind of product.
 */
function findByFullName(words: string[], index: CatalogIndex): SearchHits {
  const typed = new Set(words);
  const hits: SearchHits = new Map();
  for (const p of index.products) {
    if (!p.name.every((word) => typed.has(word))) continue;
    if (p.name.length < 3 && !p.brandWords.every((word) => typed.has(word))) continue;
    const isOnProduct = (word: string) => p.name.includes(word) || p.brandWords.includes(word);
    const variants = p.variants.filter((v) => words.every((word) => isOnProduct(word) || v.words.has(word)));
    if (variants.length > 0) hits.set(p.product, { rank: 4, variants: new Set(variants.map((v) => v.variant)) });
  }
  return hits;
}

/** Tries the likeliest reading first and stops at the first that finds something. */
function findWith(words: string[], index: CatalogIndex, limits: Limits): SearchHits {
  const reading = readQuery(words, index);
  const options = { known: index.known, limits };
  const named = (brands: string[], plainWords: string[]): Reading => ({
    brands,
    traits: [],
    words: plainWords,
    plainWords,
    isCheap: false,
  });
  const allWords = words.filter((word) => !fillers.has(word));

  const attempts: (() => SearchHits)[] = [
    () => matchCatalog(index, reading, options),
    // "butter popcorn", "cookies and cream": the words simply are the product's name.
    () => matchCatalog(index, named(reading.brands, reading.plainWords), { ...options, nameOnly: true }),
    () => matchCatalog(index, named([], allWords), { ...options, nameOnly: true }),
    () => matchCatalog(index, reading, { ...options, inIngredients: true }),
  ];
  const canRankByDegree = reading.traits.some(({ trait }) => trait.distance);
  if (canRankByDegree && (reading.type || reading.brands.length > 0 || reading.words.length > 0)) {
    attempts.push(() => matchCatalog(index, reading, { ...options, closest: true }));
  }

  for (const attempt of attempts) {
    const hits = attempt();
    if (hits.size > 0) return hits;
  }
  return new Map();
}

/** The products a search is about. Every product when the query says nothing in particular. */
export function searchCatalog(products: ProductWithVariants[], query: string): SearchHits {
  const index = getIndex(products);
  const { text, limits } = readLimits(query.replace(DIET_WORD, "low calorie "));

  const typed = toWords(text);
  const byFullName = limits.maxPrice || limits.maxCalories ? new Map() : findByFullName(typed, index);

  let words = typed.flatMap((word) => brandAliases.get(word) ?? [word]);
  // "ON whey" means Optimum Nutrition, but "on the go" doesn't.
  if (words[0] === "on" && words[1] !== "the") words = ["optimum", "nutrition", ...words.slice(1)];
  words = fitToCatalog(words, index.known);

  const hits = findWith(words, index, limits);
  if (hits.size > 0 || byFullName.size > 0) return new Map([...hits, ...byFullName]);
  const corrected = fitToCatalog(correctSpelling(words, index.known), index.known);
  return corrected.join(" ") === words.join(" ") ? hits : findWith(corrected, index, limits);
}
