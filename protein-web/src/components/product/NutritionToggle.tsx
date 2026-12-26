"use client";

import React from "react";
import { cn } from "@/lib/utils";

export type NutritionMode = "per_serving" | "per_100g";

export interface NutritionToggleProps {
  mode: NutritionMode;
  onChange: (mode: NutritionMode) => void;
  servingSizeG?: number;
  /** "ml" for drinks. */
  unit?: "g" | "ml";
}

export const NutritionToggle: React.FC<NutritionToggleProps> = ({
  mode,
  onChange,
  servingSizeG,
  unit = "g",
}) => {
  return (
    <div
      role="group"
      aria-label="Nutrition View Options"
      className="inline-flex p-1 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] select-none"
    >
      <button
        type="button"
        aria-pressed={mode === "per_serving"}
        onClick={() => onChange("per_serving")}
        className={cn(
          "px-3.5 py-1.5 rounded-lg text-xs font-sans font-semibold transition-all duration-150 cursor-pointer",
          mode === "per_serving"
            ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs border border-[var(--border-hairline)]"
            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        )}
      >
        Per Serving{" "}
        {servingSizeG ? (
          <span className="font-mono tabular-nums text-[var(--text-muted)]">
            ({servingSizeG}
            {unit})
          </span>
        ) : null}
      </button>

      <button
        type="button"
        aria-pressed={mode === "per_100g"}
        onClick={() => onChange("per_100g")}
        className={cn(
          "px-3.5 py-1.5 rounded-lg text-xs font-sans font-semibold transition-all duration-150 cursor-pointer",
          mode === "per_100g"
            ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs border border-[var(--border-hairline)]"
            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        )}
      >
        Per <span className="font-mono tabular-nums">100{unit}</span>
      </button>
    </div>
  );
};
