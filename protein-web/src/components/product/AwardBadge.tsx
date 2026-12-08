import React from "react";

export interface AwardBadgeProps {
  label: string;
  emoji: string;
  glowColor?: string;
}

export const AwardBadge: React.FC<AwardBadgeProps> = ({
  label,
  emoji,
}) => {
  return (
    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-sans font-semibold tracking-tight bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--accent-border)] shadow-[var(--shadow-soft-sm)] select-none whitespace-nowrap">
      <span className="text-sm leading-none" aria-hidden="true">
        {emoji}
      </span>
      <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
        {label}
      </span>
    </div>
  );
};
