"use client";

import React, { useState, useEffect } from "react";
import { FilterPanel } from "@/components/search/FilterPanel";
import { SortDropdown } from "@/components/search/SortDropdown";
import { ProductCard } from "@/components/product/ProductCard";
import { useFilters } from "@/hooks/useFilters";
import { usePincode } from "@/hooks/usePincode";
import { METRIC_RANGES } from "@/lib/metrics";
import { getProducts } from "@/lib/catalogClient";
import { ProductWithVariants } from "@/types/product";
import { CATEGORIES } from "@/lib/constants";
import { SITE_NAME } from "@/lib/site";

export function ExploreClient({ initialProducts }: { initialProducts: ProductWithVariants[] }) {
  const {
    filters,
    setCategory,
    toggleTier,
    toggleTag,
    toggleAllergen,
    setZeroFlagsOnly,
    setSortBy,
    setMetricRange,
    setNearMe,
    clearFilters,
  } = useFilters();
  const { pincode } = usePincode();

  const [products, setProducts] = useState<ProductWithVariants[]>(initialProducts);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  useEffect(() => {
    let isMounted = true;

    getProducts({ ...filters, pincode })
      .then((data) => {
        if (isMounted) {
          setProducts(data);
          setLoading(false);
          setLoadFailed(false);
        }
      })
      .catch(() => {
        if (isMounted) {
          setLoading(false);
          setLoadFailed(true);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [filters, pincode]);

  const activeCategory = CATEGORIES.find((c) => c.slug === filters.categorySlug);

  const activeFiltersCount =
    (filters.categorySlug ? 1 : 0) +
    (filters.proteinTiers?.length || 0) +
    (filters.dietaryTags?.length || 0) +
    (filters.excludeAllergens?.length || 0) +
    (filters.zeroFlagsOnly ? 1 : 0) +
    (filters.nearMe ? 1 : 0) +
    METRIC_RANGES.filter((r) => filters[r.key] !== undefined).length;

  const isDefaultView =
    activeFiltersCount === 0 && !filters.searchQuery && filters.sortBy === "featured";

  return (
    <div className="container max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 flex flex-col gap-8 font-sans">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-[var(--border-hairline)] pb-6">
        <div className="flex items-center gap-2 text-xs tracking-wider text-[var(--accent-primary)] uppercase font-semibold">
          <span>{SITE_NAME}</span>
          <span className="text-[var(--text-muted)]">/</span>
          <span>Label-Based Comparison</span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="font-heading text-3xl sm:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight">
              {activeCategory ? activeCategory.name : "All Protein Products"}
            </h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1.5 leading-relaxed">
              {activeCategory
                ? activeCategory.description
                : "Compare by true ₹/g protein cost, protein density, and label red flags. Data comes from product labels and live store listings."}
            </p>
          </div>

          {/* Filters (below lg) and Sort share one row on every screen size */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileFilterOpen(true)}
              className="lg:hidden shrink-0 flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] select-none shadow-[var(--shadow-soft-sm)] cursor-pointer"
            >
              <span>⚙️ Filters</span>
              {activeFiltersCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[var(--accent-primary)] text-[var(--accent-on-primary)] font-mono tabular-nums text-[10px] font-bold">
                  {activeFiltersCount}
                </span>
              )}
            </button>

            <SortDropdown currentSort={filters.sortBy} onSortChange={setSortBy} />
          </div>
        </div>
      </div>

      {/* Main Grid & Sidebar Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start min-h-[80vh]">
        <aside className="hidden lg:block lg:col-span-3 sticky top-28 max-h-[calc(100vh-8rem)] overflow-y-auto pr-1 custom-scrollbar overscroll-contain">
          <FilterPanel
            filters={filters}
            onCategoryChange={setCategory}
            onToggleTier={toggleTier}
            onToggleTag={toggleTag}
            onToggleAllergen={toggleAllergen}
            onSetZeroFlagsOnly={setZeroFlagsOnly}
            onSetMetricRange={setMetricRange}
            onSetNearMe={setNearMe}
            onClearFilters={clearFilters}
          />
        </aside>

        <div className="lg:col-span-9 flex flex-col gap-6 min-h-[75vh]">
          {/* Results Status Bar */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="text-xs uppercase tracking-wider font-semibold text-[var(--text-muted)]">
                Catalog
              </span>
              <span className="text-xs font-semibold text-[var(--text-primary)] px-2.5 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
                {loading ? (
                  "Loading…"
                ) : (
                  <>
                    <span className="font-mono tabular-nums">{products.length}</span> Products
                  </>
                )}
              </span>
            </div>

            {activeFiltersCount > 0 && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-semibold text-[var(--accent-primary)] hover:underline transition-colors cursor-pointer"
              >
                Reset All Filters
              </button>
            )}
          </div>

          {/* Active Filter Chips */}
          {activeFiltersCount > 0 && (
            <div className="flex flex-wrap items-center gap-2 select-none">
              {filters.categorySlug && (
                <button
                  type="button"
                  onClick={() => setCategory(undefined)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--accent-tint)] text-[var(--accent-primary)] border border-[var(--accent-border)] cursor-pointer"
                >
                  <span>Category: {activeCategory?.name || filters.categorySlug}</span>
                  <span>×</span>
                </button>
              )}

              {filters.zeroFlagsOnly && (
                <button
                  type="button"
                  onClick={() => setZeroFlagsOnly(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--accent-primary)] text-[var(--accent-on-primary)] cursor-pointer"
                >
                  <span>Zero Red Flags</span>
                  <span>×</span>
                </button>
              )}

              {filters.nearMe && (
                <button
                  type="button"
                  onClick={() => setNearMe(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--accent-tint)] text-[var(--accent-primary)] border border-[var(--accent-border)] cursor-pointer"
                >
                  <span>10-Min Delivery Near Me</span>
                  <span>×</span>
                </button>
              )}

              {filters.proteinTiers?.map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => toggleTier(tier)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] cursor-pointer"
                >
                  <span>{tier}</span>
                  <span>×</span>
                </button>
              ))}

              {filters.dietaryTags?.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] cursor-pointer"
                >
                  <span>{tag}</span>
                  <span>×</span>
                </button>
              ))}

              {filters.excludeAllergens?.map((allergen) => (
                <button
                  key={allergen}
                  type="button"
                  onClick={() => toggleAllergen(allergen)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--danger-bg)] text-[var(--danger-text)] border border-[var(--danger-border)] cursor-pointer"
                >
                  <span>No {allergen}</span>
                  <span>×</span>
                </button>
              ))}

              {METRIC_RANGES.map((range) => {
                const val = filters[range.key];
                if (val === undefined) return null;
                return (
                  <button
                    key={range.key}
                    type="button"
                    onClick={() => setMetricRange(range.key, undefined)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--accent-tint)] text-[var(--accent-primary)] border border-[var(--accent-border)] cursor-pointer"
                  >
                    <span>
                      {range.label}:{" "}
                      <span className="font-mono tabular-nums">
                        {range.bound === "max" ? "≤" : "≥"} {val}
                        {range.unit === "%" ? "%" : ` ${range.unit}`}
                      </span>
                    </span>
                    <span>×</span>
                  </button>
                );
              })}
            </div>
          )}

          {loadFailed && (
            <p role="alert" className="text-xs text-[var(--danger-text)]">
              Couldn&apos;t load the full catalog. Please refresh the page.
            </p>
          )}

          {loading && !isDefaultView ? (
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-5">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div
                  key={i}
                  className="h-[340px] sm:h-[400px] rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] skeleton-shimmer"
                />
              ))}
            </div>
          ) : products.length === 0 && !loadFailed ? (
            <div className="flex flex-col items-center justify-center p-10 sm:p-14 text-center rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-sm)] gap-4">
              <span className="text-4xl" aria-hidden="true">
                🔍
              </span>
              <h3 className="font-heading text-lg sm:text-xl font-bold text-[var(--text-primary)] tracking-tight">
                No matching formulations found
              </h3>
              <p className="text-sm text-[var(--text-secondary)] max-w-md leading-relaxed">
                Try loosening your allergen exclusions, metric sliders, or tier filters to see more
                products.
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="mt-1 px-5 py-2.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-on-primary)] font-semibold text-xs transition-colors cursor-pointer"
              >
                Reset All Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-5 items-stretch animate-fade-in">
              {products.map((prod) => (
                <ProductCard key={prod.id} product={prod} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Bottom Filter Drawer */}
      {mobileFilterOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-slate-950/60 backdrop-blur-xs lg:hidden animate-fade-in">
          <div className="w-full max-h-[85vh] bg-[var(--bg-surface)] rounded-t-3xl border-t border-[var(--border-hairline)] p-5 overflow-y-auto flex flex-col gap-5 shadow-[var(--shadow-soft-xl)] animate-slide-up">
            <div className="flex flex-col items-center gap-3">
              <div className="w-12 h-1.5 rounded-full bg-[var(--border-strong)]" />
              <div className="w-full flex items-center justify-between pb-3 border-b border-[var(--border-hairline)]">
                <span className="font-heading text-sm font-bold text-[var(--text-primary)]">
                  Filters
                </span>
                <button
                  type="button"
                  onClick={() => setMobileFilterOpen(false)}
                  className="w-8 h-8 rounded-full bg-[var(--bg-surface-subtle)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-sm cursor-pointer"
                  aria-label="Close filters"
                >
                  ✕
                </button>
              </div>
            </div>

            <FilterPanel
              filters={filters}
              onCategoryChange={(slug) => {
                setCategory(slug);
                setMobileFilterOpen(false);
              }}
              onToggleTier={toggleTier}
              onToggleTag={toggleTag}
              onToggleAllergen={toggleAllergen}
              onSetZeroFlagsOnly={setZeroFlagsOnly}
              onSetMetricRange={setMetricRange}
              onSetNearMe={setNearMe}
              onClearFilters={clearFilters}
              inSheet
            />

            {/* -bottom-5/-mx-5/-mb-5 cancel the sheet's p-5 so nothing scrolls visibly underneath the button */}
            <div className="sticky -bottom-5 -mx-5 -mb-5 px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] bg-[var(--bg-surface)] border-t border-[var(--border-hairline)]">
              <button
                type="button"
                className="w-full py-3 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-on-primary)] font-semibold text-sm transition-colors cursor-pointer"
                onClick={() => setMobileFilterOpen(false)}
              >
                View <span className="font-mono tabular-nums">{products.length}</span> Products
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
