"use client";

import React, { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { SearchBar } from "@/components/search/SearchBar";
import { ProductCard } from "@/components/product/ProductCard";
import { Button } from "@/components/ui/Button";
import { getProducts } from "@/lib/catalogClient";
import { ProductWithVariants } from "@/types/product";
import { resetMobileZoom } from "@/lib/utils";

export function SearchClient() {
  const searchParams = useSearchParams();
  const queryParam = searchParams.get("q") || "";
  const hasQuery = queryParam.trim().length > 0;

  const [products, setProducts] = useState<ProductWithVariants[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (hasQuery) resetMobileZoom();
  }, [queryParam, hasQuery]);

  useEffect(() => {
    let isMounted = true;

    const timer = setTimeout(() => {
      setLoading(true);
      getProducts({ searchQuery: queryParam })
        .then((data) => {
          if (isMounted) {
            setProducts(data);
            setLoading(false);
            if (hasQuery) resetMobileZoom();
          }
        })
        .catch(() => {
          if (isMounted) {
            setLoading(false);
            if (hasQuery) resetMobileZoom();
          }
        });
    }, 0);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [queryParam, hasQuery]);

  return (
    <div
      className={
        hasQuery
          ? "container max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 py-6 md:py-8 flex flex-col gap-6 font-sans"
          : "container max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 py-8 sm:py-12 md:py-16 flex flex-col gap-8 sm:gap-10 font-sans"
      }
    >
      {!hasQuery && (
        <div className="flex flex-col items-center text-center gap-3">
          <span className="text-xs uppercase tracking-wider text-[var(--accent-primary)] font-semibold">
            Database Search
          </span>
          <h1 className="font-heading text-3xl sm:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Find Any Protein Product in India
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-lg leading-relaxed">
            Search by brand (e.g. MuscleBlaze, The Whole Truth, Amul), protein source, or
            ingredient.
          </p>

          <div className="w-full max-w-2xl mt-3">
            <SearchBar initialValue={queryParam} autoFocus />
          </div>
        </div>
      )}

      {/* Results Header */}
      <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3 text-xs">
        <div className="text-[var(--text-secondary)]">
          {queryParam ? (
            <span>
              Matches for &quot;
              <strong className="text-[var(--text-primary)] font-semibold">{queryParam}</strong>
              &quot;:
            </span>
          ) : (
            <span>Full catalog:</span>
          )}
        </div>
        <span className="font-semibold text-[var(--accent-primary)]">
          <span className="font-mono tabular-nums font-bold">{products.length}</span>{" "}
          {products.length === 1 ? "Product" : "Products"}
        </span>
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <div
              key={i}
              className="h-[340px] sm:h-[400px] rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] skeleton-shimmer"
            />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-14 text-center rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-sm)] gap-4">
          <span className="text-4xl" aria-hidden="true">
            🔎
          </span>
          <h3 className="font-heading text-xl font-bold text-[var(--text-primary)] tracking-tight">
            No matching products found
          </h3>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-sm">
            We couldn&apos;t find products matching &quot;{queryParam}&quot;. Try searching for
            &quot;whey&quot;, &quot;bar&quot;, or &quot;amul&quot;.
          </p>
          <Button href="/explore" variant="primary" size="sm">
            Browse All Products
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5 items-stretch animate-fade-in">
          {products.map((prod) => (
            <ProductCard key={prod.id} product={prod} />
          ))}
        </div>
      )}
    </div>
  );
}
