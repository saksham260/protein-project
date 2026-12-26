import { describe, it, expect } from "vitest";
import {
  buildSearchQuery,
  explainCandidate,
  stripNutritionClaims,
  type MatchCandidate,
  type VariantMatchTarget,
} from "./priceMatcher";

// Store rows below are real titles returned by the Apify quick-commerce actor (runs of 7-14 Dec 2026).

const yogaBarFruitNut: VariantMatchTarget = {
  variantId: "v-yb-fn",
  brandName: "Yoga Bar",
  productName: "26% High Protein Oats Fruit & Nut",
  variantName: "Fruit & Nut 1kg",
  netWeightG: 1000,
  servingsPerPack: 20,
  mrpInr: 490,
};

const yogaBarDarkChoc: VariantMatchTarget = {
  ...yogaBarFruitNut,
  variantId: "v-yb-dc",
  productName: "26% High Protein Oats Dark Chocolate",
  variantName: "Dark Chocolate 1kg",
};

const gochujangChips: VariantMatchTarget = {
  variantId: "v-mp-gc",
  brandName: "Max Protein",
  productName: "Korean Protein Chips Gochujang",
  variantName: "60g pack",
  netWeightG: 60,
  servingsPerPack: 1,
  mrpInr: 45,
};

const turboCoffee: VariantMatchTarget = {
  variantId: "v-ep-tc",
  brandName: "Epigamia",
  productName: "Turbo 30g Protein Milkshake Coffee",
  variantName: "250ml bottle",
  netWeightG: 250,
  servingsPerPack: 1,
  mrpInr: 165,
};

const myFitnessSmooth: VariantMatchTarget = {
  variantId: "v-mf-os",
  brandName: "MyFitness",
  productName: "Original Peanut Butter Smooth",
  variantName: "1.25kg jar",
  netWeightG: 1250,
  servingsPerPack: 39,
  mrpInr: 669,
};

const ultimateBar: VariantMatchTarget = {
  variantId: "v-mp-ub",
  brandName: "Max Protein",
  productName: "Ultimate Bar Choco Almond",
  variantName: "1 bar (100g)",
  netWeightG: 100,
  servingsPerPack: 1,
  mrpInr: 180,
  proteinG: 30,
};

function row(title: string, brand: string, quantity: string, price: number | null, mrp?: number): MatchCandidate {
  return { title, brand, packSizeText: quantity, price, mrp, inStock: true, isDirectUrlFetch: false };
}

describe("stripNutritionClaims", () => {
  it("removes protein and fibre claims but keeps the pack size", () => {
    expect(stripNutritionClaims("Original Classic Peanut Butter Smooth 1.2kg | 29g Protein & 8.8g Fiber")).toBe(
      "Original Classic Peanut Butter Smooth 1.2kg | &"
    );
    expect(stripNutritionClaims("Turbo 30 g Protein Milkshake, Coffee - 250 ml")).toBe(
      "Turbo Milkshake, Coffee - 250 ml"
    );
    expect(stripNutritionClaims("Classic Peanut Butter Crunchy 1kg - with High Protein 26g & 7.2g Fiber")).toBe(
      "Classic Peanut Butter Crunchy 1kg - with High &"
    );
  });

  it("does not treat a pack weight above 60g next to the word protein as a claim", () => {
    expect(stripNutritionClaims("Max Protein 100g Bar")).toBe("Max Protein 100g Bar");
    expect(stripNutritionClaims("Peanut Butter 510g High Protein")).toBe("Peanut Butter 510g High Protein");
  });
});

describe("explainCandidate: brand", () => {
  it("matches the joined-up brand Yogabar to Yoga Bar (Amazon titles omit the brand)", () => {
    const result = explainCandidate(
      yogaBarFruitNut,
      row(
        "26% High Protein Oats 1kg , Fruits Nuts & Seeds - Breakfast Cereal with Wholegrains, 26% Protein & No added sugar",
        "Yogabar",
        "1kg",
        343
      )
    );
    expect(result.reason).toBeNull();
    expect(result.score).toBeGreaterThan(0);
  });

  it("still rejects another brand's product", () => {
    expect(
      explainCandidate(yogaBarDarkChoc, row("High Protein Oats (Chocolate)", "Pintola", "400 g", 276)).reason
    ).toBe("brand");
  });
});

describe("explainCandidate: claims are not pack sizes", () => {
  it("does not read '29g Protein & 8.8g Fiber' as a two-pack combo", () => {
    const result = explainCandidate(
      myFitnessSmooth,
      row("Original Classic Peanut Butter Smooth 1.2kg | 29g Protein & 8.8g Fiber | Tasty & Healthy Nut Butter Spread", "MYFITNESS", "1.2kg", 488)
    );
    expect(result.reason).toBeNull();
  });

  it("still rejects a real two-product combo", () => {
    expect(
      explainCandidate(
        myFitnessSmooth,
        row("Original Peanut Butter Smooth 1250g & MYFITNESS Chocolate Peanut Butter Smooth 510g | 26g Protein", "MYFITNESS", "1250g", 749)
      ).reason
    ).toBe("combo");
    expect(
      explainCandidate(myFitnessSmooth, row("Peanut Butter Chocolate Smooth & Quaker Oats", "MyFitness", "1 Combo", 451)).reason
    ).toBe("combo");
  });

  it("ignores Amazon's quantity field when it holds the protein claim", () => {
    const result = explainCandidate(
      gochujangChips,
      row("Max Protein Korean Gochujang 10 g Protein Chips", "RiteBite", "60 g", 45)
    );
    expect(result.reason).toBeNull();
  });

  it("does not read the protein figure in our product name (Turbo 30g) as a pack size", () => {
    const title = "Turbo Coffee Protein Milkshake";
    expect(explainCandidate(turboCoffee, row(title, "Epigamia", "1 pc (250 ml)", 139, 165)).reason).toBeNull();
    // The listing Zepto returned has the 25g version's MRP: that bottle is a separate product here.
    expect(explainCandidate(turboCoffee, row(title, "Epigamia", "1 pc (250 ml)", 109, 141)).reason).toBe("variety");
    expect(explainCandidate(turboCoffee, row(title, "Epigamia", "1 pc (250 ml)", 109)).reason).toBe("variety");
  });
});

describe("explainCandidate: sizes the store doesn't sell stay unmatched", () => {
  it("rejects 510g and 900g jars for a 1.25kg variant", () => {
    expect(
      explainCandidate(myFitnessSmooth, row("Original Peanut Butter Smooth Spread", "MyFitness", "510 g", 281)).reason
    ).toBe("weight");
    expect(
      explainCandidate(myFitnessSmooth, row("Chocolate Creamy Peanut Butter", "MyFitness", "900 g", 440)).reason
    ).toBe("weight");
  });

  it("rejects the 50g Daily bar for the 100g Ultimate bar but accepts the 100g Choco Almond", () => {
    expect(
      explainCandidate(ultimateBar, row("RiteBite Max Protein 10g Protein Bar Choco Almond", "Max Protein", "1 pc (50 g)", 78)).reason
    ).toBe("weight");
    expect(
      explainCandidate(ultimateBar, row("RiteBite Max Protein 30g Protein Bar Choco Almond", "Max Protein", "1 pack (100 g)", 194)).reason
    ).toBeNull();
  });
});

describe("explainCandidate: flavours outside the old fixed list", () => {
  it("rejects Filter Kappi (coffee) for Fruit & Nut oats", () => {
    expect(
      explainCandidate(yogaBarFruitNut, row("Protein Oats - Filter Kappi", "Yoga Bar", "1 kg", 469)).reason
    ).toBe("flavour");
  });

  it("accepts 'Fruits, Nuts & Seeds' for Fruit & Nut oats", () => {
    expect(
      explainCandidate(yogaBarFruitNut, row("Protein Oats (Fruits, Nuts & Seeds)", "Yoga Bar", "1 kg", 446, 490)).reason
    ).toBeNull();
  });

  it("rejects Hot Chilli, Barbeque and Manchurian for Gochujang chips", () => {
    for (const title of [
      "Max Protein Korean Hot Chilli 10 g Protein Chips",
      "Max Protein Korean Barbeque 10 g Protein Chips",
      "Max Protein Chinese Manchurian 10 g Protein Multigrain Chips",
    ]) {
      expect(explainCandidate(gochujangChips, row(title, "RiteBite", "60 g", 45)).reason).toBe("flavour");
    }
  });

  it("rejects Fruits, Nuts & Seeds for Dark Chocolate oats", () => {
    expect(
      explainCandidate(yogaBarDarkChoc, row("Protein Oats (Fruits, Nuts & Seeds)", "Yoga Bar", "1 kg", 446)).reason
    ).toBe("flavour");
  });
});

describe("buildSearchQuery", () => {
  it("keeps ml for drinks", () => {
    expect(buildSearchQuery(turboCoffee)).toBe("Epigamia Turbo Protein Milkshake Coffee 250ml");
  });

  it("drops the stray '1' from '1 bar (100g)'", () => {
    expect(buildSearchQuery(ultimateBar)).toBe("Max Protein Ultimate Bar Choco Almond 100g");
  });

  it("leaves powders in grams and kilograms", () => {
    expect(buildSearchQuery(yogaBarFruitNut)).toBe("Yoga Bar 26% High Protein Oats Fruit & Nut 1kg");
  });
});
