"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCart } from "@/context/CartContext";
import { compareHref, compareKey, MAX_COMPARE } from "@/lib/compare";

/**
 * Phones only (below md): once the compare cart holds 2+ comparable items, a bar fixed to the bottom
 * of the screen links straight to the side-by-side compare page, so shoppers don't have to find the
 * small cart icon in the navbar. Hidden on /compare, on product pages (they have their own bar)
 * and while the cart drawer is open.
 * Uses the same compare keys as the cart drawer's "Compare N items" button.
 */
export const MobileCompareBar: React.FC = () => {
  const pathname = usePathname();
  const { items, itemCount, isCartOpen, openCart } = useCart();

  const compareKeys = items
    .flatMap((item) => (item.variant ? [compareKey(item.product, item.variant)] : []))
    .slice(0, MAX_COMPARE);

  // Product pages have their own sticky add-to-compare bar (ProductDetail) with an "Open Cart" button.
  if (
    compareKeys.length < 2 ||
    isCartOpen ||
    pathname.startsWith("/compare") ||
    pathname.startsWith("/product/")
  )
    return null;

  const countLabel =
    compareKeys.length === MAX_COMPARE && itemCount > MAX_COMPARE
      ? `first ${MAX_COMPARE}`
      : String(compareKeys.length);

  return (
    <>
      {/* Spacer so the fixed bar never covers the end of the page (footer links) */}
      <div className="md:hidden h-20" aria-hidden="true" />

      <div className="md:hidden fixed inset-x-0 bottom-0 z-40 px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] bg-[var(--glass-bg)] backdrop-blur-md border-t border-[var(--border-hairline)] shadow-[var(--shadow-soft-lg)] font-sans select-none">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openCart}
            aria-label={`View compare cart (${itemCount} items)`}
            className="shrink-0 h-11 px-3.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer touch-manipulation"
          >
            Cart ({itemCount})
          </button>
          <Link
            href={compareHref(compareKeys)}
            className="flex-1 h-11 flex items-center justify-center rounded-xl bg-[var(--accent-primary)] text-[var(--accent-on-primary)] text-sm font-semibold touch-manipulation"
          >
            Compare {countLabel} items →
          </Link>
        </div>
      </div>
    </>
  );
};
