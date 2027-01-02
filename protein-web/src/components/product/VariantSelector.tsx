"use client";

import React from "react";
import { ProductVariant } from "@/types/product";
import { formatAmount, formatPrice, formatWeight, isLiquid, cn } from "@/lib/utils";

export interface VariantSelectorProps {
  variants: ProductVariant[];
  selectedIndex: number;
  onSelectIndex: (index: number) => void;
  isSoldOut: (variant: ProductVariant) => boolean;
}

export const VariantSelector: React.FC<VariantSelectorProps> = ({
  variants,
  selectedIndex,
  onSelectIndex,
  isSoldOut,
}) => {
  if (!variants || variants.length <= 1) {
    return null;
  }

  return (
    <div className="flex flex-col gap-2.5">
      <span className="text-xs font-sans uppercase tracking-wider text-[var(--text-muted)] font-semibold">
        Select Variant / Pack Size
      </span>
      <div className="flex flex-wrap gap-2">
        {variants.map((v, idx) => {
          const isSelected = idx === selectedIndex;
          return (
            <button
              key={v.id || idx}
              type="button"
              onClick={() => onSelectIndex(idx)}
              className={cn(
                "flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-sans border transition-colors cursor-pointer select-none",
                isSelected
                  ? "bg-[var(--accent-tint)] text-[var(--text-primary)] border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]"
                  : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              )}
            >
              <span className="font-semibold text-[var(--text-primary)]">{v.variant_name}</span>
              {v.is_combo && (
                <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[var(--warning-bg)] text-[var(--warning-text)] font-semibold border border-[var(--warning-border)]">
                  Combo
                </span>
              )}
              {isSoldOut(v) && (
                <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[var(--danger-bg)] text-[var(--danger-text)] font-semibold border border-[var(--danger-border)]">
                  Out of stock
                </span>
              )}
              <span className="font-mono tabular-nums text-[var(--text-muted)]">
                {isLiquid(v) ? formatAmount(v.net_weight_g, true) : formatWeight(v.net_weight_g)}
              </span>
              <span
                className={cn(
                  "font-mono tabular-nums font-bold",
                  isSelected ? "text-[var(--accent-primary)]" : "text-[var(--text-secondary)]"
                )}
              >
                {formatPrice(v.mrp_inr)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
