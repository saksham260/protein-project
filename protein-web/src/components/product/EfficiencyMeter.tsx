import React from "react";
import { formatPricePerGram, formatPercentage, cn } from "@/lib/utils";

export interface EfficiencyMeterProps {
  costPerGram: number | null | undefined;
  proteinDensityPct: number | null | undefined;
  compact?: boolean;
}

export const EfficiencyMeter: React.FC<EfficiencyMeterProps> = ({
  costPerGram,
  proteinDensityPct,
  compact = false,
}) => {
  const getCostColorClass = (cost: number | null | undefined) => {
    if (!cost) return "text-[var(--text-muted)]";
    if (cost < 4.5) return "text-[var(--accent-primary)]";
    if (cost < 8.5) return "text-[var(--text-primary)]";
    return "text-[var(--warning-text)]";
  };

  const density = proteinDensityPct ?? 0;
  const densityBarWidth = Math.min(Math.max(density, 0), 100);

  if (compact) {
    return (
      <div className="flex items-center justify-between gap-3 text-xs font-sans">
        <div className="flex items-center gap-1.5">
          <span className="text-[var(--text-muted)]">Cost/g:</span>
          <span className={cn("font-bold font-mono tabular-nums", getCostColorClass(costPerGram))}>
            {formatPricePerGram(costPerGram)}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[var(--text-muted)]">Density:</span>
          <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">
            {formatPercentage(proteinDensityPct)}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 p-4 sm:p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-sm)]">
      <div className="flex items-center justify-between">
        <div className="flex flex-col">
          <span className="text-xs font-sans font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            True Protein Efficiency
          </span>
          <span className="text-xs font-sans text-[var(--text-secondary)]">
            Price divided by total protein in pack
          </span>
        </div>
        <span
          className={cn(
            "px-3 py-1 rounded-lg bg-[var(--accent-tint)] border border-[var(--accent-border)] text-base sm:text-lg font-extrabold font-mono tabular-nums",
            getCostColorClass(costPerGram)
          )}
        >
          {formatPricePerGram(costPerGram)}
        </span>
      </div>

      <div className="flex flex-col gap-1.5 pt-1 border-t border-[var(--border-hairline)]">
        <div className="flex items-center justify-between text-xs font-sans">
          <span className="font-medium text-[var(--text-secondary)]">
            Protein Density (% calories from protein)
          </span>
          <span className="font-mono tabular-nums font-bold text-[var(--text-primary)]">
            {formatPercentage(proteinDensityPct)}
          </span>
        </div>
        <div className="w-full h-2 rounded-full bg-[var(--bg-surface-subtle)] overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500 bg-[var(--accent-primary)]"
            style={{ width: `${densityBarWidth}%` }}
          />
        </div>
      </div>
    </div>
  );
};
