import { describe, expect, it } from "vitest";
import type { ProductVariant } from "@/types/product";
import { hasExactLabelValue, hasMissingLabelValues, labelNotesOnly, labelValue } from "./labelValues";
import { BEST_LISTS } from "./bestLists";
import { COMPARE_ROWS } from "./compare";
import { formatAmount, isLiquid } from "./utils";

const variant = (overrides: Partial<ProductVariant> = {}) =>
  ({
    variant_name: "200g pack",
    serving_size_label: "1 serving (50g)",
    net_weight_g: 200,
    serving_size_g: 50,
    saturated_fat_g: 0,
    trans_fat_g: 0,
    dietary_fiber_g: 0,
    total_sugars_g: 0,
    additional_nutrients: {},
    ...overrides,
  }) as ProductVariant;

describe("label values", () => {
  const paneer = variant({
    additional_nutrients: { not_on_label: ["dietary_fiber_g"], less_than: { saturated_fat_g: 3.1 } },
  });

  it("shows a dash for a nutrient the label leaves out", () => {
    expect(labelValue(paneer, "dietary_fiber_g", "g")).toBe("—");
    expect(labelValue(paneer, "dietary_fiber_g", "g", { per100: true })).toBe("—");
    expect(hasMissingLabelValues(paneer)).toBe(true);
  });

  it("keeps 'less than' amounts, per serving and per 100g", () => {
    expect(labelValue(paneer, "saturated_fat_g", "g")).toBe("<3.1g");
    expect(labelValue(paneer, "saturated_fat_g", "g", { per100: true })).toBe("<6.2g");
  });

  it("still shows a printed zero as 0, also when there are no notes at all", () => {
    expect(labelValue(paneer, "trans_fat_g", "g")).toBe("0g");
    const old = variant({ additional_nutrients: undefined });
    expect(labelValue(old, "trans_fat_g", "g", { format: (n) => n.toFixed(1) })).toBe("0.0g");
    expect(hasMissingLabelValues(old)).toBe(false);
  });

  it("keeps only the notes for product lists", () => {
    expect(labelNotesOnly(variant({ additional_nutrients: { iron_mg: 2, not_on_label: ["sodium_mg"] } }))).toEqual({
      not_on_label: ["sodium_mg"],
    });
    expect(labelNotesOnly(variant())).toEqual({});
  });

  it("doesn't let unknown sugar win a comparison or join the low-sugar list", () => {
    const unknown = variant({ additional_nutrients: { less_than: { total_sugars_g: 0.1 } } });
    expect(hasExactLabelValue(unknown, "total_sugars_g")).toBe(false);
    const row = COMPARE_ROWS.find((r) => r.label.startsWith("Sugars"))!;
    expect(row.kind === "number" && row.value({ key: "a", product: {} as never, variant: unknown })).toBeNull();
    const lowSugar = BEST_LISTS.find((list) => list.rule.includes("total sugars"))!;
    expect(lowSugar.matches(unknown)).toBe(false);
    expect(lowSugar.matches(variant())).toBe(true);
  });
});

describe("drink amounts", () => {
  it("knows a drink from the ml or L on its pack or serving", () => {
    expect(isLiquid({ variant_name: "1L carton", serving_size_label: "1 glass (200ml)" })).toBe(true);
    expect(isLiquid({ variant_name: "Cold Coffee (Pack of 6)", serving_size_label: "1 bottle (200ml)" })).toBe(true);
    expect(isLiquid({ variant_name: "30 x 3g sticks", serving_size_label: "1 stick (3g)" })).toBe(false);
    expect(isLiquid({ variant_name: "2 lb tub", serving_size_label: null })).toBe(false);
    expect(isLiquid(undefined)).toBe(false);
  });

  it("writes ml and L for drinks, g and kg for food", () => {
    expect(formatAmount(1980, true)).toBe("1.98L");
    expect(formatAmount(250, true)).toBe("250ml");
    expect(formatAmount(1000, false)).toBe("1kg");
    expect(formatAmount(45, false)).toBe("45g");
    expect(formatAmount(null, true)).toBe("—");
  });
});
