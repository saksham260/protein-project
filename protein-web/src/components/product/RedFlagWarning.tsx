import React from "react";
import { VariantRedFlag } from "@/types/product";
import { cn } from "@/lib/utils";

export interface RedFlagWarningProps {
  flags: VariantRedFlag[] | undefined | null;
  mode?: "compact" | "banner" | "clinical-deck";
  /** False when we have no ingredient list, so finding no flags proves nothing. */
  hasIngredientData?: boolean;
  /** True when taurine is on the label but isn't a flag, so "no added amino acids" would be wrong. */
  listsTaurine?: boolean;
  className?: string;
}

export const RedFlagWarning: React.FC<RedFlagWarningProps> = ({
  flags = [],
  mode = "compact",
  hasIngredientData = true,
  listsTaurine = false,
  className,
}) => {
  const flagList = flags || [];
  const hasFlags = flagList.length > 0;

  if (mode === "compact") {
    if (!hasFlags) {
      return (
        <span
          className={cn(
            "inline-flex items-center gap-1.5 text-xs font-sans font-medium text-[var(--accent-primary)]",
            className
          )}
        >
          <span className="w-2 h-2 rounded-full bg-[var(--accent-primary)]" />
          <span>0 Red Flags</span>
        </span>
      );
    }

    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 text-xs font-sans font-semibold text-[var(--danger-text)]",
          className
        )}
      >
        <span className="w-2 h-2 rounded-full bg-[var(--danger-text)] animate-pulse" />
        <span>
          <span className="font-mono tabular-nums">{flagList.length}</span> Red Flag
          {flagList.length > 1 ? "s" : ""}
        </span>
      </span>
    );
  }

  if (mode === "banner") {
    if (!hasFlags) {
      return (
        <div
          className={cn(
            "flex items-start gap-3.5 p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-sm)] font-sans",
            className
          )}
        >
          <div className="w-9 h-9 rounded-xl bg-[var(--accent-tint)] border border-[var(--accent-border)] flex items-center justify-center text-base shrink-0 text-[var(--accent-primary)]">
            🛡️
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-bold text-[var(--text-primary)] tracking-tight">
              {hasIngredientData ? "No Red Flags on the Label" : "Ingredient List Not Available"}
            </span>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
              {hasIngredientData && listsTaurine
                ? "No maltitol, hydrogenated or palm fats, or hidden sugars listed. Taurine is listed on the label."
                : hasIngredientData
                ? "No maltitol, added amino acids, hydrogenated or palm fats, or hidden sugars listed."
                : "We have nothing to scan for this product, so check the pack."}
            </p>
          </div>
        </div>
      );
    }

    return (
      <div
        className={cn(
          "flex flex-col gap-1.5 p-4 rounded-2xl bg-[var(--danger-bg)] border border-[var(--danger-border)] font-sans",
          className
        )}
      >
        <div className="flex items-center gap-2 text-[var(--danger-text)]">
          <span className="w-2 h-2 rounded-full bg-[var(--danger-text)] shrink-0" />
          <span className="text-xs font-bold tracking-wider uppercase">
            <span className="font-mono tabular-nums">{flagList.length}</span> Label Warning
            {flagList.length > 1 ? "s" : ""}
          </span>
        </div>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Flagged from the ingredient list. See the breakdown below.
        </p>
      </div>
    );
  }

  // mode === "clinical-deck"
  if (!hasFlags) {
    return (
      <div
        className={cn(
          "p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-sm)] text-center font-sans",
          className
        )}
      >
        <span className="text-xs sm:text-sm text-[var(--text-secondary)]">
          {hasIngredientData
            ? "✓ No red flags found in this variant's ingredient list."
            : "No ingredient list available, so this variant couldn't be scanned."}
        </span>
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-3 font-sans", className)}>
      {flagList.map((flag) => (
        <div
          key={flag.id || flag.flag_label}
          className="flex flex-col p-4 sm:p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--danger-border)] shadow-[var(--shadow-soft-sm)]"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[var(--danger-text)] shrink-0" />
              <span className="text-sm font-bold text-[var(--text-primary)] tracking-tight">
                {flag.flag_label}
              </span>
            </div>
            <span className="text-[10px] font-semibold uppercase px-2.5 py-0.5 rounded-full bg-[var(--danger-bg)] text-[var(--danger-text)] border border-[var(--danger-border)]">
              {flag.flag_severity} severity
            </span>
          </div>

          <p className="text-xs text-[var(--text-secondary)] mt-2 leading-relaxed">
            {flag.flag_description}
          </p>

          {flag.matched_ingredient && (
            <div className="mt-3 pt-2.5 border-t border-[var(--border-hairline)] flex items-center justify-between text-xs">
              <span className="text-[var(--text-muted)] font-medium">Matched ingredient</span>
              <span className="text-[var(--danger-text)] font-semibold">
                {flag.matched_ingredient}{" "}
                {flag.ins_number ? (
                  <span className="font-mono tabular-nums">(INS {flag.ins_number.replace(/^INS\s*/i, "")})</span>
                ) : (
                  ""
                )}
              </span>
            </div>
          )}
        </div>
      ))}
    </div>
  );
};
