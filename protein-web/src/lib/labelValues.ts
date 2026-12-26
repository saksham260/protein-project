import type { ProductVariant } from "@/types/product";
import { computePer100g } from "@/lib/utils";

// Some labels leave a nutrient out, or print it as "less than" an amount. The number columns can't hold
// either, so they store 0 and the catalogue build records what the label really says in additional_nutrients:
//   { "not_on_label": ["trans_fat_g"], "less_than": { "saturated_fat_g": 3.1 } }   (amounts are per serving)

export type LabelNutrient =
  | "calories_kcal"
  | "protein_g"
  | "total_fat_g"
  | "saturated_fat_g"
  | "trans_fat_g"
  | "cholesterol_mg"
  | "total_carbs_g"
  | "dietary_fiber_g"
  | "total_sugars_g"
  | "added_sugars_g"
  | "sodium_mg";

type NotesSource = Pick<ProductVariant, "additional_nutrients">;

function isNotOnLabel(v: NotesSource, key: LabelNutrient): boolean {
  const missing = v.additional_nutrients?.not_on_label;
  return Array.isArray(missing) && missing.includes(key);
}

function lessThan(v: NotesSource, key: LabelNutrient): number | null {
  const limits = v.additional_nutrients?.less_than as Record<string, unknown> | undefined;
  const limit = limits?.[key];
  return typeof limit === "number" ? limit : null;
}

/** True when the label prints an exact amount for this nutrient, so its stored number can be shown and ranked. */
export function hasExactLabelValue(v: NotesSource, key: LabelNutrient): boolean {
  return !isNotOnLabel(v, key) && lessThan(v, key) === null;
}

/** True when any nutrient is missing from the label, so the page can explain what "—" means. */
export function hasMissingLabelValues(v: NotesSource): boolean {
  const missing = v.additional_nutrients?.not_on_label;
  return Array.isArray(missing) && missing.length > 0;
}

/** Only the label notes, for lists that drop the rest of additional_nutrients. */
export function labelNotesOnly(v: NotesSource): Record<string, unknown> {
  const { not_on_label, less_than } = v.additional_nutrients ?? {};
  return { ...(not_on_label ? { not_on_label } : {}), ...(less_than ? { less_than } : {}) };
}

/** A nutrient as the label gives it: "4.2g", "<3.1g", or "—" when the label doesn't print it. */
export function labelValue(
  v: ProductVariant,
  key: LabelNutrient,
  unit: string,
  { per100 = false, format = (n: number) => `${Number(n.toFixed(1))}` }: { per100?: boolean; format?: (n: number) => string } = {}
): string {
  const scaled = (n: number) => format(per100 ? computePer100g(n, v.serving_size_g || 100) : n);
  const limit = lessThan(v, key);
  if (limit !== null) return `<${scaled(limit)}${unit}`;
  const value = v[key];
  if (value == null || Number.isNaN(value) || isNotOnLabel(v, key)) return "—";
  return `${scaled(value)}${unit}`;
}
