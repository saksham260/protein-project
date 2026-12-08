"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { FilterPanel } from "@/components/search/FilterPanel";
import { SortDropdown } from "@/components/search/SortDropdown";
import { ProductCard } from "@/components/product/ProductCard";
import { Button } from "@/components/ui/Button";
import { useFilters } from "@/hooks/useFilters";
import { usePincode } from "@/hooks/usePincode";
import { METRIC_RANGES } from "@/lib/metrics";
import { getProducts } from "@/lib/catalogClient";
import { ProductWithVariants } from "@/types/product";
import { cn } from "@/lib/utils";

export interface CategoryClientProps {
  category: {
    name: string;
    slug: string;
    description: string;
    icon: string;
  };
  initialProducts: ProductWithVariants[];
}

export function CategoryClient({ category, initialProducts }: CategoryClientProps) {
  const {
    filters,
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

  const [filteredProducts, setFilteredProducts] = useState<ProductWithVariants[] | null>(null);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const activeFiltersCount = useMemo(() => {
    return (
      (filters.proteinTiers?.length || 0) +
      (filters.dietaryTags?.length || 0) +
      (filters.excludeAllergens?.length || 0) +
      (filters.zeroFlagsOnly ? 1 : 0) +
      (filters.nearMe ? 1 : 0) +
      METRIC_RANGES.filter((r) => filters[r.key] !== undefined).length
    );
  }, [filters]);

  const isDefaultView = activeFiltersCount === 0 && filters.sortBy === "featured";
  const products = (!isDefaultView && filteredProducts) || initialProducts;

  useEffect(() => {
    if (isDefaultView) return;
    let isMounted = true;

    getProducts({
      ...filters,
      pincode,
      categorySlug: category.slug,
    })
      .then((data) => {
        if (isMounted) {
          setFilteredProducts(data);
        }
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [filters, pincode, category.slug, isDefaultView]);

  const isVeganActive = Boolean(
    filters.dietaryTags?.some((t) => t.toLowerCase() === "vegan")
  );

  return (
    <div className="container max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 flex flex-col gap-6 font-sans">
      {/* Clean Sans Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-2 text-xs text-[var(--text-muted)]"
      >
        <Link href="/" className="hover:text-[var(--text-primary)] transition-colors">
          Home
        </Link>
        <span aria-hidden="true">/</span>
        <Link href="/explore" className="hover:text-[var(--text-primary)] transition-colors">
          Categories
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-[var(--text-primary)] font-semibold">{category.name}</span>
      </nav>

      {/* Category Studio Header */}
      <div className="flex flex-col gap-3 p-5 sm:p-7 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-sm)]">
        <div className="flex items-center gap-4">
          <span className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] flex items-center justify-center text-2xl sm:text-3xl shrink-0">
            {category.icon}
          </span>
          <div className="flex flex-col">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
              Form Factor Category
            </span>
            <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight mt-0.5">
              {category.name}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 max-w-2xl">
              {category.description}
            </p>
          </div>
        </div>
      </div>

      {/* Layout Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start min-h-[80vh]">
        <aside className="hidden lg:block lg:col-span-3 sticky top-28 max-h-[calc(100vh-8rem)] overflow-y-auto pr-1 custom-scrollbar overscroll-contain">
          <FilterPanel
            filters={filters}
            hideCategoryFilter
            onToggleTier={toggleTier}
            onToggleTag={toggleTag}
            onToggleAllergen={toggleAllergen}
            onSetZeroFlagsOnly={setZeroFlagsOnly}
            onSetMetricRange={setMetricRange}
            onSetNearMe={setNearMe}
            onClearFilters={clearFilters}
          />
        </aside>

        {/* Results Area */}
        <div className="lg:col-span-9 flex flex-col gap-6 min-h-[75vh]">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-2.5">
              <span className="text-xs uppercase tracking-wider font-semibold text-[var(--text-muted)]">
                Showing
              </span>
              <span className="text-xs font-semibold text-[var(--text-primary)] px-2.5 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
                <span className="font-mono tabular-nums">{products.length}</span> Products
              </span>
              <button
                type="button"
                onClick={() => toggleTag("vegan")}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer select-none border",
                  isVeganActive
                    ? "bg-[var(--accent-primary)] text-[var(--accent-on-primary)] border-[var(--accent-primary)]"
                    : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
                )}
                title="Toggle Vegan products only"
              >
                <span aria-hidden="true">🌱</span>
                <span>Vegan</span>
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileFilterOpen(true)}
                className="lg:hidden flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] select-none shadow-[var(--shadow-soft-sm)] cursor-pointer"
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

          {products.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-14 text-center rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-sm)] gap-3">
              <span className="text-4xl" aria-hidden="true">
                🔍
              </span>
              <h3 className="font-heading text-lg font-bold text-[var(--text-primary)] tracking-tight">
                No products match these filters
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Try unchecking some filter criteria or clearing them.
              </p>
              <Button onClick={clearFilters} variant="primary" size="sm">
                Clear Filters
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5 animate-fade-in">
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
                  {category.name} Filters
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
              hideCategoryFilter
              onToggleTier={toggleTier}
              onToggleTag={toggleTag}
              onToggleAllergen={toggleAllergen}
              onSetZeroFlagsOnly={setZeroFlagsOnly}
              onSetMetricRange={setMetricRange}
              onSetNearMe={setNearMe}
              onClearFilters={clearFilters}
              className="border-0 p-0 bg-transparent shadow-none"
            />

            <div className="sticky bottom-0 pt-3 bg-[var(--bg-surface)] border-t border-[var(--border-hairline)]">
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
