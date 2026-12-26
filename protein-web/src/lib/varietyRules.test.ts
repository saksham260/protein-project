import { describe, expect, it } from "vitest";
import { explainCandidate, type VariantMatchTarget } from "./priceMatcher";
import { nameFromStoreLink, varietyConflict } from "./varietyRules";

// Store rows are real Blinkit answers of 26 Dec 2026: [title, quantity, price, MRP].
type Row = [title: string, quantity: string, price: number, mrp: number];

function card(brandName: string, productName: string, variantName: string, netWeightG: number, mrpInr: number): VariantMatchTarget {
  return { variantId: productName, brandName, productName, variantName, netWeightG, servingsPerPack: 1, mrpInr };
}

const skyr: Row = ["Skyr High Protein Plain Yogurt", "100 g", 65, 75];
const greek: Row = ["Plain Greek Yogurt", "100 g", 46, 55];
const proteinSoy: Row = ["High Protein Plant Based Soy Beverage", "1 ltr", 146, 165];
const plainSoy: Row = ["Natural Unsweetened Soy Beverage", "1 ltr", 138, 145];
const proteinOat: Row = ["High Protein Oat Beverage", "1 ltr", 240, 300];
const plainOat: Row = ["Unsweetened Plant Based Oat Beverage", "1 ltr", 234, 275];
const proteinAlmond: Row = ["High Protein Almond Beverage", "1 ltr", 240, 300];
const plainAlmond: Row = ["Unsweetened Almond Beverage", "1 ltr", 248, 275];

const CARDS: Array<{ target: VariantMatchTarget; right: Row; lookalikes: Row[] }> = [
  {
    target: card("Milky Mist", "High Protein Low Fat Paneer", "200g pack", 200, 168),
    right: ["Low Fat High Protein Paneer", "200 g", 100, 168],
    lookalikes: [
      ["High Protein Paneer Cubes", "200 g", 140, 170],
      ["Paneer", "200 g", 100, 143],
    ],
  },
  { target: card("Milky Mist", "Skyr High Protein Yogurt Plain", "100g cup", 100, 75), right: skyr, lookalikes: [greek] },
  { target: card("Milky Mist", "Greek Yogurt Plain", "100g cup", 100, 55), right: greek, lookalikes: [skyr] },
  {
    target: card("So Good", "High Protein Soy Beverage", "1L carton", 1000, 165),
    right: proteinSoy,
    lookalikes: [plainSoy, proteinOat, proteinAlmond],
  },
  {
    target: card("So Good", "High Protein Oat Beverage", "1L carton", 1000, 300),
    right: proteinOat,
    lookalikes: [plainOat, proteinSoy, proteinAlmond],
  },
  {
    target: card("So Good", "High Protein Almond Beverage", "1L carton", 1000, 300),
    right: proteinAlmond,
    lookalikes: [plainAlmond, ["Vanilla Almond Beverage", "1 ltr", 262, 275]],
  },
  {
    target: card("So Good", "Almond Unsweetened Beverage", "1L carton", 1000, 275),
    right: plainAlmond,
    lookalikes: [proteinAlmond, plainSoy],
  },
  {
    // The millet muesli has the same MRP and size, so only the words tell them apart.
    target: card("Kellogg's", "Muesli 0% Added Sugar", "500g pouch", 500, 370),
    right: ["0% Added Sugar Muesli", "500 g", 249, 370],
    lookalikes: [["Millet Breakfast Cereal Muesli", "500 g", 185, 370]],
  },
];

function check(target: VariantMatchTarget, [title, packSizeText, price, mrp]: Row, isDirectUrlFetch = false) {
  return explainCandidate(target, { title, brand: target.brandName, packSizeText, price, mrp, inStock: true, isDirectUrlFetch });
}

describe("live price matching: the right product, never its lookalike", () => {
  for (const { target, right, lookalikes } of CARDS) {
    it(`${target.brandName} ${target.productName}`, () => {
      expect(check(target, right).reason).toBeNull();
      for (const row of lookalikes) expect([row[0], check(target, row).score]).toEqual([row[0], -1]);
    });

    it(`${target.brandName} ${target.productName}, looked up by a saved item id`, () => {
      expect(check(target, right, true).reason).toBeNull();
      for (const row of lookalikes) expect([row[0], check(target, row, true).score]).toEqual([row[0], -1]);
    });
  }
});

describe("varietyConflict", () => {
  const conflict = (productName: string, title: string, ours = 100, theirs: number | null = null, proteinG?: number) =>
    varietyConflict({ brandName: "Brand", productName, variantName: "", mrpInr: ours, proteinG }, { title, mrpInr: theirs });

  it("rejects a variety word on either side", () => {
    expect(conflict("Protein Oats", "Brand Protein Oats Unsweetened")).toBe("says nosugar");
    expect(conflict("Protein Powder Vanilla", "Brand Plant Protein Powder Vanilla")).toBe("says plant");
    expect(conflict("Whey Isolate", "Brand Whey Protein")).toBe("does not say isolate");
    expect(conflict("Paneer", "Brand High Protein Paneer")).toBe("says protein");
  });

  it("reads differently worded sugar claims as the same claim", () => {
    expect(conflict("Unsweetened Muesli", "Brand Muesli No Added Sugar")).toBeNull();
    expect(conflict("Zero Cola", "Brand Sugar Free Cola")).toBeNull();
    expect(conflict("Original Cola", "Brand Original Cola, zero trans fat")).toBeNull();
  });

  it("tells two protein strengths apart", () => {
    expect(conflict("30g Protein Shake", "Brand 25g Protein Shake", 100, 100)).toBe("states another protein figure than 30g");
    expect(conflict("30g Protein Shake", "Brand Protein Shake")).toBe("does not show 30g");
    expect(conflict("30g Protein Shake", "Brand Protein Shake", 100, 100)).toBeNull();
  });

  it("accepts a dropped line word only with other evidence", () => {
    expect(conflict("Ultimate Bar", "Brand Bar")).toBe("leaves out part of our name");
    expect(conflict("Ultimate Bar", "Brand Bar", 100, 100)).toBeNull();
    expect(conflict("Ultimate Bar", "Brand 30g Protein Bar", 100, 120, 30)).toBeNull();
  });

  it("does not match a listing without a name", () => {
    expect(conflict("Protein Oats", "")).toBe("no name to check");
  });
});

describe("nameFromStoreLink", () => {
  it("reads the name Zepto and Flipkart put in the link", () => {
    expect(nameFromStoreLink("https://www.zeptonow.com/pn/nutrela-soya-chunks/pvid/1")).toBe("nutrela soya chunks");
    expect(nameFromStoreLink("https://www.flipkart.com/taali-protein-puffs/p/itm1?pid=2")).toBe("taali protein puffs");
  });

  it("returns null when the link holds no name", () => {
    expect(nameFromStoreLink("https://blinkit.com/prn/x/prid/498772")).toBeNull();
    expect(nameFromStoreLink("https://www.swiggy.com/instamart/item/U4N0YASHZL")).toBeNull();
    expect(nameFromStoreLink("https://www.flipkart.com/-/p/itm1")).toBeNull();
    expect(nameFromStoreLink(null)).toBeNull();
  });
});
