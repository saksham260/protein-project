import React from "react";
import { ProductVariant } from "@/types/product";
import { polyolLabel } from "@/lib/productFacts";
import { computePer100g, formatAmount, isLiquid } from "@/lib/utils";
import { hasMissingLabelValues, labelValue, type LabelNutrient } from "@/lib/labelValues";
import { NutritionMode } from "./NutritionToggle";

export interface NutritionPanelProps {
  variant: ProductVariant;
  mode: NutritionMode;
}

export const NutritionPanel: React.FC<NutritionPanelProps> = ({ variant, mode }) => {
  const is100g = mode === "per_100g";
  const servingWeight = variant.serving_size_g || 100;

  const val = (num: number | null | undefined, decimals = 1): string => {
    if (num === null || num === undefined) return "—";
    const computed = is100g ? computePer100g(num, servingWeight) : num;
    return computed.toFixed(decimals);
  };
  // Nutrients a label can leave out or print as "less than": never shown as a false 0.
  const printed = (key: LabelNutrient, unit: string, decimals = 1): string =>
    labelValue(variant, key, unit, { per100: is100g, format: (n) => n.toFixed(decimals) });
  const liquid = isLiquid(variant);
  const per100Label = liquid ? "100ml" : "100g";

  return (
    <div className="flex flex-col rounded-2xl overflow-hidden bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-sm)] font-sans">
      {/* Header */}
      <div className="flex items-center justify-between p-4 sm:p-5 border-b border-[var(--border-hairline)]">
        <div className="flex flex-col">
          <span className="text-sm font-bold text-[var(--text-primary)] tracking-tight">
            Nutrition Facts
          </span>
          <span className="text-xs text-[var(--text-secondary)] mt-0.5">
            {is100g ? (
              <>
                Standardized benchmark per{" "}
                <span className="font-mono tabular-nums font-medium">{per100Label}</span>
              </>
            ) : (
              <>
                Serving:{" "}
                <span className="font-mono tabular-nums font-medium">
                  {liquid ? formatAmount(variant.serving_size_g, true) : `${variant.serving_size_g}g`}
                </span>{" "}
                (
                <span className="font-mono tabular-nums">
                  {variant.servings_per_pack || 1}
                </span>{" "}
                servings/pack)
              </>
            )}
          </span>
        </div>
        <span className="text-xs font-semibold text-[var(--text-secondary)] bg-[var(--bg-surface-subtle)] px-3 py-1 rounded-full border border-[var(--border-hairline)]">
          {is100g ? `Per ${per100Label}` : "Per Serving"}
        </span>
      </div>

      {/* Primary Highlight Macros Bar */}
      <div className="grid grid-cols-3 divide-x divide-[var(--border-hairline)] bg-[var(--bg-surface-subtle)]/65 border-b border-[var(--border-hairline)] p-4 sm:p-5 text-center">
        <div className="flex flex-col items-center">
          <span className="text-[10px] uppercase font-sans font-semibold tracking-wider text-[var(--text-muted)]">
            Energy
          </span>
          <span className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-[var(--text-primary)] mt-0.5">
            {val(variant.calories_kcal, 0)}
            <span className="text-xs font-medium text-[var(--text-muted)] ml-1">kcal</span>
          </span>
        </div>

        <div className="flex flex-col items-center">
          <span className="text-[10px] uppercase font-sans font-semibold tracking-wider text-[var(--text-muted)]">
            Protein
          </span>
          <span className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-[var(--accent-primary)] mt-0.5">
            {val(variant.protein_g)}
            <span className="text-xs font-medium text-[var(--text-muted)] ml-1">g</span>
          </span>
        </div>

        <div className="flex flex-col items-center">
          <span className="text-[10px] uppercase font-sans font-semibold tracking-wider text-[var(--text-muted)]">
            Net Carbs
          </span>
          <span className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-[var(--text-primary)] mt-0.5">
            {val(variant.true_net_carbs_g)}
            <span className="text-xs font-medium text-[var(--text-muted)] ml-1">g</span>
          </span>
        </div>
      </div>

      {/* Detailed Breakdown List */}
      <div className="flex flex-col divide-y divide-[var(--border-hairline)] text-xs">
        <div className="flex items-center justify-between px-5 py-3 hover:bg-[var(--bg-surface-subtle)]/50 transition-colors">
          <span className="font-semibold text-[var(--text-primary)]">Total Fat</span>
          <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">
            {printed("total_fat_g", "g")}
          </span>
        </div>
        <div className="flex items-center justify-between px-8 py-2 text-[var(--text-secondary)]">
          <span>Saturated Fat</span>
          <span className="font-mono tabular-nums">{printed("saturated_fat_g", "g")}</span>
        </div>
        <div className="flex items-center justify-between px-8 py-2 text-[var(--text-secondary)]">
          <span>Trans Fat</span>
          <span
            className={
              Number(val(variant.trans_fat_g)) > 0
                ? "font-mono tabular-nums text-[var(--danger-text)] font-bold"
                : "font-mono tabular-nums"
            }
          >
            {printed("trans_fat_g", "g")}
          </span>
        </div>
        <div className="flex items-center justify-between px-8 py-2 text-[var(--text-secondary)]">
          <span>Cholesterol</span>
          <span className="font-mono tabular-nums">{printed("cholesterol_mg", "mg", 0)}</span>
        </div>

        <div className="flex items-center justify-between px-5 py-3 hover:bg-[var(--bg-surface-subtle)]/50 transition-colors">
          <span className="font-semibold text-[var(--text-primary)]">Total Carbohydrates</span>
          <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">
            {printed("total_carbs_g", "g")}
          </span>
        </div>
        <div className="flex items-center justify-between px-8 py-2 text-[var(--text-secondary)]">
          <span>Dietary Fiber</span>
          <span className="font-mono tabular-nums">{printed("dietary_fiber_g", "g")}</span>
        </div>
        <div className="flex items-center justify-between px-8 py-2 text-[var(--text-secondary)]">
          <span>Total Sugars</span>
          <span className="font-mono tabular-nums">{printed("total_sugars_g", "g")}</span>
        </div>
        <div className="flex items-center justify-between px-8 py-2 text-[var(--text-secondary)]">
          <span>Added Sugars</span>
          <span
            className={
              Number(val(variant.added_sugars_g)) > 0
                ? "font-mono tabular-nums text-[var(--danger-text)] font-semibold"
                : "font-mono tabular-nums"
            }
          >
            {printed("added_sugars_g", "g")}
          </span>
        </div>
        {variant.non_glycemic_polyols_g !== undefined && variant.non_glycemic_polyols_g > 0 && (
          <div className="flex items-center justify-between px-8 py-2 text-[var(--text-secondary)]">
            <span>{polyolLabel(variant)}</span>
            <span className="font-mono tabular-nums">{val(variant.non_glycemic_polyols_g)}g</span>
          </div>
        )}

        <div className="flex items-center justify-between px-5 py-3 hover:bg-[var(--bg-surface-subtle)]/50 transition-colors">
          <span className="font-semibold text-[var(--text-primary)]">Sodium</span>
          <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">
            {printed("sodium_mg", "mg", 0)}
          </span>
        </div>
        {hasMissingLabelValues(variant) && (
          <p className="px-5 py-2.5 text-[11px] text-[var(--text-muted)]">— means the label doesn&apos;t list it.</p>
        )}
      </div>
    </div>
  );
};
