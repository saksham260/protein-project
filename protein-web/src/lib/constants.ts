export const CATEGORIES = [
  {
    name: "Protein Powders",
    slug: "protein-powders",
    description: "Whey isolates, concentrates, plant protein blends, and casein powders.",
    icon: "🥛",
  },
  {
    name: "Protein Bars",
    slug: "protein-bars",
    description: "On-the-go snack bars analyzed for hidden sugars, maltitol, and protein density.",
    icon: "🍫",
  },
  {
    name: "RTD Drinks",
    slug: "rtd-drinks",
    description: "Protein shakes and lassi, zero-sugar sodas, hydration and energy drinks, and plant-based milks.",
    icon: "🥤",
  },
  {
    name: "Savory Snacks",
    slug: "savory-snacks",
    description: "Protein chips, namkeen, popcorn, roasted makhana, and other savory snacks.",
    icon: "🥨",
  },
  {
    name: "Peanut Butter & Spreads",
    slug: "protein-spreads",
    description: "High-protein peanut butters and nut spreads checked for added sugar, palm oil, and protein per spoon.",
    icon: "🥜",
  },
  {
    name: "Breakfast & Cereals",
    slug: "breakfast-cereals",
    description: "Protein oats and muesli, plain oats, breakfast cereals, and granola.",
    icon: "🥣",
  },
  {
    name: "Dairy",
    slug: "dairy",
    description: "Paneer, curd, yogurt, skyr, and everyday dairy staples.",
    icon: "🧀",
  },
  {
    name: "Cookies & Baked",
    slug: "cookies-baked",
    description: "High-protein cookies, brownies, baked snacks, and confectionery.",
    icon: "🍪",
  },
  {
    name: "Mass & Weight Gainers",
    slug: "mass-gainers",
    description: "High-calorie, high-protein formulations designed for bulking and hardgainers.",
    icon: "🏋️",
  },
  {
    name: "Adult & Medical Nutrition",
    slug: "adult-nutrition",
    description: "Clinical, senior, diabetic-care, and recovery nutrition formulas.",
    icon: "🩺",
  },
  {
    name: "High-Protein Staples",
    slug: "staples",
    description: "High-protein atta, pasta, soya chunks, flour blends, and everyday kitchen essentials.",
    icon: "🌾",
  },
] as const;

export const PRIMARY_CATEGORY_SLUGS = [
  "protein-powders",
  "protein-bars",
  "rtd-drinks",
  "savory-snacks",
  "dairy",
] as const;

export const SORT_OPTIONS = [
  { label: "Featured — Popular brands first", value: "featured" },
  { label: "Cost per Gram (₹/g) — Low to High", value: "cost_per_g_asc" },
  { label: "Protein Density — High to Low", value: "density_desc" },
  { label: "Protein per ₹100 — High to Low", value: "p100_desc" },
  { label: "Calories per g Protein — Low to High", value: "kcal_per_g_asc" },
  { label: "Best Price — Low to High", value: "best_price_asc" },
  { label: "MRP — Low to High", value: "price_asc" },
  { label: "MRP — High to Low", value: "price_desc" },
  { label: "Protein per Serving — High to Low", value: "protein_desc" },
] as const;

/**
 * The one definition of the 4 protein tiers. The footer, home page, filters, badges and /how-we-rate all
 * read from here, so the wording can't drift. A tier describes the protein *source* named on the label,
 * not a purity percentage or how a product was made or tested.
 */
export const PROTEIN_TIERS = {
  "Tier 1": {
    label: "Tier 1: Isolate / Hydrolysate",
    badgeLabel: "Tier 1: Isolate",
    summary: "Whey isolate & hydrolysate",
    color: "#00d4aa",
    bg: "rgba(0, 212, 170, 0.15)",
    border: "rgba(0, 212, 170, 0.4)",
    description: "Whey protein isolate or hydrolysate: filtered to remove most lactose and fat.",
  },
  "Tier 2": {
    label: "Tier 2: Concentrate / Casein / Milk & Egg",
    badgeLabel: "Tier 2: Concentrate",
    summary: "Concentrates, casein, milk & egg protein",
    color: "#38bdf8",
    bg: "rgba(56, 189, 248, 0.15)",
    border: "rgba(56, 189, 248, 0.4)",
    description: "Whey protein concentrate, milk protein concentrate, casein, egg protein, isolate/concentrate blends, and high-protein milk (skimmed milk / milk solids).",
  },
  "Tier 3": {
    label: "Tier 3: Plant, Yeast & Peanut",
    badgeLabel: "Tier 3: Plant / Yeast",
    summary: "Plant, yeast & peanut protein",
    color: "#fbbf24",
    bg: "rgba(251, 191, 36, 0.15)",
    border: "rgba(251, 191, 36, 0.4)",
    description: "Non-dairy protein: pea, rice, soy, fermented yeast, peanut, and pulse/millet flours. Blends (e.g. pea + rice) give a more complete amino acid profile than single sources.",
  },
  "Tier 4": {
    label: "Tier 4: Incomplete / Added Aminos",
    badgeLabel: "Tier 4: Incomplete / Added Aminos",
    summary: "Collagen, gelatin, wheat gluten or added amino acids",
    color: "#f87171",
    bg: "rgba(248, 113, 113, 0.15)",
    border: "rgba(248, 113, 113, 0.4)",
    description: "Incomplete proteins (collagen, gelatin, wheat gluten), or products whose label lists added free-form amino acids.",
  },
} as const;

export const ALLERGENS_LIST = [
  { label: "Milk / Dairy", value: "milk" },
  { label: "Soy", value: "soy" },
  { label: "Gluten / Wheat", value: "gluten" },
  { label: "Tree Nuts", value: "tree_nuts" },
  { label: "Peanuts", value: "peanuts" },
  { label: "Eggs", value: "eggs" },
] as const;

export const DIETARY_TAGS_LIST = [
  { label: "Vegetarian", value: "vegetarian" },
  { label: "Vegan", value: "vegan" },
  { label: "Gluten-Free", value: "gluten-free" },
  { label: "No Added Sugar", value: "no-added-sugar" },
  { label: "Clean Label", value: "clean-label" },
  { label: "Lactose-Free", value: "lactose-free" },
  { label: "Keto-Friendly", value: "keto-friendly" },
  { label: "High-Fibre", value: "high-fibre" },
  { label: "Nut-Free", value: "nut-free" },
  { label: "Jain", value: "jain" },
] as const;

/** Wording required by the Amazon Associates agreement (section 10). */
export const AMAZON_DISCLOSURE = "As an Amazon Associate I earn from qualifying purchases.";

/** Wording required beside Amazon prices that refresh less than hourly. */
export const AMAZON_PRICE_NOTE =
  "Product prices and availability are accurate as of the date/time indicated and are subject to change.";

export const PLATFORM_INFO = {
  amazon: { name: "Amazon", color: "#FF9900", icon: "📦" },
  blinkit: { name: "Blinkit", color: "#F8CB46", icon: "⚡" },
  zepto: { name: "Zepto", color: "#7B2CBF", icon: "🚀" },
  instamart: { name: "Instamart", color: "#FC8019", icon: "🛵" },
  flipkart_minutes: { name: "Flipkart Minutes", color: "#2874F0", icon: "🛍️" },
  d2c: { name: "Brand Store", color: "#00D4AA", icon: "🏪" },
} as const;
