"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ProductCard } from "@/components/product/ProductCard";
import { useAuth } from "@/context/AuthContext";
import { getRecentActivity, recentProducts, type RecentProduct } from "@/lib/activity";
import { fetchCatalog } from "@/lib/catalogClient";
import type { ProductWithVariants } from "@/types/product";

const cacheKey = (userId: string) => `suggested:v1:${userId}`;

function readCache(userId: string): RecentProduct[] | null {
  try {
    const raw = localStorage.getItem(cacheKey(userId));
    return raw ? (JSON.parse(raw) as RecentProduct[]) : null;
  } catch {
    return null;
  }
}

function writeCache(userId: string, items: RecentProduct[]) {
  try {
    localStorage.setItem(cacheKey(userId), JSON.stringify(items));
  } catch {
    // storage blocked: the section simply loads fresh each time
  }
}

export const SuggestedForYou: React.FC = () => {
  const { user, isReady } = useAuth();
  const userId = user?.id;
  const [loaded, setLoaded] = useState<{ userId: string; recent: RecentProduct[] } | null>(null);
  const [products, setProducts] = useState<ProductWithVariants[] | null>(null);

  const cached = useMemo(() => (userId ? readCache(userId) : null), [userId]);

  useEffect(() => {
    if (!userId) return;
    let isMounted = true;
    getRecentActivity(userId).then((rows) => {
      if (!isMounted) return;
      const recent = recentProducts(rows);
      writeCache(userId, recent);
      setLoaded({ userId, recent });
    });
    fetchCatalog()
      .then((catalog) => {
        if (isMounted) setProducts(catalog);
      })
      .catch(() => {
        if (isMounted) setProducts([]);
      });
    return () => {
      isMounted = false;
    };
  }, [userId]);

  const recent = loaded && loaded.userId === userId ? loaded.recent : cached;

  const items = useMemo(() => {
    if (!recent || !products) return null;
    const byId = new Map(products.map((p) => [p.id, p]));
    return recent.flatMap((r) => {
      const product = byId.get(r.productId);
      return product ? [{ product, wentToBuy: r.wentToBuy }] : [];
    });
  }, [recent, products]);

  if (!isReady || !user) return null;

  return (
    <section className="flex flex-col gap-4 sm:gap-6 pt-1">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
        <div>
          <span className="text-xs font-sans font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
            Picked up where you left off
          </span>
          <h2 className="font-heading text-xl sm:text-2xl font-extrabold text-[var(--text-primary)] mt-0.5 tracking-tight">
            Suggested for You
          </h2>
        </div>
        <Link
          href="/explore"
          className="text-xs font-sans font-semibold text-[var(--accent-primary)] hover:underline transition-colors flex items-center gap-1 self-start sm:self-auto"
        >
          <span>Explore Full Catalog</span>
          <span aria-hidden="true">→</span>
        </Link>
      </div>

      {items === null ? (
        <div
          className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5 items-stretch"
          aria-hidden="true"
        >
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-72 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] skeleton-shimmer"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center text-center gap-3 p-8 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-sm)]">
          <p className="text-sm text-[var(--text-secondary)] max-w-md font-sans">
            Nothing here yet. Open a few products and the ones you look at, or click through to buy,
            will show up here.
          </p>
          <Link
            href="/explore"
            className="text-xs font-sans font-semibold text-[var(--accent-primary)] hover:underline"
          >
            Browse products →
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5 items-stretch">
          {items.map(({ product, wentToBuy }) => (
            <div key={`suggested-${product.id}`} className="relative h-full">
              {wentToBuy && (
                <span className="absolute bottom-[132px] left-5 z-20 px-2 py-0.5 rounded-md bg-[var(--accent-primary)] text-[var(--accent-on-primary)] text-[10px] font-sans font-semibold shadow-xs pointer-events-none">
                  Went to buy
                </span>
              )}
              <ProductCard product={product} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
