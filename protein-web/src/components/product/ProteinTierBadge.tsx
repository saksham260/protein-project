import React from "react";
import { PROTEIN_TIERS } from "@/lib/constants";
import { ProteinTier } from "@/types/product";
import { cn } from "@/lib/utils";

export interface ProteinTierBadgeProps {
  tier: ProteinTier | string | null | undefined;
  size?: "sm" | "md";
  className?: string;
}

export const ProteinTierBadge: React.FC<ProteinTierBadgeProps> = ({
  tier,
  size = "sm",
  className,
}) => {
  if (!tier || /unknown|unclassified|unrated/i.test(tier)) {
    return null;
  }

  const matchedTier = tier.match(/Tier\s*[1-4]/i)?.[0];
  const tierKey = (
    matchedTier
      ? matchedTier.replace(/\s+/g, " ").replace(/^tier/i, "Tier")
      : tier.startsWith("Tier")
      ? tier
      : `Tier ${tier}`
  ) as keyof typeof PROTEIN_TIERS;
  const config = PROTEIN_TIERS[tierKey];

  if (!config && !/^Tier\s*[1-4]/i.test(tier)) {
    return null;
  }

  const isTier1 = tierKey === "Tier 1";

  return (
    <div
      className={cn(
        "inline-flex items-center gap-1.5 font-sans select-none rounded-full px-2.5 py-0.5 border transition-colors backdrop-blur-sm",
        size === "sm" ? "text-[11px]" : "text-xs px-3 py-1",
        isTier1
          ? "bg-[var(--accent-tint)] text-[var(--accent-primary)] border-[var(--accent-border)] font-semibold"
          : "bg-[var(--bg-surface)]/95 text-[var(--text-secondary)] border-[var(--border-hairline)] font-medium",
        className
      )}
      title={config?.description}
    >
      <span
        className={cn(
          "w-1.5 h-1.5 rounded-full shrink-0",
          isTier1 ? "bg-[var(--accent-primary)]" : "bg-[var(--text-muted)]"
        )}
      />
      <span>{config ? config.badgeLabel : tier}</span>
    </div>
  );
};
