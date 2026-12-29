"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ImageWithFallback } from "@/components/ui/ImageWithFallback";
import { useCart } from "@/context/CartContext";
import { fetchCatalog } from "@/lib/catalogClient";
import { logOutboundClick } from "@/lib/activity";
import { PLATFORM_INFO } from "@/lib/constants";
import { StoreLogo } from "@/components/product/StoreLogo";
import {
  bestColumns,
  compareHref,
  compareKey,
  COMPARE_ROWS,
  findCompareItems,
  MAX_COMPARE,
  parseCompareKeys,
} from "@/lib/compare";
import { resolveVariantStorePrices } from "@/lib/redirect";
import { brandStoreMrpText } from "@/lib/uncheckedStores";
import { cn, formatPrice, splitProductName } from "@/lib/utils";
import { useLivePriceRefresh, useLocationPrices } from "@/hooks/useLocationPrices";
import { PincodeInput } from "@/components/location/PincodeInput";
import type { ProductWithVariants } from "@/types/product";

export function CompareClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const keysParam = searchParams.get("v");
  const keys = useMemo(() => parseCompareKeys(keysParam), [keysParam]);
  const { items: cartItems } = useCart();
  const { byVariant, amazonByVariant } = useLocationPrices();

  const [catalog, setCatalog] = useState<ProductWithVariants[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let isMounted = true;
    fetchCatalog()
      .then((products) => {
        if (isMounted) setCatalog(products);
      })
      .catch(() => {
        if (isMounted) setLoadFailed(true);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const items = useMemo(() => {
    if (!catalog) return [];
    return findCompareItems(catalog, keys).map((item) => ({
      ...item,
      priceSummary: resolveVariantStorePrices(item.variant, byVariant[item.variant.id] ?? [], {
        brandName: item.product.brand?.name,
        productName: item.product.name,
        amazonOverride: amazonByVariant[item.variant.id] ?? null,
      }),
    }));
  }, [catalog, keys, byVariant, amazonByVariant]);

  const compareVariantIds = useMemo(() => items.map((item) => item.variant.id), [items]);
  const { isRefreshing } = useLivePriceRefresh(compareVariantIds, items.length > 0);

  const showKeys = (next: string[]) => {
    setCopied(false);
    router.replace(compareHref(next), { scroll: false });
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      // Clipboard blocked: the address bar still has the link.
    }
  };

  const cartSuggestions = cartItems.flatMap((item) => {
    if (!item.variant) return [];
    const key = compareKey(item.product, item.variant);
    return keys.includes(key)
      ? []
      : [{ key, label: `${item.product.brand?.name ?? ""} ${item.product.name}`.trim() }];
  });

  return (
    <div className="container max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 flex flex-col gap-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl md:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Compare Products
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
            Up to{" "}
            <span className="font-mono tabular-nums font-semibold">{MAX_COMPARE}</span> products side
            by side, from label data &amp; live store prices.
          </p>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={() => void copyLink()}
            className="self-start sm:self-auto px-4 py-2 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer shadow-[var(--shadow-soft-sm)]"
          >
            {copied ? "✓ Link copied" : "Copy link to share"}
          </button>
        )}
      </div>

      {items.length > 0 && (
        <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-sm)] max-w-md flex flex-col gap-2">
          <PincodeInput />
          {isRefreshing && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-primary)]">
              <span
                className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)] animate-pulse"
                aria-hidden="true"
              />
              <span>Checking live store prices…</span>
            </span>
          )}
        </div>
      )}

      {loadFailed && (
        <p role="alert" className="text-xs text-[var(--danger-text)]">
          Couldn&apos;t load the products. Please refresh the page.
        </p>
      )}

      {!catalog && !loadFailed && keys.length > 0 && (
        <div
          className="h-96 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] skeleton-shimmer"
          aria-hidden="true"
        />
      )}

      {catalog && items.length === 0 && (
        <div className="flex flex-col items-center text-center gap-3 p-10 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-sm)]">
          <h2 className="font-heading text-lg font-bold text-[var(--text-primary)]">
            Nothing to compare yet
          </h2>
          <p className="text-sm text-[var(--text-secondary)] max-w-md">
            Add a few products to your compare cart, then open Compare from the cart drawer or any
            product page.
          </p>
          <Link
            href="/explore"
            className="text-xs font-semibold text-[var(--accent-primary)] hover:underline"
          >
            Browse products →
          </Link>
        </div>
      )}

      {items.length > 2 && (
        <p className="md:hidden -mb-3 text-[11px] font-medium text-[var(--text-muted)]">
          Swipe the table sideways to see all {items.length} products →
        </p>
      )}

      {items.length > 0 && (
        <div
          tabIndex={0}
          role="region"
          aria-label="Product comparison table"
          className="overflow-x-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-soft-sm)]"
        >
          <table className="w-full md:min-w-[640px] border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] align-top bg-[var(--bg-surface-subtle)]/50">
                <th
                  scope="col"
                  className="hidden md:table-cell sticky left-0 z-10 bg-[var(--bg-surface)] border-r border-[var(--border-hairline)] p-3.5 text-left text-[var(--text-muted)] font-semibold w-40"
                >
                  <span className="sr-only">Detail</span>
                </th>
                {items.map(({ key, product, variant }) => {
                  const { baseName, packInfo } = splitProductName(
                    product.name,
                    variant.variant_name
                  );
                  const image = variant.image_url || product.image_url;
                  return (
                    <th key={key} scope="col" className="p-2.5 md:p-3.5 text-left font-normal min-w-[150px] md:min-w-[190px]">
                      <div className="flex flex-col gap-2">
                        <div className="relative w-16 h-16 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] overflow-hidden flex items-center justify-center p-1.5">
                          {image ? (
                            <ImageWithFallback
                              src={image}
                              alt=""
                              fill
                              sizes="64px"
                              className="object-contain p-1"
                              fallback={<span aria-hidden="true">{product.category?.icon}</span>}
                            />
                          ) : (
                            <span className="text-2xl select-none" aria-hidden="true">
                              {product.category?.icon || "⚡"}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] uppercase font-semibold tracking-wider text-[var(--text-muted)]">
                          {product.brand?.name}
                        </span>
                        <Link
                          href={`/product/${product.slug}`}
                          className="font-heading text-sm font-bold text-[var(--text-primary)] hover:text-[var(--accent-primary)] leading-snug transition-colors"
                        >
                          {baseName}
                        </Link>
                        <span className="text-xs text-[var(--text-secondary)]">
                          {packInfo ?? variant.variant_name}
                        </span>
                        <button
                          type="button"
                          onClick={() => showKeys(keys.filter((k) => k !== key))}
                          aria-label={`Remove ${product.name} from comparison`}
                          className="self-start text-xs font-medium text-[var(--text-muted)] hover:text-[var(--danger-text)] cursor-pointer transition-colors"
                        >
                          Remove
                        </button>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {COMPARE_ROWS.map((row) => {
                const best = bestColumns(row, items);
                const isNumericRow = row.kind === "number";

                return (
                  <React.Fragment key={row.label}>
                    {/* Phones: the row label sits on its own line above the values, so two products fit side by side */}
                    <tr className="md:hidden bg-[var(--bg-surface-subtle)]/50">
                      <th
                        scope="colgroup"
                        colSpan={items.length}
                        className="px-2.5 pt-2.5 pb-1 text-left text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                      >
                        <span className="sticky left-2.5 inline-block">{row.label}</span>
                      </th>
                    </tr>
                    <tr className="border-b border-[var(--border-hairline)] last:border-b-0 hover:bg-[var(--bg-surface-subtle)]/35 transition-colors">
                      <th
                        scope="row"
                        className="hidden md:table-cell sticky left-0 z-10 bg-[var(--bg-surface)] border-r border-[var(--border-hairline)] p-3.5 text-left font-medium text-[var(--text-secondary)]"
                      >
                        {row.label}
                      </th>
                      {items.map((item, column) => (
                        <td
                          key={item.key}
                          suppressHydrationWarning
                          className={cn(
                            "px-2.5 pt-1 pb-2.5 md:p-3.5",
                            isNumericRow ? "font-mono tabular-nums" : "font-sans",
                            best.has(column)
                              ? "text-[var(--accent-primary)] font-bold"
                              : "text-[var(--text-primary)]"
                          )}
                        >
                          {row.kind === "number" ? row.format(row.value(item)) : row.value(item)}
                          {row.kind === "number" && row.isAtMrp?.(item) && row.value(item) !== null && (
                            <span className="ml-1.5 font-sans text-[10px] font-medium text-[var(--text-muted)]">MRP</span>
                          )}
                          {best.has(column) && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[var(--accent-tint)] border border-[var(--accent-border)] font-sans text-[9px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
                              Best
                            </span>
                          )}
                        </td>
                      ))}
                    </tr>

                    {row.label === "Price" && (
                      <tr className="md:hidden bg-[var(--bg-surface-subtle)]/50">
                        <th
                          scope="colgroup"
                          colSpan={items.length}
                          className="px-2.5 pt-2.5 pb-1 text-left text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                        >
                          <span className="sticky left-2.5 inline-block">Where to buy</span>
                        </th>
                      </tr>
                    )}
                    {row.label === "Price" && (
                      <tr className="border-b border-[var(--border-hairline)] align-top">
                        <th
                          scope="row"
                          className="hidden md:table-cell sticky left-0 z-10 bg-[var(--bg-surface)] border-r border-[var(--border-hairline)] p-3.5 text-left font-medium text-[var(--text-secondary)]"
                        >
                          Where to buy
                        </th>
                        {items.map((item) => {
                          const offers = item.priceSummary?.offers ?? [];
                          return (
                            <td key={item.key} className="px-2.5 pt-1 pb-2.5 md:p-3.5">
                              <div className="flex flex-col gap-1.5">
                                {offers.map((offer) => {
                                  const isOutOfStock = offer.inStock === false;
                                  const shortName = PLATFORM_INFO[offer.platform].name;

                                  return (
                                    <a
                                      key={offer.platform}
                                      href={offer.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      suppressHydrationWarning
                                      onClick={() =>
                                        void logOutboundClick({
                                          productId: item.product.id,
                                          variantId: item.variant.id,
                                          platform: offer.platform,
                                        })
                                      }
                                      className={cn(
                                        "flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-colors",
                                        offer.isCheapest
                                          ? "bg-[var(--accent-primary)] text-[var(--accent-on-primary)] border-[var(--accent-primary)] font-semibold hover:bg-[var(--accent-primary-hover)]"
                                          : isOutOfStock
                                          ? "bg-[var(--bg-surface-subtle)]/60 border-dashed border-[var(--border-hairline)] text-[var(--text-muted)] opacity-80 hover:opacity-100"
                                          : "bg-[var(--bg-surface-subtle)] border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                                      )}
                                    >
                                      <span className="truncate flex items-center gap-1.5">
                                        <StoreLogo platform={offer.platform} size={16} className="rounded-[4px]" />
                                        <span className="truncate">{shortName}</span>
                                        {!isOutOfStock && offer.deliveryEta && (
                                          <span className="font-mono tabular-nums text-[10px] opacity-85 shrink-0">
                                            · {offer.deliveryEta}
                                          </span>
                                        )}
                                      </span>
                                      <span className="shrink-0 flex items-center gap-1">
                                        {isOutOfStock ? (
                                          <span className="text-[var(--danger-text)] text-[10px]">
                                            Out of stock
                                          </span>
                                        ) : offer.price !== null ? (
                                          <span className="font-mono tabular-nums font-bold">
                                            {formatPrice(offer.price)}
                                          </span>
                                        ) : (
                                          <span className="max-w-24 text-right text-[11px] leading-tight opacity-80">
                                            {brandStoreMrpText(offer, item.variant.mrp_inr) ?? "Check"}
                                          </span>
                                        )}
                                        <span className="text-[10px]" aria-hidden="true">
                                          ↗
                                        </span>
                                      </span>
                                    </a>
                                  );
                                })}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {items.length > 0 && items.length < MAX_COMPARE && cartSuggestions.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            Add from your cart:
          </span>
          <div className="flex flex-wrap gap-2">
            {cartSuggestions.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => showKeys([...keys, key])}
                className="px-3.5 py-1.5 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                + {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {items.length > 0 && (
        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
          &quot;Best&quot; marks the better number in that row, not a better product. Figures come
          from labels and known store selling prices (excluding platform handling/delivery fees),
          which can change.{" "}
          <Link
            href="/how-we-rate"
            className="font-semibold text-[var(--accent-primary)] hover:underline"
          >
            How we rate →
          </Link>
        </p>
      )}
    </div>
  );
}
