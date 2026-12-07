"use client";

import React from "react";
import { ImageWithFallback } from "@/components/ui/ImageWithFallback";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import { ProductVariant, Product, Brand, Category, VariantRedFlag } from "@/types/product";
import { PLATFORM_INFO } from "@/lib/constants";
import { cn, formatPricePerGram, splitProductName, getPreferredDefaultVariantIndex } from "@/lib/utils";
import { priceLabel } from "@/lib/metrics";
import { resolveVariantStorePrices } from "@/lib/redirect";
import { useLocationPrices } from "@/hooks/useLocationPrices";

export interface ProductCardProps {
  product: Product & {
    brand?: Brand;
    category?: Category;
    variants?: (ProductVariant & { red_flags?: VariantRedFlag[] })[];
  };
  variant?: ProductVariant & { red_flags?: VariantRedFlag[] };
  showTopBadges?: boolean;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  variant: explicitVariant,
  showTopBadges = true,
}) => {
  const { isInCart, addItem, removeItem } = useCart();
  const matchedVariant = product.variants?.find((v) => v.id === product.matched_variant_id);
  const defaultVariant = product.variants
    ? product.variants[getPreferredDefaultVariantIndex(product.variants)] || product.variants[0]
    : undefined;
  const variant = explicitVariant || matchedVariant || defaultVariant;
  const brand = product.brand;
  const category = product.category;

  const { baseName, packInfo } = splitProductName(product.name, variant?.variant_name);
  const productHref = `/product/${product.slug}`;
  const imageUrl = variant?.image_url || product.image_url;
  const isAdded = isInCart(product.id, variant?.id);

  // Check if product is a powder
  const isPowder =
    category?.slug === "protein-powders" ||
    category?.slug?.includes("powder") ||
    category?.name?.toLowerCase().includes("powder") ||
    product.name.toLowerCase().includes("powder") ||
    variant?.serving_size_label?.toLowerCase().includes("scoop") ||
    false;

  // Format values using location-aware multi-store pricing
  const { getForVariant, getAmazonOverride } = useLocationPrices();
  const priceSummary = resolveVariantStorePrices(variant, getForVariant(variant?.id), {
    brandName: brand?.name,
    productName: product.name,
    amazonOverride: getAmazonOverride(variant?.id),
  });
  const price = variant ? priceSummary.effectiveSellingPrice : null;
  const hasDiscount = Boolean(variant && price !== null && price < variant.mrp_inr);
  const priceDisplay = price != null ? price.toLocaleString("en-IN") : "—";
  const cheapestStoreName =
    priceSummary.hasComparison && priceSummary.cheapestOffer
      ? PLATFORM_INFO[priceSummary.cheapestOffer.platform].name
      : null;
  const proteinDisplay = variant?.protein_g != null
    ? `${Number(variant.protein_g.toFixed(1))}g`
    : "—";
  const netWeightDisplay = variant?.net_weight_g
    ? variant.net_weight_g >= 1000
      ? `${Number((variant.net_weight_g / 1000).toFixed(1))}kg`
      : `${variant.net_weight_g}g`
    : "—";
  const costDisplay = variant ? formatPricePerGram(priceSummary.effectiveCostPerGram) : "—";

  const handleCartClick = () => {
    if (isAdded) {
      removeItem(product.id, variant?.id);
    } else {
      addItem(product, variant);
    }
  };

  const noImage = (
    <div className="flex flex-col items-center justify-center text-center p-3 gap-1">
      <span className="text-3xl sm:text-4xl">{category?.icon || "⚡"}</span>
      <span className="text-xs uppercase font-mono tracking-widest text-[#F59E0B] font-bold">
        {brand?.name || "Protein"}
      </span>
    </div>
  );

  return (
    <article className="group flex flex-col h-full bg-[#1C1916] rounded-2xl border border-[#332D27] overflow-hidden shadow-[0_4px_20px_rgba(0,0,0,0.4)] md:hover:bg-[#26221E] md:hover:border-[#D97706]/50 md:hover:shadow-[0_0_24px_rgba(217,119,6,0.18),0_12px_32px_rgba(0,0,0,0.7)] md:hover:-translate-y-1 active:scale-[0.99] transition-all duration-300 ease-out select-none">
      {/* Product Visual Area */}
      <div className="relative w-full h-36 sm:h-44 md:h-48 bg-[#141210] overflow-hidden border-b border-[#332D27]">
        {/* The text link below is the one for keyboards and screen readers */}
        <Link
          href={productHref}
          tabIndex={-1}
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center cursor-pointer"
        >
          {imageUrl ? (
            <ImageWithFallback
              src={imageUrl}
              alt=""
              fill
              className="object-cover md:group-hover:scale-105 transition-transform duration-500 ease-out"
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              fallback={noImage}
            />
          ) : (
            noImage
          )}
        </Link>

        {/* Soft Vignette Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent pointer-events-none" />

        {/* Top Badges */}
        {showTopBadges && (
          <div className="absolute top-2 sm:top-3 left-2 sm:left-3 z-10 flex items-center gap-1.5 flex-wrap max-w-[80%] pointer-events-none">
            {category && (
              <span className="text-[9px] sm:text-[10px] font-sans font-medium px-2 py-0.5 rounded-full bg-[#1C1916]/90 text-[#F5F2EB] border border-[#332D27] shadow-sm backdrop-blur-sm truncate max-w-[120px] sm:max-w-none">
                {category.name}
              </span>
            )}
            {(product.is_vegan || variant?.dietary_tags?.some((t) => t.toLowerCase() === "vegan")) && (
              <span className="text-[9px] sm:text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-950/90 text-emerald-400 border border-emerald-600/50 shadow-sm backdrop-blur-sm flex items-center gap-1">
                🌱 Vegan
              </span>
            )}
            {variant?.is_available === false && (
              <span className="text-[9px] sm:text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-red-950/90 text-red-300 border border-red-500/50 shadow-sm backdrop-blur-sm">
                Out of stock
              </span>
            )}
          </div>
        )}

        {/* Bottom Right: Add / Remove Cart Button */}
        <div className="absolute bottom-2 sm:bottom-2.5 right-2 sm:right-2.5 z-10">
          <button
            type="button"
            onClick={handleCartClick}
            aria-label={isAdded ? `Remove ${product.name} from cart` : `Add ${product.name} to cart`}
            title={isAdded ? "Remove from cart" : "Add to cart"}
            className={cn(
              "flex items-center gap-1 sm:gap-1.5 px-2 py-1 sm:px-3 sm:py-1.5 rounded-full font-sans font-bold text-[9.5px] sm:text-xs",
              "transition-all duration-300 ease-out cursor-pointer shadow-lg active:scale-95 touch-manipulation backdrop-blur-md",
              isAdded
                ? "bg-[#DC2626]/90 md:hover:bg-[#EF4444] text-white border border-[#EF4444] shadow-[0_0_14px_rgba(239,68,68,0.35)]"
                : "bg-[#1C1916]/90 md:hover:bg-[#26221E] text-[#F5F2EB] md:hover:text-[#D97706] border border-[#332D27] md:hover:border-[#D97706]/60 shadow-[0_4px_12px_rgba(0,0,0,0.6)]"
            )}
          >
            {isAdded ? (
              <>
                <svg
                  className="w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-[2.5] shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
                <span className="leading-none select-none tracking-tight whitespace-nowrap">
                  Remove from Cart
                </span>
              </>
            ) : (
              <>
                <svg
                  className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 text-[#D97706]"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="8" cy="21" r="1" />
                  <circle cx="19" cy="21" r="1" />
                  <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
                </svg>
                <span className="leading-none select-none tracking-tight whitespace-nowrap">
                  Add to Cart
                </span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Card Body */}
      <Link href={productHref} className="flex flex-col flex-1 p-2.5 sm:p-4 gap-2 sm:gap-3 cursor-pointer">
        {/* Brand & Title */}
        <div className="flex flex-col gap-1 min-h-[2.8rem] sm:min-h-[3.6rem]">
          <span className="text-xs sm:text-[13px] uppercase font-mono tracking-wider text-[#F59E0B] font-bold truncate">
            {brand?.name || "Independent"}
          </span>
          <div className="flex flex-col gap-0.5">
            <h3 className="text-xs sm:text-base font-bold text-white line-clamp-2 leading-snug md:group-hover:text-[#F59E0B] transition-colors duration-300">
              {baseName}
            </h3>
            {packInfo && (
              <span className="text-[11px] sm:text-xs font-bold text-[#F59E0B] font-mono tracking-wide flex items-center gap-1.5 mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B] inline-block shrink-0" />
                {packInfo}
              </span>
            )}
          </div>
        </div>

        {/* Key Metrics: Price & Protein */}
        <div className="grid grid-cols-2 gap-1.5 sm:gap-2 py-1.5 sm:py-2 px-2 sm:px-3 rounded-xl bg-[#141210]/60 border border-[#332D27] items-center">
          <div className="min-w-0">
            <span className="text-[9px] sm:text-[10px] font-mono uppercase tracking-wider text-[#968E85] block leading-tight">
              {variant
                ? priceSummary.lowestPrice !== null && price !== null && price < variant.mrp_inr
                  ? "From"
                  : priceLabel(variant)
                : "MRP"}
            </span>
            <span className="text-xs sm:text-base font-bold font-mono text-white truncate block">
              ₹{priceDisplay}
            </span>
            {hasDiscount && variant && (
              <s className="text-[9px] sm:text-[10px] font-mono text-[#968E85] block leading-tight truncate">
                MRP ₹{variant.mrp_inr.toLocaleString("en-IN")}
              </s>
            )}
            {cheapestStoreName && (
              <span
                suppressHydrationWarning
                className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#10B981]/15 border border-[#10B981]/40 text-[9px] sm:text-[10px] font-mono font-bold text-[#34D399] leading-none max-w-full truncate"
              >
                <span className="truncate">Cheapest · {cheapestStoreName}</span>
              </span>
            )}
          </div>
          <div className="text-right min-w-0">
            <span className="text-[9px] sm:text-[10px] font-mono uppercase tracking-tight text-[#968E85] block leading-tight truncate">
              {isPowder ? "Per Scoop" : "Protein"}
            </span>
            <span className="text-xs sm:text-base font-bold font-mono text-white truncate block">
              {proteinDisplay}
            </span>
          </div>
        </div>

        {/* Footer: Cost per Gram & Net Weight */}
        <div className="mt-auto pt-2 sm:pt-2.5 border-t border-[#332D27] flex items-center justify-between gap-2 text-xs font-mono">
          <span className="text-[10px] sm:text-xs font-bold text-[#34D399] truncate" title="Cost per gram of protein">
            {costDisplay} <span className="font-normal text-[#968E85]">protein</span>
          </span>
          <span className="text-[10px] sm:text-xs font-bold text-[#F5F2EB] shrink-0">
            {netWeightDisplay}
          </span>
        </div>
      </Link>
    </article>
  );
};
