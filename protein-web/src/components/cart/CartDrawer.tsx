"use client";

import React, { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import { logOutboundClick } from "@/lib/activity";
import { compareHref, compareKey, MAX_COMPARE } from "@/lib/compare";
import { buildRedirectUrl, getPriceDisplay, isPriceFresh, withAffiliateTag } from "@/lib/redirect";
import { Platform } from "@/types/product";
import { splitProductName } from "@/lib/utils";

const PLATFORM_LABELS: Record<Platform, { name: string; bg: string; text: string }> = {
  amazon: { name: "Amazon", bg: "bg-[#FF9900]/15 border-[#FF9900]/30 hover:bg-[#FF9900]/25", text: "text-[#FF9900]" },
  blinkit: { name: "Blinkit", bg: "bg-[#F8CB46]/15 border-[#F8CB46]/30 hover:bg-[#F8CB46]/25", text: "text-[#F8CB46]" },
  zepto: { name: "Zepto", bg: "bg-[#A55EEA]/15 border-[#A55EEA]/30 hover:bg-[#A55EEA]/25", text: "text-[#A55EEA]" },
  instamart: { name: "Instamart", bg: "bg-[#FC8019]/15 border-[#FC8019]/30 hover:bg-[#FC8019]/25", text: "text-[#FC8019]" },
  d2c: { name: "Direct Brand", bg: "bg-[#10B981]/15 border-[#10B981]/30 hover:bg-[#10B981]/25", text: "text-[#10B981]" },
};

export const CartDrawer: React.FC = () => {
  const { items, itemCount, isCartOpen, closeCart, removeItem, clearCart } = useCart();
  const compareKeys = items
    .flatMap((item) => (item.variant ? [compareKey(item.product, item.variant)] : []))
    .slice(0, MAX_COMPARE);
  const drawerRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  // Lock body scroll, keep keyboard focus inside the drawer, and handle Escape
  useEffect(() => {
    if (!isCartOpen) return;
    const orig = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCart();
      if (e.key !== "Tab" || !drawerRef.current) return;
      const focusable = drawerRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])");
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

  return (
    <div className="fixed inset-0 z-50 overflow-hidden select-none" aria-modal="true" role="dialog" aria-label="Your shortlist">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm transition-opacity animate-in fade-in duration-200 cursor-pointer"
        onClick={closeCart}
      />

      {/* Drawer Container */}
      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div
          ref={drawerRef}
          className="w-screen max-w-md bg-[#141210] border-l border-[#332D27] shadow-2xl flex flex-col transform transition-transform duration-300 ease-out animate-in slide-in-from-right duration-300"
        >
          {/* Header */}
          <div className="p-5 border-b border-[#332D27] flex items-center justify-between bg-[#1C1916]/90">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-[#D97706]/15 border border-[#D97706]/30 flex items-center justify-center text-sm">
                🛒
              </span>
              <div>
                <h2 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
                  Your Shortlist
                  <span className="text-xs px-2 py-0.5 rounded-full bg-[#26221E] text-[#968E85] font-mono border border-[#332D27]">
                    {itemCount}
                  </span>
                </h2>
                <p className="text-[11px] text-[#968E85] font-mono mt-0.5">
                  Saved products to compare, with links to the stores. You pay on the store&apos;s site.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {itemCount > 0 && (
                <button
                  type="button"
                  onClick={clearCart}
                  className="text-[11px] font-mono text-[#968E85] hover:text-red-400 px-2 py-1 rounded transition-colors"
                >
                  Clear
                </button>
              )}
              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeCart}
                className="w-8 h-8 rounded-xl bg-[#26221E] hover:bg-[#332D27] text-[#968E85] hover:text-[#F5F2EB] border border-[#332D27] flex items-center justify-center text-sm transition-colors cursor-pointer"
                aria-label="Close shortlist"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Body Content */}
          <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
            {itemCount === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 gap-4 text-[#968E85]">
                <div className="w-16 h-16 rounded-2xl bg-[#1C1916] border border-[#332D27] flex items-center justify-center text-3xl shadow-sm">
                  🏷️
                </div>
                <div className="flex flex-col gap-1">
                  <h3 className="text-base font-bold text-[#F5F2EB] font-sans">Your shortlist is empty</h3>
                  <p className="text-xs font-mono max-w-xs leading-relaxed text-[#968E85]">
                    Tap Shortlist on any product to keep it here, compare it, and find it at the store of your choice.
                  </p>
                </div>
                <Link
                  href="/explore"
                  onClick={closeCart}
                  className="mt-2 px-6 py-2.5 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white text-xs font-sans font-bold tracking-tight transition-all active:scale-95 shadow-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>Explore Catalog</span>
                  <span>→</span>
                </Link>
              </div>
            ) : (
              items.map(({ key, productId, variantId, product, variant }) => {
                const imageUrl = variant?.image_url || product.image_url;
                const redirectLinks = variant?.redirect_links || [];
                const { baseName, packInfo } = splitProductName(product.name, variant?.variant_name);

                return (
                  <div
                    key={key}
                    className="p-4 rounded-2xl bg-[#18181B] border border-[#27272A] hover:border-[#3F3F46] transition-all flex flex-col gap-3 group relative"
                  >
                    {/* Top Row: Thumbnail + Title + Remove */}
                    <div className="flex items-start gap-3">
                      <div className="relative w-14 h-14 rounded-xl bg-[#121215] border border-[#27272A] overflow-hidden shrink-0 flex items-center justify-center">
                        {imageUrl ? (
                          <Image
                            src={imageUrl}
                            alt={product.name}
                            fill
                            className="object-cover"
                            sizes="56px"
                          />
                        ) : (
                          <span className="text-xl select-none">{product.category?.icon || "⚡"}</span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0 pr-6">
                        <span className="text-[10px] uppercase font-mono tracking-wider text-[#A1A1AA]">
                          {product.brand?.name || "Brand"}
                        </span>
                        <Link
                          href={`/product/${product.slug}`}
                          onClick={closeCart}
                          className="block font-bold text-white text-sm hover:text-[#34D399] transition-colors leading-snug"
                        >
                          <span className="line-clamp-1">{baseName}</span>
                          {packInfo && (
                            <span className="block text-[11px] font-bold text-[#F59E0B] font-mono mt-0.5">
                              {packInfo}
                            </span>
                          )}
                        </Link>
                        {variant?.variant_name && variant.variant_name !== product.name && (
                          <span className="text-[11px] text-[#A1A1AA] line-clamp-1">
                            {variant.variant_name}
                          </span>
                        )}

                        {variant?.mrp_inr && (
                          <div className="flex items-baseline gap-1 font-mono text-[#10B981] mt-1">
                            <span className="text-xs">₹</span>
                            <span className="text-sm font-black">
                              {variant.mrp_inr.toLocaleString("en-IN")}
                            </span>
                            <span className="text-[10px] text-[#A1A1AA]">MRP</span>
                          </div>
                        )}
                      </div>

                      {/* Remove Button */}
                      <button
                        type="button"
                        onClick={() => removeItem(productId, variantId)}
                        className="absolute top-3 right-3 text-[#A1A1AA] hover:text-red-400 p-1 rounded-md transition-colors"
                        title="Remove from shortlist"
                        aria-label={`Remove ${product.name} from shortlist`}
                      >
                        ✕
                      </button>
                    </div>

                    {/* Buy Links Row */}
                    <div className="flex flex-col gap-1.5 pt-2 border-t border-[#27272A]/80">
                      <span className="text-[10px] font-mono uppercase tracking-widest text-[#A1A1AA]">
                        Instant Buy Options:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {redirectLinks.length > 0 ? (
                          redirectLinks.map((link) => {
                            const info = PLATFORM_LABELS[link.platform] || {
                              name: link.platform,
                              bg: "bg-white/10 border-white/20 hover:bg-white/15",
                              text: "text-white",
                            };
                            const shownPrice = getPriceDisplay(link.platform, link.platform_price_inr);
                            return (
                              <a
                                key={link.id}
                                href={withAffiliateTag(link.url)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => void logOutboundClick({ productId, variantId, platform: link.platform })}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold transition-colors ${info.bg} ${info.text}`}
                              >
                                <span>{info.name}</span>
                                {shownPrice.type === "stored" && isPriceFresh(link) && (
                                  <span className="opacity-85 font-normal">
                                    ₹{shownPrice.price.toLocaleString("en-IN")}
                                  </span>
                                )}
                                <span className="text-[9px]">↗</span>
                              </a>
                            );
                          })
                        ) : (
                          <div className="flex items-center gap-2">
                            <a
                              href={buildRedirectUrl("amazon", { brandName: product.brand?.name ?? "", productName: product.name })}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold bg-[#FF9900]/15 border-[#FF9900]/30 hover:bg-[#FF9900]/25 text-[#FF9900] transition-colors"
                            >
                              <span>Search Amazon</span>
                              <span className="text-[9px]">↗</span>
                            </a>
                            <Link
                              href={`/product/${product.slug}`}
                              onClick={closeCart}
                              className="text-[11px] font-mono text-[#D97706] hover:underline"
                            >
                              View Details →
                            </Link>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Drawer Footer */}
          {itemCount > 0 && (
            <div className="p-4 border-t border-[#332D27] bg-[#1C1916]/90 flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs font-mono text-[#968E85]">
                <span>Items in Shortlist</span>
                <span className="text-[#F5F2EB] font-bold">{itemCount} items</span>
              </div>
              {compareKeys.length >= 2 && (
                <Link
                  href={compareHref(compareKeys)}
                  onClick={closeCart}
                  className="w-full py-2.5 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white text-xs font-bold text-center transition-colors"
                >
                  Compare {compareKeys.length === MAX_COMPARE && itemCount > MAX_COMPARE ? `first ${MAX_COMPARE}` : compareKeys.length} items →
                </Link>
              )}
              <p className="text-[10px] text-[#787067] font-mono text-center">
                Prices can change, so check the store before buying.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
