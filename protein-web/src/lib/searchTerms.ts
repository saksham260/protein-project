import type { ProductVariant, ProductWithVariants } from "@/types/product";
import { passesAllergenExclusions } from "@/lib/allergens";
import { hasExactLabelValue, type LabelNutrient } from "@/lib/labelValues";
import { effectiveCostPerGram, headlineNutrition, proteinPer100Calories } from "@/lib/metrics";
import { isLiquid } from "@/lib/utils";

// What the search bar understands beyond the plain words on a product. Edit the lists here; lib/search.ts
// does the matching. Phrases are written the normal way: plurals and spellings are evened out when they load.

/** Different words for the same thing. The left side is read as the right side, in queries and in product names. */
export const SYNONYMS: Record<string, string> = {
  soya: "soy",
  soyabean: "soy",
  yoghurt: "yogurt",
  dahi: "curd",
  doi: "curd",
  chaas: "buttermilk",
  chaach: "buttermilk",
  choco: "chocolate",
  biscuit: "cookie",
  laddu: "laddoo",
  ladoo: "laddoo",
  foxnut: "makhana",
  roti: "chapati",
  savoury: "savory",
  fiber: "fibre",
  cacao: "chocolate",
  health: "healthy",
  healthier: "healthy",
  cal: "calorie",
  kcal: "calorie",
  womens: "women",
  mens: "men",
};

/** Short names people type for a brand, read as the brand's name. */
export const BRAND_ALIASES: Record<string, string> = {
  mb: "muscleblaze",
  coke: "coca cola",
  ritebite: "max protein",
  asitis: "as it is",
};

/** Words that say nothing about the product, so they never decide whether it matches. */
export const FILLER_WORDS =
  "a an the of in for with to my me i some any is are that which have has want need show buy online india " +
  "best top good tasty yummy delicious evening product item food option";

/** "Diet snacks" and "light snacks" mean low calorie, but the "Diet" in Diet Coke is part of its name. */
export const DIET_WORD = /\b(?:diet|light|lite)\s+(?=(?:snack|food|drink|chip|bar|biscuit|cookie|namkeen|breakfast)s?\b)/gi;

interface TypeRule {
  /** Category slugs the product must be in. */
  in: string[];
  /** When given, the product's name or brand (or a powder's main protein) must contain one of these. */
  named?: string[];
  /** Never products whose name contains one of these. */
  except?: string[];
}

export interface ProductType {
  words: string[];
  rules: TypeRule[];
  /** Also shown, after the rest, when the search describes what the person is after ("healthy snacks"). */
  widerRules?: TypeRule[];
}

const POWDERS = ["protein-powders"];
const DRINKS = ["rtd-drinks", "dairy"];

/** Kinds of product. The kind decides what a result is, so "chips" never brings up choco-chip cookies. */
export const PRODUCT_TYPES: ProductType[] = [
  { words: ["powder", "protein powder"], rules: [{ in: POWDERS }] },
  { words: ["whey", "whey protein", "whey powder"], rules: [{ in: POWDERS, named: ["whey"] }] },
  { words: ["isolate"], rules: [{ in: POWDERS, named: ["isolate"] }] },
  { words: ["concentrate"], rules: [{ in: POWDERS, named: ["concentrate"] }] },
  {
    words: ["plant protein", "plant protein powder"],
    rules: [{ in: POWDERS, named: ["plant", "pea", "soy", "brown rice", "peanut protein", "vegan"] }],
  },
  {
    words: ["bar", "protein bar", "snack bar", "energy bar"],
    rules: [{ in: ["protein-bars"] }, { in: ["cookies-baked"], named: ["bar"] }],
  },
  {
    words: ["snack", "savory snack", "namkeen", "munchies"],
    rules: [{ in: ["savory-snacks"] }],
    widerRules: [{ in: ["protein-bars", "cookies-baked"] }],
  },
  { words: ["chips", "crisps", "nachos"], rules: [{ in: ["savory-snacks"], named: ["chips"], except: ["cookie"] }] },
  { words: ["cookie"], rules: [{ in: ["cookies-baked", "savory-snacks"], named: ["cookie"] }] },
  { words: ["brownie"], rules: [{ in: ["cookies-baked"], named: ["brownie"] }] },
  { words: ["drink", "beverage"], rules: [{ in: ["rtd-drinks"] }] },
  {
    words: ["soda", "soft drink", "cold drink"],
    rules: [{ in: ["rtd-drinks"], named: ["coca cola", "sprite", "sparkling"] }],
  },
  { words: ["milk"], rules: [{ in: DRINKS, named: ["milk"] }] },
  // Labels can't call these milk, so the products are named "beverage".
  { words: ["almond milk"], rules: [{ in: DRINKS, named: ["almond beverage", "almond unsweetened beverage"] }] },
  { words: ["soy milk"], rules: [{ in: DRINKS, named: ["soy beverage"] }] },
  { words: ["oat milk"], rules: [{ in: DRINKS, named: ["oat beverage"] }] },
  { words: ["plant milk", "plant based milk", "vegan milk"], rules: [{ in: DRINKS, named: ["beverage"] }] },
  { words: ["milkshake", "shake", "protein shake"], rules: [{ in: DRINKS, named: ["milkshake", "shake"] }] },
  { words: ["coffee", "cold coffee"], rules: [{ in: ["rtd-drinks"], named: ["coffee"] }] },
  { words: ["electrolyte"], rules: [{ in: ["rtd-drinks"], named: ["hydration", "sports drink"] }] },
  { words: ["dairy"], rules: [{ in: ["dairy"] }] },
  { words: ["yogurt"], rules: [{ in: DRINKS, named: ["yogurt"] }] },
  { words: ["curd"], rules: [{ in: ["dairy"], named: ["curd"] }] },
  { words: ["cheese"], rules: [{ in: ["dairy"], named: ["cheese"] }] },
  { words: ["spread", "nut butter"], rules: [{ in: ["protein-spreads"] }] },
  { words: ["butter"], rules: [{ in: ["protein-spreads"], named: ["butter"] }] },
  { words: ["peanut butter"], rules: [{ in: ["protein-spreads"], named: ["peanut butter"] }] },
  { words: ["breakfast", "cereal", "breakfast cereal"], rules: [{ in: ["breakfast-cereals"] }] },
  { words: ["oats", "oatmeal"], rules: [{ in: ["breakfast-cereals"], named: ["oats"] }] },
  {
    words: ["gainer", "mass gainer", "weight gainer", "weight gain", "mass gain", "bulking", "high calorie"],
    rules: [{ in: ["mass-gainers"] }],
  },
  { words: ["adult nutrition", "medical nutrition"], rules: [{ in: ["adult-nutrition"] }] },
  { words: ["staple"], rules: [{ in: ["staples"] }] },
  { words: ["atta"], rules: [{ in: ["staples"], named: ["atta", "wheat flour", "high protein flour"] }] },
];

export interface Trait {
  phrases: string[];
  test: (v: ProductVariant, p: ProductWithVariants) => boolean;
  /** Set when words such as "Low Carb" in the product's own name are enough. */
  nameCounts?: boolean;
  /** Allergen groups the label must not list, whatever the name or tags say. */
  freeFrom?: string[];
  /**
   * For traits that are a matter of degree: lower is closer. When nothing of the asked kind passes the
   * test, the closest products are shown ("low calorie chips"). Never set it on a yes-or-no trait.
   */
  distance?: (v: ProductVariant) => number | null;
}

/** A nutrient per 100 g or ml, or null when the label doesn't give an exact amount to go by. */
function per100(v: ProductVariant, key: LabelNutrient): number | null {
  if (v.serving_size_g <= 0 || v[key] == null || !hasExactLabelValue(v, key)) return null;
  return (v[key] / v.serving_size_g) * 100;
}

function atMost(v: ProductVariant, key: LabelNutrient, solid: number, liquid: number): boolean {
  const value = per100(v, key);
  return value !== null && value <= (isLiquid(v) ? liquid : solid);
}

const hasTag = (v: ProductVariant, ...tags: string[]) => tags.some((tag) => v.dietary_tags.includes(tag));

/** Calories in the serving the card shows, counting servings under 20 g as 20 g so a tiny one can't flatter a snack. */
export function servingCalories(v: ProductVariant, p: ProductWithVariants): number | null {
  const density = per100(v, "calories_kcal");
  const shown = headlineNutrition(v, p.category?.slug).caloriesKcal;
  if (density === null || shown === null) return null;
  return Math.max(shown, density * 0.2);
}

/** 100 kcal or less a serving, and not a very calorie-dense food sold in small servings. */
function isLowCalorie(v: ProductVariant, p: ProductWithVariants): boolean {
  const calories = servingCalories(v, p);
  return calories !== null && calories <= 100 && atMost(v, "calories_kcal", 450, 450);
}

/** Filling for its calories: at least 10 g of protein per 100 kcal, in a serving of up to 200 kcal. */
function isLean(v: ProductVariant, p: ProductWithVariants): boolean {
  const calories = servingCalories(v, p);
  return calories !== null && calories <= 200 && (proteinPer100Calories(v) ?? 0) >= 10;
}

/** At least 20% of the calories from protein (the EU rule for the claim) and at least 10 g a serving. */
function isHighProtein(v: ProductVariant, p: ProductWithVariants): boolean {
  return (proteinPer100Calories(v) ?? 0) >= 5 && headlineNutrition(v, p.category?.slug).proteinG >= 10;
}

const NOT_EVERYDAY_FOOD = ["mass-gainers", "adult-nutrition"];

/**
 * There is no official test for "healthy", so this only uses the label: an ingredient list with no red flags,
 * little sugar, and no more than a fifth of a day's limit of saturated fat (4 g) or sodium (400 mg) a serving.
 * Drinks with no nutrition at all (diet sodas) and special-purpose nutrition are left out.
 */
function isHealthy(v: ProductVariant, p: ProductWithVariants): boolean {
  if (NOT_EVERYDAY_FOOD.includes(p.category?.slug)) return false;
  if (v.ingredient_list.length === 0 || (v.red_flags ?? []).length > 0) return false;
  if (!hasExactLabelValue(v, "saturated_fat_g") || !hasExactLabelValue(v, "sodium_mg")) return false;
  const shown = headlineNutrition(v, p.category?.slug).caloriesKcal;
  const servings = shown && v.calories_kcal > 0 ? shown / v.calories_kcal : 1;
  return (
    (per100(v, "calories_kcal") ?? 0) >= 5 &&
    atMost(v, "total_sugars_g", 10, 5.5) &&
    v.added_sugars_g * servings <= 2.5 &&
    v.saturated_fat_g * servings <= 4 &&
    v.sodium_mg * servings <= 400
  );
}

/** Descriptions of what the person is after. The sugar, fat and fibre limits are India's (FSSAI) for each claim. */
export const TRAITS: Trait[] = [
  {
    phrases: ["healthy", "nutritious", "wholesome", "guilt free", "junk free", "clean eating", "better for you"],
    test: isHealthy,
  },
  {
    phrases: [
      "low calorie", "lower calorie", "low in calorie", "less calorie", "fewer calorie",
    ],
    test: isLowCalorie,
    distance: (v) => per100(v, "calories_kcal"),
  },
  {
    phrases: ["zero calorie", "no calorie", "0 calorie", "calorie free"],
    test: (v) => atMost(v, "calories_kcal", 4, 4),
  },
  {
    phrases: ["weight loss", "lose weight", "fat loss", "weight management", "weight control", "slimming", "cutting"],
    test: (v, p) => !NOT_EVERYDAY_FOOD.includes(p.category?.slug) && (isLowCalorie(v, p) || isLean(v, p)),
    distance: (v) => per100(v, "calories_kcal"),
  },
  {
    phrases: [
      "high protein", "protein rich", "rich in protein", "high in protein", "more protein", "muscle gain",
      "muscle building", "build muscle", "post workout", "after workout", "gym",
    ],
    test: isHighProtein,
    nameCounts: true,
    distance: (v) => -(proteinPer100Calories(v) ?? 0),
  },
  {
    phrases: ["low sugar", "less sugar", "low in sugar", "reduced sugar"],
    test: (v) => atMost(v, "total_sugars_g", 5, 2.5),
    nameCounts: true,
    distance: (v) => per100(v, "total_sugars_g"),
  },
  {
    phrases: ["sugar free", "zero sugar", "sugarless"],
    test: (v) => atMost(v, "total_sugars_g", 0.5, 0.5) && hasTag(v, "no-added-sugar"),
    nameCounts: true,
  },
  {
    phrases: ["no added sugar", "zero added sugar", "without added sugar", "no sugar", "without sugar", "unsweetened"],
    test: (v) => hasTag(v, "no-added-sugar"),
    nameCounts: true,
  },
  {
    phrases: ["low fat", "less fat", "low in fat"],
    test: (v) => atMost(v, "total_fat_g", 3, 1.5),
    nameCounts: true,
    distance: (v) => per100(v, "total_fat_g"),
  },
  {
    phrases: ["fat free", "zero fat", "no fat"],
    test: (v) => atMost(v, "total_fat_g", 0.5, 0.5),
    nameCounts: true,
  },
  {
    phrases: ["low carb", "low carbs", "low in carbs", "less carb"],
    test: (v) => hasTag(v, "low-carb", "keto-friendly") || (v.true_net_carbs_g !== null && v.true_net_carbs_g <= 5),
    nameCounts: true,
    distance: (v) => v.true_net_carbs_g,
  },
  {
    phrases: ["high fibre", "fibre rich", "rich in fibre", "high in fibre"],
    test: (v) => hasTag(v, "high-fibre") || (per100(v, "dietary_fiber_g") ?? 0) >= 6,
    nameCounts: true,
  },
  { phrases: ["keto", "keto friendly"], test: (v) => hasTag(v, "keto-friendly"), nameCounts: true },
  {
    phrases: ["diabetic", "diabetic friendly", "diabetes", "sugar patient", "low gi"],
    test: (v) => hasTag(v, "diabetic-friendly", "low-gi"),
    nameCounts: true,
  },
  {
    phrases: ["vegan", "plant based"],
    test: (v, p) => Boolean(p.is_vegan) || hasTag(v, "vegan"),
    nameCounts: true,
    freeFrom: ["milk", "eggs"],
  },
  { phrases: ["vegetarian", "pure veg", "veg"], test: (v) => hasTag(v, "vegetarian", "vegan") },
  { phrases: ["jain"], test: (v) => hasTag(v, "jain"), nameCounts: true },
  { phrases: ["gluten free"], test: (v) => hasTag(v, "gluten-free"), nameCounts: true, freeFrom: ["gluten"] },
  { phrases: ["lactose free"], test: (v) => hasTag(v, "lactose-free", "dairy-free"), nameCounts: true },
  { phrases: ["dairy free", "milk free", "non dairy"], test: () => true, freeFrom: ["milk"] },
  { phrases: ["nut free"], test: () => true, freeFrom: ["tree_nuts", "peanuts"] },
  { phrases: ["peanut free"], test: () => true, freeFrom: ["peanuts"] },
  { phrases: ["soy free", "no soy"], test: () => true, freeFrom: ["soy"] },
  { phrases: ["eggless", "egg free"], test: () => true, freeFrom: ["eggs"] },
  { phrases: ["no palm oil", "palm oil free", "without palm oil"], test: (v) => hasTag(v, "no-palm-oil") },
  {
    phrases: ["no maltitol", "without maltitol", "maltitol free"],
    test: (v) => v.ingredient_list.length > 0 && !/maltitol|ins 965/i.test(v.ingredient_list.join(" ")),
  },
];

/** Words that ask for the lowest cost per gram of protein first, rather than for a kind of product. */
export const CHEAP_WORDS = ["cheap", "cheapest", "budget", "affordable", "low price", "lowest price", "value for money"];
export const cheapOrder = (v: ProductVariant): number => effectiveCostPerGram(v) ?? 999;

export function isFreeFrom(trait: Trait, v: ProductVariant): boolean {
  return passesAllergenExclusions(v, trait.freeFrom);
}
