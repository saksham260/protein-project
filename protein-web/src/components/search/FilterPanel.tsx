"use client";

import React, { useEffect, useRef, useState } from "react";
import { CATEGORIES, PROTEIN_TIERS, ALLERGENS_LIST, DIETARY_TAGS_LIST } from "@/lib/constants";
import { QueryFilters } from "@/lib/catalog";
import { METRIC_RANGES, MetricKey, MetricRangeConfig } from "@/lib/metrics";
import { usePincode } from "@/hooks/usePincode";
import { PincodeInput } from "@/components/location/PincodeInput";
import { cn } from "@/lib/utils";

const SLIDER_COMMIT_DELAY_MS = 250;

const MetricSlider: React.FC<{
  config: MetricRangeConfig;
  value: number | undefined;
  onCommit: (value: number | undefined) => void;
}> = ({ config, value, onCommit }) => {
  const offPosition = config.bound === "max" ? config.max : config.min;
  const [draft, setDraft] = useState(value ?? offPosition);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [syncedValue, setSyncedValue] = useState(value);
  if (syncedValue !== value) {
    setSyncedValue(value);
    setDraft(value ?? offPosition);
  }

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  const isOff = draft === offPosition;

  return (
    <label className="flex flex-col gap-1.5 font-sans">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium text-[var(--text-primary)]">{config.label}</span>
        <span
          className={cn(
            "text-xs font-mono tabular-nums",
            isOff ? "text-[var(--text-muted)]" : "text-[var(--accent-primary)] font-bold"
          )}
        >
          {isOff
            ? "Any"
            : `${config.bound === "max" ? "≤" : "≥"} ${draft}${
                config.unit === "%" ? "%" : ` ${config.unit}`
              }`}
        </span>
      </div>
      <input
        type="range"
        min={config.min}
        max={config.max}
        step={config.step}
        value={draft}
        onChange={(e) => {
          const next = Number(e.target.value);
          setDraft(next);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(
            () => onCommit(next === offPosition ? undefined : next),
            SLIDER_COMMIT_DELAY_MS
          );
        }}
        className="w-full cursor-pointer accent-[var(--accent-primary)]"
      />
      <span className="text-[11px] text-[var(--text-muted)] leading-tight">{config.hint}</span>
    </label>
  );
};

export interface FilterPanelProps {
  filters: QueryFilters;
  onCategoryChange?: (slug?: string) => void;
  onToggleTier: (tier: string) => void;
  onToggleTag: (tag: string) => void;
  onToggleAllergen: (allergen: string) => void;
  onSetZeroFlagsOnly: (val: boolean) => void;
  onSetMetricRange: (key: MetricKey, value: number | undefined) => void;
  onSetNearMe: (val: boolean) => void;
  onClearFilters: () => void;
  /** Inside the phone filter sheet: no card styling and no "Filters" label (the sheet has its own title). */
  inSheet?: boolean;
  hideCategoryFilter?: boolean;
  className?: string;
}

export const FilterPanel: React.FC<FilterPanelProps> = ({
  filters,
  onCategoryChange,
  onToggleTier,
  onToggleTag,
  onToggleAllergen,
  onSetZeroFlagsOnly,
  onSetMetricRange,
  onSetNearMe,
  onClearFilters,
  inSheet = false,
  hideCategoryFilter = false,
  className,
}) => {
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    category: true,
    metrics: true,
    near: true,
    tier: true,
    tags: true,
    allergens: false,
  });

  const toggleSection = (section: string) => {
    setOpenSections((prev) => ({ ...prev, [section]: !prev[section] }));
  };

  const hasActiveFilters =
    (!hideCategoryFilter && Boolean(filters.categorySlug)) ||
    Boolean(filters.proteinTiers?.length) ||
    Boolean(filters.dietaryTags?.length) ||
    Boolean(filters.excludeAllergens?.length) ||
    Boolean(filters.zeroFlagsOnly) ||
    Boolean(filters.nearMe) ||
    METRIC_RANGES.some((r) => filters[r.key] !== undefined);

  const { pincode } = usePincode();

  return (
    <div
      className={cn(
        "flex flex-col gap-5 select-none font-sans",
        !inSheet &&
          "p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-sm)]",
        className
      )}
    >
      {/* Header (in the sheet only shown when there is something to reset) */}
      <div
        className={
          inSheet && !hasActiveFilters
            ? "hidden"
            : "flex items-center justify-between pb-3.5 border-b border-[var(--border-hairline)]"
        }
      >
        <div className="flex items-center gap-2">
          {!inSheet && (
            <span className="text-xs uppercase tracking-wider text-[var(--text-muted)] font-semibold">
              Filters
            </span>
          )}
          {hasActiveFilters && (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--accent-primary)] text-[var(--accent-on-primary)]">
              Active
            </span>
          )}
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="text-xs font-semibold text-[var(--accent-primary)] hover:underline transition-colors cursor-pointer"
          >
            Reset
          </button>
        )}
      </div>

      {/* Zero Red Flags Only Toggle */}
      <div className="flex items-center justify-between p-3.5 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)]">
        <div className="flex flex-col">
          <span className="text-xs font-semibold text-[var(--text-primary)] tracking-tight">
            Zero Red Flags Only
          </span>
          <span className="text-[11px] text-[var(--text-secondary)] mt-0.5">
            Hide maltitol, spiking, palm oil
          </span>
        </div>
        <label className="relative inline-flex items-center cursor-pointer">
          <input
            type="checkbox"
            className="sr-only peer"
            checked={Boolean(filters.zeroFlagsOnly)}
            onChange={(e) => onSetZeroFlagsOnly(e.target.checked)}
            aria-label="Toggle Zero Red Flags Only"
          />
          <div className="w-10 h-5.5 bg-[var(--border-strong)] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-4.5 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-[var(--accent-primary)]" />
        </label>
      </div>

      {/* Protein Metrics Section */}
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={() => toggleSection("metrics")}
          className="flex items-center justify-between text-xs uppercase tracking-wider font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <span>Protein Metrics</span>
          <span className="text-[var(--text-muted)]">{openSections.metrics ? "−" : "+"}</span>
        </button>

        {openSections.metrics && (
          <div className="flex flex-col gap-4 pt-0.5">
            {METRIC_RANGES.map((range) => (
              <MetricSlider
                key={range.key}
                config={range}
                value={filters[range.key]}
                onCommit={(value) => onSetMetricRange(range.key, value)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Quick Delivery Near Me Section */}
      <div className="flex flex-col gap-3 pt-3 border-t border-[var(--border-hairline)]">
        <button
          type="button"
          onClick={() => toggleSection("near")}
          className="flex items-center justify-between text-xs uppercase tracking-wider font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <span>Quick Delivery Near Me</span>
          <span className="text-[var(--text-muted)]">{openSections.near ? "−" : "+"}</span>
        </button>

        {openSections.near && (
          <div className="flex flex-col gap-3 pt-0.5">
            <PincodeInput />
            <label
              className={cn(
                "flex items-start gap-2.5 text-xs select-none",
                pincode ? "cursor-pointer" : "opacity-55 cursor-not-allowed"
              )}
            >
              <input
                type="checkbox"
                checked={Boolean(filters.nearMe)}
                disabled={!pincode}
                onChange={(e) => onSetNearMe(e.target.checked)}
                className="mt-0.5 rounded border-[var(--border-strong)] cursor-pointer accent-[var(--accent-primary)]"
              />
              <div className="flex flex-col">
                <span className="font-medium text-[var(--text-primary)]">
                  Only products reported on Blinkit / Zepto / Instamart near me
                </span>
                <span className="text-[11px] text-[var(--text-muted)] leading-tight mt-0.5">
                  Based on shopper reports from your area in the last 30 days
                </span>
              </div>
            </label>
          </div>
        )}
      </div>

      {/* Category Section */}
      {!hideCategoryFilter && (
        <div className="flex flex-col gap-2.5 pt-3 border-t border-[var(--border-hairline)]">
          <button
            type="button"
            onClick={() => toggleSection("category")}
            className="flex items-center justify-between text-xs uppercase tracking-wider font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <span>Category</span>
            <span className="text-[var(--text-muted)]">{openSections.category ? "−" : "+"}</span>
          </button>

          {openSections.category && (
            <div className="flex flex-col gap-0.5 pt-0.5">
              <button
                type="button"
                onClick={() => onCategoryChange?.(undefined)}
                className={cn(
                  "flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-colors text-left cursor-pointer",
                  !filters.categorySlug
                    ? "bg-[var(--accent-tint)] text-[var(--accent-primary)] font-semibold"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]"
                )}
              >
                <span>All Categories</span>
              </button>

              {CATEGORIES.map((cat) => {
                const isSelected = filters.categorySlug === cat.slug;
                return (
                  <button
                    key={cat.slug}
                    type="button"
                    onClick={() => onCategoryChange?.(cat.slug)}
                    className={cn(
                      "flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-colors text-left cursor-pointer",
                      isSelected
                        ? "bg-[var(--accent-tint)] text-[var(--accent-primary)] font-semibold"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]"
                    )}
                  >
                    <span>{cat.name}</span>
                    {isSelected && <span className="text-[var(--accent-primary)] text-xs">●</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Protein Quality Tier Section */}
      <div className="flex flex-col gap-2.5 pt-3 border-t border-[var(--border-hairline)]">
        <button
          type="button"
          onClick={() => toggleSection("tier")}
          className="flex items-center justify-between text-xs uppercase tracking-wider font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <span>Protein Quality Tier</span>
          <span className="text-[var(--text-muted)]">{openSections.tier ? "−" : "+"}</span>
        </button>

        {openSections.tier && (
          <div className="flex flex-col gap-2.5 pt-0.5">
            {Object.entries(PROTEIN_TIERS).map(([tierKey, config]) => {
              const isChecked = filters.proteinTiers?.includes(tierKey) || false;
              const isTier1 = tierKey === "Tier 1";

              return (
                <label
                  key={tierKey}
                  className="flex items-start gap-2.5 text-xs cursor-pointer group select-none"
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => onToggleTier(tierKey)}
                    className="mt-0.5 rounded border-[var(--border-strong)] cursor-pointer accent-[var(--accent-primary)]"
                  />
                  <div className="flex flex-col">
                    <span
                      className={cn(
                        "transition-colors",
                        isChecked
                          ? "text-[var(--text-primary)] font-semibold"
                          : "text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]"
                      )}
                    >
                      {config.badgeLabel}
                      {isTier1 && (
                        <span className="text-[var(--accent-primary)] ml-1.5 text-[10px] font-semibold">
                          ★ Elite
                        </span>
                      )}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)] leading-tight">
                      {config.summary}
                    </span>
                  </div>
                </label>
              );
            })}
          </div>
        )}
      </div>

      {/* Dietary Preferences Section */}
      <div className="flex flex-col gap-2.5 pt-3 border-t border-[var(--border-hairline)]">
        <button
          type="button"
          onClick={() => toggleSection("tags")}
          className="flex items-center justify-between text-xs uppercase tracking-wider font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <span>Dietary Profile</span>
          <span className="text-[var(--text-muted)]">{openSections.tags ? "−" : "+"}</span>
        </button>

        {openSections.tags && (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {DIETARY_TAGS_LIST.map((tag) => {
              const isSelected =
                filters.dietaryTags?.some((t) => t.toLowerCase() === tag.value.toLowerCase()) ||
                false;
              return (
                <button
                  key={tag.value}
                  type="button"
                  onClick={() => onToggleTag(tag.value)}
                  className={cn(
                    "px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer border",
                    isSelected
                      ? "bg-[var(--accent-primary)] text-[var(--accent-on-primary)] border-[var(--accent-primary)] font-semibold"
                      : "bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  )}
                >
                  {tag.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Allergen Exclusions Section */}
      <div className="flex flex-col gap-2.5 pt-3 border-t border-[var(--border-hairline)]">
        <button
          type="button"
          onClick={() => toggleSection("allergens")}
          className="flex items-center justify-between text-xs uppercase tracking-wider font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <span>Exclude Allergens</span>
          <span className="text-[var(--text-muted)]">{openSections.allergens ? "−" : "+"}</span>
        </button>

        {openSections.allergens && (
          <div className="flex flex-col gap-2 pt-0.5">
            <span className="text-[11px] text-[var(--text-muted)] leading-snug">
              Hides products declaring these allergens (or missing allergen data). Always check the
              pack.
            </span>
            {ALLERGENS_LIST.map((allergen) => {
              const isExcluded =
                filters.excludeAllergens?.some(
                  (a) => a.toLowerCase() === allergen.value.toLowerCase()
                ) || false;
              return (
                <label
                  key={allergen.value}
                  className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer select-none"
                >
                  <input
                    type="checkbox"
                    checked={isExcluded}
                    onChange={() => onToggleAllergen(allergen.value)}
                    className="rounded border-[var(--border-strong)] accent-[var(--danger-text)]"
                  />
                  <span
                    className={
                      isExcluded ? "text-[var(--danger-text)] font-semibold" : undefined
                    }
                  >
                    Exclude {allergen.label}
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
