import { describe, expect, it } from "vitest";
import type { ProductVariant, ProductWithVariants } from "@/types/product";
import { applyFilters } from "./catalog";
import { editDistance, searchCatalog } from "./search";

const CATEGORY_NAMES: Record<string, string> = {
  "protein-powders": "Protein Powders",
  "protein-bars": "Protein Bars",
  "savory-snacks": "Savory Snacks",
  "cookies-baked": "Cookies & Baked",
  dairy: "Dairy",
  "mass-gainers": "Mass Gainers",
};

/** A product with one variant: a plain 30 g serving with nothing to hold against it unless `variant` says so. */
function product(
  name: string,
  brand: string,
  category: string,
  variant: Partial<ProductVariant> = {}
): ProductWithVariants {
  return {
    id: name,
    name,
    brand: { name: brand },
    category: { slug: category, name: CATEGORY_NAMES[category] },
    variants: [
      {
        id: `${name}-1`,
        variant_name: "Pack of 6",
        mrp_inr: 300,
        best_price_inr: null,
        net_weight_g: 180,
        serving_size_g: 30,
        servings_per_pack: 6,
        serving_size_label: "30g",
        calories_kcal: 130,
        protein_g: 4,
        total_fat_g: 5,
        saturated_fat_g: 1,
        total_carbs_g: 17,
        dietary_fiber_g: 1,
        total_sugars_g: 1,
        added_sugars_g: 0,
        sodium_mg: 100,
        true_net_carbs_g: 16,
        additional_nutrients: {},
        ingredient_list: ["Chickpea Flour"],
        allergens: [],
        dietary_tags: [],
        primary_protein_source: null,
        red_flags: [],
        ...variant,
      },
    ],
  } as unknown as ProductWithVariants;
}

const biozyme = product("Biozyme Whey Isolate", "MuscleBlaze", "protein-powders", {
  variant_name: "Rich Chocolate 1kg",
  ingredient_list: ["Whey Protein Isolate", "Maltitol"],
  primary_protein_source: "Whey Isolate",
  protein_g: 25,
  calories_kcal: 118,
  best_price_inr: 3000,
});
const gold = product("Gold Standard Whey", "Optimum Nutrition", "protein-powders", {
  ingredient_list: ["Whey Protein Concentrate"],
  protein_g: 24,
  calories_kcal: 120,
});
const oats = product("Yoga Protein Powder", "Yoga Bar", "protein-powders", { ingredient_list: ["Pea Protein"] });
const bar = product("Almond Fudge Protein Bar", "Yoga Bar", "protein-bars", {
  ingredient_list: ["Soy Protein", "Milk Solids"],
  calories_kcal: 150,
  total_sugars_g: 9,
  added_sugars_g: 6,
});
const chips = product("Peri Peri Protein Chips", "Max Protein", "savory-snacks", { sodium_mg: 200 });
const makhana = product("Roasted Makhana", "Farmley", "savory-snacks", { calories_kcal: 95, mrp_inr: 90 });
const cookie = product("Choco Chips Cookies", "Max Protein", "cookies-baked", {
  total_sugars_g: 8,
  added_sugars_g: 7,
});
const milk = product("Toned Milk", "Amul", "dairy", {
  variant_name: "200ml",
  serving_size_g: 200,
  calories_kcal: 90,
  allergens: ["milk"],
  ingredient_list: ["Milk"],
});
const catalog = [biozyme, gold, oats, bar, chips, makhana, cookie, milk];

const search = (query: string, products = catalog) =>
  [...searchCatalog(products, query).keys()].map((p) => p.name).sort();
const names = (...products: ProductWithVariants[]) => products.map((p) => p.name).sort();

describe("searching for a brand, category or product", () => {
  it("shows only the brand's products", () => {
    expect(search("max protein")).toEqual(names(chips, cookie));
    expect(search("yoga bar")).toEqual(names(oats, bar));
  });

  it("shows only the category's products", () => {
    expect(search("protein powders")).toEqual(names(biozyme, gold, oats));
    expect(search("dairy")).toEqual(names(milk));
  });

  it("goes by the kind of product, not by words found elsewhere", () => {
    expect(search("chips")).toEqual(names(chips));
    expect(search("bars")).toEqual(names(bar));
    expect(search("milk")).toEqual(names(milk));
  });

  it("combines a brand with a kind of product", () => {
    expect(search("max protein cookies")).toEqual(names(cookie));
    expect(search("amul chips")).toEqual([]);
  });

  it("matches words in any order, spacing and flavour", () => {
    expect(search("isolate whey")).toEqual(names(biozyme));
    expect(search("muscle blaze")).toEqual(names(biozyme));
    expect(search("yogabar")).toEqual(names(oats, bar));
    expect(search("rich chocolate")).toEqual(names(biozyme));
  });

  it("understands short brand names", () => {
    expect(search("on whey")).toEqual(names(gold));
    expect(search("mb")).toEqual(names(biozyme));
  });

  it("forgives small typos", () => {
    expect(search("protien bar")).toEqual(names(bar));
  });

  it("puts a product first when its full name is typed", () => {
    expect(searchCatalog(catalog, "peri peri protein chips").get(chips)?.rank).toBe(4);
    // A name this short is also what other products are called, so it needs the brand too.
    expect(searchCatalog(catalog, "roasted makhana").get(makhana)?.rank).toBe(3);
    expect(searchCatalog(catalog, "farmley roasted makhana").get(makhana)?.rank).toBe(4);
  });

  it("looks at ingredients only when nothing is named that way", () => {
    expect(search("maltitol")).toEqual(names(biozyme));
    expect(search("soya")).toEqual(names(bar));
    expect(search("soya", [...catalog, product("Soy Sticks", "Farmley", "savory-snacks")])).toEqual(["Soy Sticks"]);
  });

  it("needs every word to match", () => {
    expect(search("whey paneer")).toEqual([]);
  });
});

describe("searching by description", () => {
  it("finds healthy snacks by their labels", () => {
    const flagged = product("Flagged Mix", "Farmley", "savory-snacks", {
      red_flags: [{ flag_type: "maltitol_alert" }] as unknown as ProductVariant["red_flags"],
    });
    const salty = product("Salty Mix", "Farmley", "savory-snacks", { sodium_mg: 700 });
    const unlisted = product("Unlisted Mix", "Farmley", "savory-snacks", { ingredient_list: [] });
    expect(search("healthy snacks", [...catalog, flagged, salty, unlisted])).toEqual(names(chips, makhana));
  });

  it("finds low calorie products", () => {
    expect(search("low calorie")).toEqual(names(makhana, milk));
    expect(search("low calorie snacks")).toEqual(names(makhana));
    expect(search("diet snacks")).toEqual(names(makhana));
  });

  it("doesn't let a tiny serving pass as low calorie", () => {
    const tiny = product("Tiny Mix", "Farmley", "savory-snacks", { serving_size_g: 10, calories_kcal: 55 });
    expect(search("low calorie", [...catalog, tiny])).toEqual(names(makhana, milk));
  });

  it("shows the closest products when none of that kind is low calorie", () => {
    expect(search("low calorie chips")).toEqual(names(chips));
  });

  it("finds plant drinks, which labels can't call milk", () => {
    const almond = product("Almond Beverage", "So Good", "dairy", { variant_name: "1L", dietary_tags: ["vegan"] });
    expect(search("vegan milk", [...catalog, almond])).toEqual(names(almond));
    expect(search("almond milk", [...catalog, almond])).toEqual(names(almond));
  });

  it("never stretches a yes-or-no claim", () => {
    expect(search("vegan milk")).toEqual([]);
    const mislabelled = product("Oat Shake", "Amul", "dairy", { allergens: ["milk"], dietary_tags: ["vegan"] });
    expect(search("vegan", [mislabelled])).toEqual([]);
  });

  it("reads a price or calorie limit", () => {
    expect(search("snacks under 100")).toEqual(names(makhana));
    expect(search("snacks under ₹100")).toEqual(names(makhana));
    expect(search("snacks under 100 calories")).toEqual(names(makhana));
  });
});

describe("applyFilters with a search", () => {
  it("returns the variant the search is about", () => {
    const base = product("Whey Blend", "Farmley", "protein-powders");
    const vanilla = { ...base.variants[0], id: "vanilla", variant_name: "Vanilla 1kg" };
    const mango = { ...base.variants[0], id: "mango", variant_name: "Mango 1kg" };
    const [found] = applyFilters([{ ...base, variants: [vanilla, mango] }], { searchQuery: "mango" });
    expect(found.matched_variant_id).toBe("mango");
  });

  it("lists the lowest cost per gram first for cheap", () => {
    const dear = product("Whey One", "Farmley", "protein-powders", { best_cost_per_g_protein: 5 });
    const cheap = product("Whey Two", "Farmley", "protein-powders", { best_cost_per_g_protein: 2 });
    const found = applyFilters([dear, cheap], { searchQuery: "cheap whey" });
    expect(found.map((p) => p.name)).toEqual(["Whey Two", "Whey One"]);
  });
});

describe("editDistance", () => {
  it("counts a swapped pair of letters as one slip", () => {
    expect(editDistance("protien", "protein")).toBe(1);
    expect(editDistance("whey", "whey")).toBe(0);
    expect(editDistance("whey", "soya")).toBe(4);
  });
});
