"use client";

import React, { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import { logOutboundClick } from "@/lib/activity";
import { compareHref, compareKey, MAX_COMPARE } from "@/lib/compare";
import { PLATFORM_INFO } from "@/lib/constants";
import { StoreLogo } from "@/components/product/StoreLogo";
import { resolveVariantStorePrices } from "@/lib/redirect";
import { brandStoreMrpText } from "@/lib/uncheckedStores";
import { cn, splitProductName } from "@/lib/utils";
import { useLivePriceRefresh, useLocationPrices } from "@/hooks/useLocationPrices";
import { PincodeInput } from "@/components/location/PincodeInput";

export const CartDrawer: React.FC = () => {
  const { items, itemCount, isCartOpen, closeCart, removeItem, clearCart } = useCart();
  const { getForVariant, getAmazonOverride } = useLocationPrices();
  const cartVariantIds = items.map((entry) => entry.variantId);
  const { isRefreshing } = useLivePriceRefresh(cartVariantIds, isCartOpen && itemCount > 0);
  const compareKeys = items
    .flatMap((item) => (item.variant ? [compareKey(item.product, item.variant)] : []))
    .slice(0, MAX_COMPARE);
  const drawerRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isCartOpen) return;
    const orig = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCart();
      if (e.key !== "Tab" || !drawerRef.current) return;
      const focusable = drawerRef.current.querySelectorAll<HTMLElement>(
        "a[href], button:not([disabled]), input:not([disabled])"
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = orig;
      window.removeEventListener("keydown", handleKeyDown);
      previousFocus?.focus();
    };
  }, [isCartOpen, closeCart]);

  if (!isCartOpen) return null;

  const itemSummaries = items.map((entry) => ({
    ...entry,
    priceSummary: resolveVariantStorePrices(entry.variant, getForVariant(entry.variantId), {
      brandName: entry.product.brand?.name,
      productName: entry.product.name,
      amazonOverride: getAmazonOverride(entry.variantId),
    }),
  }));

  const lowestCartTotal = itemSummaries.reduce(
    (sum, entry) => sum + (entry.variant ? entry.priceSummary.effectiveSellingPrice : 0),
    0
  );

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden select-none font-sans"
      aria-modal="true"
      role="dialog"
      aria-label="Your compare cart"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs transition-opacity cursor-pointer"
        onClick={closeCart}
      />

      {/* Drawer Container */}
      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div
          ref={drawerRef}
          className="w-screen max-w-md bg-[var(--bg-canvas)] border-l border-[var(--border-hairline)] shadow-[var(--shadow-soft-xl)] flex flex-col"
        >
          {/* Header */}
          <div className="p-5 border-b border-[var(--border-hairline)] flex items-center justify-between bg-[var(--bg-surface)]">
            <div className="flex items-center gap-2.5">
              <span
                className="w-8 h-8 rounded-xl bg-[var(--accent-tint)] border border-[var(--accent-border)] flex items-center justify-center text-sm"
                aria-hidden="true"
              >
                🛒
              </span>
              <div>
                <h2 className="font-heading text-base font-bold text-[var(--text-primary)] tracking-tight flex items-center gap-2">
                  Compare Cart
                  <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] font-mono tabular-nums border border-[var(--border-hairline)]">
                    {itemCount}
                  </span>
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Shortlisted products with live store links.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {itemCount > 0 && (
                <button
                  type="button"
                  onClick={clearCart}
                  className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--danger-text)] px-2 py-1 rounded transition-colors cursor-pointer"
                >
                  Clear
                </button>
              )}
              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeCart}
                className="w-8 h-8 rounded-xl bg-[var(--bg-surface-subtle)] hover:bg-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] flex items-center justify-center text-sm transition-colors cursor-pointer"
                aria-label="Close cart"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Body Content */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col gap-3.5">
            {itemCount === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 gap-4 text-[var(--text-secondary)]">
                <div
                  className="w-14 h-14 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-center text-2xl shadow-[var(--shadow-soft-sm)]"
                  aria-hidden="true"
                >
                  🏷️
                </div>
                <div className="flex flex-col gap-1">
                  <h3 className="font-heading text-base font-bold text-[var(--text-primary)]">
                    Your compare cart is empty
                  </h3>
                  <p className="text-xs max-w-xs leading-relaxed text-[var(--text-secondary)]">
                    Tap Add to Compare Cart on any product to shortlist it, compare nutrition side by
                    side, and check live store prices.
                  </p>
                </div>
                <Link
                  href="/explore"
                  onClick={closeCart}
                  className="mt-1 px-5 py-2.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-on-primary)] text-xs font-semibold tracking-tight transition-colors shadow-[var(--shadow-soft-sm)] inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>Explore Catalog</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </div>
            ) : (
              <>
                <div className="p-3.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-sm)] flex flex-col gap-2">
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

                {itemSummaries.map(
                  ({ key, productId, variantId, product, variant, priceSummary }) => {
                    const imageUrl = variant?.image_url || product.image_url;
                    const { baseName, packInfo } = splitProductName(
                      product.name,
                      variant?.variant_name
                    );
                    const bestPrice = variant ? priceSummary.effectiveSellingPrice : null;
                    const hasDiscount = Boolean(
                      variant && bestPrice !== null && bestPrice < variant.mrp_inr
                    );
                    const cheapestStore =
                      priceSummary.hasComparison && priceSummary.cheapestOffer
                        ? PLATFORM_INFO[priceSummary.cheapestOffer.platform].name
                        : null;

                    return (
                      <div
                        key={key}
                        className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] shadow-[var(--shadow-soft-sm)] transition-colors flex flex-col gap-3 relative"
                      >
                        {/* Top Row: Thumbnail + Title + Remove */}
                        <div className="flex items-start gap-3">
                          <div className="relative w-14 h-14 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] overflow-hidden shrink-0 flex items-center justify-center p-1.5">
                            {imageUrl ? (
                              <Image
                                src={imageUrl}
                                alt={product.name}
                                fill
                                className="object-contain p-1"
                                sizes="56px"
                              />
                            ) : (
                              <span className="text-xl select-none" aria-hidden="true">
                                {product.category?.icon || "⚡"}
                              </span>
                            )}
                          </div>

                          <div className="flex-1 min-w-0 pr-6">
                            <span className="text-[10px] uppercase font-semibold tracking-wider text-[var(--text-muted)]">
                              {product.brand?.name || "Brand"}
                            </span>
                            <Link
                              href={`/product/${product.slug}`}
                              onClick={closeCart}
                              className="block font-heading font-bold text-[var(--text-primary)] text-sm hover:text-[var(--accent-primary)] transition-colors leading-snug"
                            >
                              <span className="line-clamp-2">{baseName}</span>
                              {/* Flavour + size (e.g. "Chocolate 1kg Jar") so similar items in the cart can be told apart */}
                              {(variant?.variant_name || packInfo) && (
                                <span className="block text-xs font-sans font-medium text-[var(--text-secondary)] mt-0.5 line-clamp-1">
                                  {variant?.variant_name || packInfo}
                                </span>
                              )}
                            </Link>

                            {bestPrice !== null && (
                              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                <span className="font-mono tabular-nums text-sm font-bold text-[var(--accent-primary)]">
                                  ₹{bestPrice.toLocaleString("en-IN")}
                                </span>
                                {hasDiscount && variant && (
                                  <s className="font-mono tabular-nums text-[11px] text-[var(--text-muted)]">
                                    MRP ₹{variant.mrp_inr.toLocaleString("en-IN")}
                                  </s>
                                )}
                                {!hasDiscount && priceSummary.lowestPrice === null && (
                                  <span className="text-[11px] text-[var(--text-muted)]">MRP</span>
                                )}
                                {cheapestStore && (
                                  <span
                                    suppressHydrationWarning
                                    className="px-1.5 py-0.5 rounded-md bg-[var(--accent-tint)] border border-[var(--accent-border)] text-[10px] font-semibold text-[var(--accent-primary)]"
                                  >
                                    Cheapest · {cheapestStore}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => removeItem(productId, variantId)}
                            className="absolute top-3 right-3 text-[var(--text-muted)] hover:text-[var(--danger-text)] p-1 rounded-md transition-colors cursor-pointer"
                            aria-label={`Remove ${product.name} from cart`}
                          >
                            ✕
                          </button>
                        </div>

                        {/* Buy Links Row */}
                        <div className="flex flex-col gap-1.5 pt-2.5 border-t border-[var(--border-hairline)]">
                          <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">
                            Store Options
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {priceSummary.offers.map((offer) => {
                              const storeName = PLATFORM_INFO[offer.platform]?.name || offer.platformName;
                              const isOutOfStock = offer.inStock === false;
                              const mrpText = brandStoreMrpText(offer, variant?.mrp_inr);

                              return (
                                <a
                                  key={offer.platform}
                                  href={offer.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  suppressHydrationWarning
                                  onClick={() =>
                                    void logOutboundClick({
                                      productId,
                                      variantId,
                                      platform: offer.platform,
                                    })
                                  }
                                  className={cn(
                                    "inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors",
                                    offer.isCheapest
                                      ? "bg-[var(--accent-primary)] text-[var(--accent-on-primary)] border-[var(--accent-primary)] font-semibold hover:bg-[var(--accent-primary-hover)]"
                                      : isOutOfStock
                                      ? "bg-[var(--bg-surface-subtle)] border-dashed border-[var(--border-hairline)] text-[var(--text-muted)] opacity-80 hover:opacity-100"
                                      : "bg-[var(--bg-surface-subtle)] border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                                  )}
                                >
                                  <StoreLogo
                                    platform={offer.platform}
                                    size={14}
                                    className="rounded-[3px]"
                                    fallbackClassName="text-xs"
                                  />
                                  <span>{storeName}</span>
                                  {isOutOfStock ? (
                                    <span className="text-[11px] text-[var(--danger-text)]">
                                      (Out of stock)
                                    </span>
                                  ) : (
                                    <>
                                      {mrpText && (
                                        <span className="font-mono tabular-nums text-[11px] text-[var(--text-secondary)]">
                                          {mrpText}
                                        </span>
                                      )}
                                      {offer.price !== null && (
                                        <span className="font-mono tabular-nums font-bold">
                                          ₹{offer.price.toLocaleString("en-IN")}
                                        </span>
                                      )}
                                      {offer.deliveryEta && (
                                        <span className="font-mono tabular-nums text-[10px] opacity-85">
                                          · {offer.deliveryEta}
                                        </span>
                                      )}
                                    </>
                                  )}
                                  <span className="text-[10px]" aria-hidden="true">
                                    ↗
                                  </span>
                                </a>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  }
                )}
              </>
            )}
          </div>

          {/* Drawer Footer */}
          {itemCount > 0 && (
            <div className="p-4 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] flex flex-col gap-2.5">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>Items in Cart</span>
                <span className="font-mono tabular-nums text-[var(--text-primary)] font-semibold">
                  {itemCount}
                </span>
              </div>
              {lowestCartTotal > 0 && (
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>Lowest Known Total</span>
                  <span
                    suppressHydrationWarning
                    className="font-mono tabular-nums text-[var(--accent-primary)] font-extrabold text-sm"
                  >
                    ₹{lowestCartTotal.toLocaleString("en-IN")}
                  </span>
                </div>
              )}
              {compareKeys.length >= 2 && (
                <Link
                  href={compareHref(compareKeys)}
                  onClick={closeCart}
                  className="w-full py-2.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-on-primary)] text-xs font-semibold text-center transition-colors"
                >
                  Compare{" "}
                  {compareKeys.length === MAX_COMPARE && itemCount > MAX_COMPARE
                    ? `first ${MAX_COMPARE}`
                    : compareKeys.length}{" "}
                  items side-by-side →
                </Link>
              )}
              <p className="text-[11px] text-[var(--text-muted)] text-center">
                Listed item selling prices shown. Check the store before buying.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
