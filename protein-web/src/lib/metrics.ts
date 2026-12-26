import { ProductVariant } from "@/types/product";
import { formatAmount, isLiquid } from "@/lib/utils";

// Derived protein metrics. Formulas are documented in documentation/phase3-pricing-metrics-location-plan.md.

/** ₹ per gram of protein at the best known price, falling back to MRP. Lower is better. */
export function effectiveCostPerGram(v: ProductVariant): number | null {
  // A multi-serve pack with no serving size has no trustworthy ₹/g: older stored values divided the pack
  // price by one serving's protein. Leave it out of ranking rather than show a huge, wrong figure.
  if (v.serving_size_g <= 0 && v.servings_per_pack !== 1) return null;
  return v.best_cost_per_g_protein ?? v.cost_per_g_protein ?? null;
}

/** What the shopper is likely to pay: the lowest known store price, or MRP when none is known. */
export function sellingPrice(v: ProductVariant): number {
  return v.best_price_inr ?? v.mrp_inr;
}

/** Label for sellingPrice(): a store price that isn't below MRP mustn't be presented as the MRP. */
export function priceLabel(v: ProductVariant): "From" | "Price" | "MRP" {
  if (v.best_price_inr == null) return "MRP";
  return v.best_price_inr < v.mrp_inr ? "From" : "Price";
}

/**
 * Total protein in the pack, or null when it can't be worked out. Labels give protein per serving, so a
 * pack bigger than one serving needs its serving size. A missing serving size is only read as "the whole
 * pack is one serving" for single-serve items (servings_per_pack of 1); otherwise one scoop's protein
 * would be mistaken for the whole tub's and ₹/g would be wildly overstated.
 */
export function proteinInPack(v: ProductVariant): number | null {
  if (v.serving_size_g > 0) return (v.protein_g * v.net_weight_g) / v.serving_size_g;
  return v.servings_per_pack === 1 ? v.protein_g : null;
}

export interface HeadlineNutrition {
  proteinG: number;
  proteinText: string;
  caloriesKcal: number | null;
  caloriesText: string;
  unitLabel: string;
  subtext: string;
}

const MULTI_UNIT_BUNDLE_RE =
  /(?:pack|carton|box)\s+of\s+\d+|\b\d+\s*x\s*\d+|\b(?:[2-9]|\d{2,})\s+(?:bars?|sachets?|bottles?|packs?|cans?|tetrapaks?|pouches)\b/i;

/**
 * Consistent headline protein & calorie figures shared by ProductCard and ProductDetail:
 * - Single-consume retail packs (bars/chips/cookies <= 90g, RTD bottles <= 400ml, not multi-packs) show total pack protein & calories ("Per Pack" / "Per Bar" / "Per Bottle").
 * - Multi-serving tubs/jars/cereals and multi-unit cartons ("Pack of 10 bars", "Carton of 30") show per-serving / per-unit protein & calories ("Per Scoop", "Per Bar", "Per Serving", etc.).
 */
export function headlineNutrition(
  v: ProductVariant | undefined | null,
  categorySlug?: string | null
): HeadlineNutrition {
  if (!v) {
    return {
      proteinG: 0,
      proteinText: "—",
      caloriesKcal: null,
      caloriesText: "—",
      unitLabel: "Protein",
      subtext: "Per serving",
    };
  }

  const cat = (categorySlug || "").toLowerCase();
  const unit = isLiquid(v) ? "ml" : "g";
  const isMultiUnitBundle = Boolean(v.is_combo) || MULTI_UNIT_BUNDLE_RE.test(v.variant_name || "");
  const isSingleSnackPack =
    (cat === "protein-bars" || cat === "savory-snacks" || cat === "cookies-baked") &&
    !isMultiUnitBundle &&
    v.net_weight_g > 0 &&
    v.net_weight_g <= 90;
  const isSingleRtdPack =
    cat === "rtd-drinks" && !isMultiUnitBundle && v.net_weight_g > 0 && v.net_weight_g <= 400;

  if (isSingleSnackPack || isSingleRtdPack) {
    const scale = v.serving_size_g > 0 ? v.net_weight_g / v.serving_size_g : 1;
    const proteinG = Number(((v.protein_g ?? 0) * scale).toFixed(1));
    const caloriesKcal =
      v.calories_kcal != null ? Math.round(v.calories_kcal * scale) : null;
    const unitLabel =
      cat === "protein-bars"
        ? "Per Bar"
        : cat === "rtd-drinks"
        ? /\bcan\b/i.test(`${v.variant_name} ${v.serving_size_label ?? ""}`)
          ? "Per Can"
          : "Per Bottle"
        : "Per Pack";
    return {
      proteinG,
      proteinText: `${proteinG}g`,
      caloriesKcal,
      caloriesText: caloriesKcal != null ? caloriesKcal.toLocaleString("en-IN") : "—",
      unitLabel,
      subtext: v.net_weight_g ? `${v.net_weight_g}${unit} pack` : "Full pack",
    };
  }

  const proteinG = Number((v.protein_g ?? 0).toFixed(1));
  const caloriesKcal = v.calories_kcal != null ? Math.round(v.calories_kcal) : null;
  const rawLbl = (v.serving_size_label || "").trim();
  const lbl = rawLbl.toLowerCase();

  let unitLabel = "Per Serving";
  if (lbl.includes("sachet")) {
    unitLabel = "Per Sachet";
  } else if (cat === "protein-powders" || cat === "mass-gainers" || lbl.includes("scoop")) {
    unitLabel = "Per Scoop";
  } else if (cat === "protein-bars" || lbl.includes("bar")) {
    unitLabel = "Per Bar";
  } else if (lbl.includes("bottle")) {
    unitLabel = "Per Bottle";
  } else if (lbl.includes("cookie")) {
    unitLabel = "Per Cookie";
  } else if (/^1\s+pack\b/i.test(rawLbl)) {
    unitLabel = "Per Pack";
  } else if (/^100\s*(?:g|ml)$/i.test(rawLbl)) {
    unitLabel = `Per 100${unit}`;
  }

  const subtext = rawLbl
    ? rawLbl
    : v.serving_size_g > 0
    ? `${v.serving_size_g}${unit} serving`
    : "Per serving";

  return {
    proteinG,
    proteinText: `${proteinG}g`,
    caloriesKcal,
    caloriesText: caloriesKcal != null ? caloriesKcal.toLocaleString("en-IN") : "—",
    unitLabel,
    subtext,
  };
}

/** Below this much protein in the headline serving, a product may lead with calories instead. */
export const LOW_PROTEIN_HEADLINE_G = 3;
/** Protein snacks with a tiny label serving (1.6g in 10g of bhujia) stay protein products. */
export const LOW_PROTEIN_PER_100G = 10;

/**
 * True for products nobody buys for protein (diet sodas, plain makhana, almond drink). They show calories
 * instead of protein, and no ₹/g: dividing a price by almost no protein gives a huge, meaningless number.
 */
export function isLowProtein(v: ProductVariant | undefined | null, categorySlug?: string | null): boolean {
  if (!v || v.calories_kcal == null) return false;
  if (headlineNutrition(v, categorySlug).proteinG >= LOW_PROTEIN_HEADLINE_G) return false;
  return v.serving_size_g <= 0 || (v.protein_g / v.serving_size_g) * 100 < LOW_PROTEIN_PER_100G;
}

/** True when the label lists taurine and it is not a red flag, as in an energy drink with no protein. */
export function listsTaurineWithoutFlag(v: ProductVariant | undefined | null): boolean {
  return Boolean(v && !v.has_added_free_form_aminos && v.ingredient_list.some((i) => /\btaurine\b/i.test(i)));
}

/** What the headline calories are measured on: "per can", "per bottle", "per 200ml", "per 40g". */
export function calorieBasis(v: ProductVariant, categorySlug?: string | null): string {
  const isWholePack = /pack$/i.test(headlineNutrition(v, categorySlug).subtext);
  const label = (isWholePack ? v.variant_name : v.serving_size_label) || "";
  const unit = label.match(/\b(can|bottle|stick|sachet|bar|cake|cookie)s?\b/i)?.[1];
  if (unit) return `per ${unit.toLowerCase()}`;
  if (isWholePack) return "per pack";
  const millilitres = label.match(/(\d+(?:\.\d+)?)\s*ml\b/i)?.[1];
  if (millilitres) return `per ${millilitres}ml`;
  return v.serving_size_g > 0 ? `per ${formatAmount(v.serving_size_g, isLiquid(v))}` : "per serving";
}

/** ₹ per gram of the protein a lab actually measured, rather than the amount on the label. */
export function costPerTestedGram(v: ProductVariant, testedProteinPer100g: number): number | null {
  const testedProtein = (v.net_weight_g * testedProteinPer100g) / 100;
  return testedProtein > 0 ? sellingPrice(v) / testedProtein : null;
}

/** Grams of protein you get for ₹100. Higher is better. */
export function proteinPer100Inr(v: ProductVariant): number | null {
  const cost = effectiveCostPerGram(v);
  return cost && cost > 0 ? 100 / cost : null;
}

/** Calories eaten per gram of protein (4 = pure protein). Lower is better. */
export function caloriesPerGramProtein(v: ProductVariant): number | null {
  return v.protein_g > 0 && v.calories_kcal > 0 ? v.calories_kcal / v.protein_g : null;
}

/** Grams of protein per 100 calories eaten (25 = pure protein). Higher is better. */
export function proteinPer100Calories(v: ProductVariant): number | null {
  return v.protein_g > 0 && v.calories_kcal > 0 ? (v.protein_g / v.calories_kcal) * 100 : null;
}

export type MetricKey =
  | "maxCostPerG"
  | "minProteinG"
  | "minProteinPer100"
  | "minProteinPer100Calories"
  | "maxCaloriesPerGProtein"
  | "minDensity";

export interface MetricRangeConfig {
  key: MetricKey;
  param: string;
  label: string;
  hint: string;
  min: number;
  max: number;
  step: number;
  /** "max" filters keep values at or below the slider, "min" filters keep values at or above it. */
  bound: "max" | "min";
  unit: string;
  value: (v: ProductVariant) => number | null;
}

export const METRIC_RANGES: MetricRangeConfig[] = [
  {
    key: "maxCostPerG",
    param: "max_cost",
    label: "Max ₹ per g protein",
    hint: "Best known price ÷ protein in pack",
    min: 1,
    max: 30,
    step: 0.5,
    bound: "max",
    unit: "₹/g",
    value: effectiveCostPerGram,
  },
  {
    key: "minProteinG",
    param: "min_prot",
    label: "Min protein per serving",
    hint: "Grams of protein per serving or single-serve pack",
    min: 0,
    max: 35,
    step: 5,
    bound: "min",
    unit: "g",
    value: (v) => (v.protein_g > 0 ? v.protein_g : null),
  },
  {
    key: "minProteinPer100",
    param: "min_p100",
    label: "Min protein per ₹100",
    hint: "Grams of protein your ₹100 buys",
    min: 0,
    max: 40,
    step: 1,
    bound: "min",
    unit: "g",
    value: proteinPer100Inr,
  },
  {
    key: "minProteinPer100Calories",
    param: "min_p100cal",
    label: "Min protein per 100 cal",
    hint: "25g = pure protein; higher is leaner",
    min: 0,
    max: 25,
    step: 1,
    bound: "min",
    unit: "g",
    value: proteinPer100Calories,
  },
  {
    key: "maxCaloriesPerGProtein",
    param: "max_kcal_pg",
    label: "Max calories per g protein",
    hint: "4 = pure protein; lower is leaner",
    min: 4,
    max: 30,
    step: 0.5,
    bound: "max",
    unit: "kcal",
    value: caloriesPerGramProtein,
  },
  {
    key: "minDensity",
    param: "min_density",
    label: "Min protein density",
    hint: "% of calories that come from protein",
    min: 0,
    max: 100,
    step: 5,
    bound: "min",
    unit: "%",
    value: (v) => v.protein_density_pct,
  },
];

/** True when the variant passes the range; variants missing the metric fail an active range. */
export function passesRange(config: MetricRangeConfig, v: ProductVariant, limit: number | undefined): boolean {
  if (limit === undefined) return true;
  const value = config.value(v);
  if (value === null) return false;
  return config.bound === "max" ? value <= limit : value >= limit;
}
