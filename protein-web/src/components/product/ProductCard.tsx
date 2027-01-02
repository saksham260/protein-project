"use client";

import React from "react";
import Link from "next/link";
import { ImageWithFallback } from "@/components/ui/ImageWithFallback";
import { useCart } from "@/context/CartContext";
import { ProductVariant, Product, Brand, Category, VariantRedFlag } from "@/types/product";
import { PLATFORM_INFO } from "@/lib/constants";
import {
  cn,
  formatAmount,
  formatPricePerGram,
  isLiquid,
  splitProductName,
  getPreferredDefaultVariantIndex,
} from "@/lib/utils";
import { calorieBasis, headlineNutrition, isLowProtein, priceLabel } from "@/lib/metrics";
import { isSoldOutForVisitor, resolveVariantStorePrices } from "@/lib/redirect";
import { useLocationPrices } from "@/hooks/useLocationPrices";
import { cardImageLoader } from "@/lib/imageLoader";
import { packOptionsFor } from "@/lib/packOptions";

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
  const baseVariant = explicitVariant || matchedVariant || defaultVariant;
  // "Buy as bundle": the same item in other pack sizes (Single, Pack of 8, ...). The card opens on the
  // single item; picking a pack switches the price, ₹/g, pack weight and the variant added to the cart.
  const [pickedVariantId, setPickedVariantId] = React.useState<string | null>(null);
  const packOptions = packOptionsFor(product.variants, baseVariant);
  const variant =
    packOptions.find((o) => o.variant.id === pickedVariantId)?.variant ?? baseVariant;
  const brand = product.brand;
  const category = product.category;

  const { baseName, packInfo } = splitProductName(product.name, variant?.variant_name);
  const productHref = `/product/${product.slug}`;
  const imageUrl = variant?.image_url || product.image_url;
  const isAdded = isInCart(product.id, variant?.id);

  // Location-aware multi-store pricing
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

  const headline = headlineNutrition(variant, category?.slug);
  // Diet sodas, plain makhana and the like lead with calories; ₹/g and protein density mean nothing there.
  const showCalories = isLowProtein(variant, category?.slug);
  const netWeightDisplay = formatAmount(variant?.net_weight_g, isLiquid(variant));
  const costDisplay =
    variant && !showCalories ? formatPricePerGram(priceSummary.effectiveCostPerGram) : "—";

  const priceHeaderLabel = variant
    ? priceSummary.lowestPrice !== null && price !== null && price < variant.mrp_inr
      ? "From"
      : priceLabel(variant)
    : "Price";

  const isVegan = Boolean(
    product.is_vegan || variant?.dietary_tags?.some((t) => t.toLowerCase() === "vegan")
  );

  // Protein per serving only means something next to the serving it is measured on.
  // Single bars, bottles and packs already show the whole pack's protein, so they need no serving line.
  const isWholePackHeadline = /pack$/i.test(headline.subtext);
  const servingDisplay =
    variant && showCalories
      ? calorieBasis(variant, category?.slug)
      : !variant || isWholePackHeadline
      ? null
      : variant.serving_size_g
        ? `per ${formatAmount(variant.serving_size_g, isLiquid(variant))}`
        : variant.serving_size_label
          ? `per ${variant.serving_size_label}`
          : null;
  const densityDisplay =
    !showCalories && variant?.protein_density_pct != null ? `${Math.round(variant.protein_density_pct)}%` : null;

  const handleCartClick = () => {
    if (isAdded) {
      removeItem(product.id, variant?.id);
    } else {
      addItem(product, variant);
    }
  };

  const noImage = (
    <div className="flex flex-col items-center justify-center text-center p-3 gap-1">
      <span className="text-3xl">{category?.icon || "⚡"}</span>
      <span className="text-[11px] uppercase font-sans tracking-wider text-[var(--text-muted)] font-semibold">
        {brand?.name || "Protein"}
      </span>
    </div>
  );

  return (
    <article className="group flex flex-col h-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5 sm:p-3.5 shadow-[var(--shadow-soft-sm)] transition-all duration-200 md:hover:-translate-y-0.5 md:hover:border-[var(--border-strong)] md:hover:shadow-[var(--shadow-soft-lg)] select-none">
      {/* Studio Image Frame — Neutral padded backdrop keeps packaging 100% unobstructed */}
      <Link
        href={productHref}
        tabIndex={-1}
        aria-hidden="true"
        className="relative block aspect-[4/3] w-full overflow-hidden rounded-xl bg-[var(--bg-surface-subtle)] p-3.5 sm:p-4 cursor-pointer"
      >
        <div className="relative h-full w-full flex items-center justify-center">
          {imageUrl ? (
            <ImageWithFallback
              src={imageUrl}
              alt=""
              fill
              loader={cardImageLoader}
              className="object-contain transition-transform duration-300 md:group-hover:scale-105"
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              fallback={noImage}
            />
          ) : (
            noImage
          )}
        </div>

        {/* Top-Left Category & Status Badges */}
        {showTopBadges && (
          <div className="absolute left-2 top-2 z-10 flex items-center gap-1 flex-wrap max-w-[62%] pointer-events-none">
            {category && (
              <span className="max-sm:hidden rounded-md bg-[var(--bg-surface)]/92 px-2 py-0.5 text-[10px] sm:text-[11px] font-sans font-medium text-[var(--text-secondary)] border border-[var(--border-hairline)] backdrop-blur-sm truncate max-w-[115px] sm:max-w-[140px]">
                {category.name}
              </span>
            )}
            {isVegan && (
              <span className="rounded-md bg-[var(--bg-surface)] bg-[image:linear-gradient(var(--accent-tint),var(--accent-tint))] px-1.5 py-0.5 text-[10px] font-sans font-semibold text-[var(--accent-primary)] border border-[var(--accent-border)] backdrop-blur-sm">
                Vegan
              </span>
            )}
            {isSoldOutForVisitor(variant, priceSummary.offers) && (
              <span className="rounded-md bg-[var(--danger-bg)] px-1.5 py-0.5 text-[10px] font-sans font-semibold text-[var(--danger-text)] border border-[var(--danger-border)] backdrop-blur-sm">
                Out of stock
              </span>
            )}
          </div>
        )}

        {/* Top-Right Hero Efficiency Badge (₹/g) */}
        {costDisplay !== "—" && (
          <span
            title="True cost per gram of protein"
            className="absolute right-2 top-2 z-10 rounded-md bg-[var(--bg-surface)]/95 border border-[var(--accent-border)] px-2 py-0.5 font-mono tabular-nums text-[11px] sm:text-xs font-bold text-[var(--accent-primary)] shadow-2xs backdrop-blur-sm pointer-events-none"
          >
            {costDisplay}
          </span>
        )}
      </Link>

      {/* Brand, Title & Variant Subtitle */}
      <Link
        href={productHref}
        className="mt-3 flex-1 flex flex-col gap-0.5 cursor-pointer"
      >
        <p className="text-[10px] sm:text-[11px] font-sans font-semibold uppercase tracking-wider text-[var(--text-muted)] truncate">
          {brand?.name || "Independent"}
        </p>
        <h3 className="font-heading line-clamp-2 text-xs sm:text-sm font-bold leading-snug text-[var(--text-primary)] md:group-hover:text-[var(--accent-primary)] transition-colors">
          {baseName}
        </h3>
        {packInfo && (
          <span className="text-[11px] font-sans font-medium text-[var(--text-secondary)] truncate">
            {packInfo}
          </span>
        )}
        {densityDisplay && (
          <span
            title="Share of calories that come from protein"
            className="text-[10px] font-sans text-[var(--text-muted)] truncate"
          >
            <span className="font-mono tabular-nums">{densityDisplay}</span> protein density
          </span>
        )}
        {cheapestStoreName && (
          <span
            suppressHydrationWarning
            className="mt-1 inline-flex items-center gap-1 w-fit max-w-full rounded-md bg-[var(--accent-tint)] border border-[var(--accent-border)] px-1.5 py-0.5 text-[10px] font-sans font-semibold text-[var(--accent-primary)] leading-none truncate"
          >
            <span className="truncate">Cheapest · {cheapestStoreName}</span>
          </span>
        )}
      </Link>

      {/* Pack-size picker: single item or a bundle of the same item */}
      {packOptions.length > 1 && (
        <div
          role="group"
          aria-label="Buy as a single item or a bundle"
          className="mt-2 flex flex-wrap items-center gap-1"
        >
          {packOptions.map((option) => {
            const isSelected = option.variant.id === variant?.id;
            return (
              <button
                key={option.variant.id}
                type="button"
                aria-pressed={isSelected}
                title={option.variant.variant_name}
                onClick={() => setPickedVariantId(option.variant.id)}
                className={cn(
                  "relative rounded-md border px-2 py-1.5 text-[10px] font-sans font-semibold leading-none transition-colors cursor-pointer touch-manipulation after:content-[''] after:absolute after:-inset-y-1 after:inset-x-0",
                  isSelected
                    ? "border-[var(--accent-primary)] bg-[var(--accent-tint)] text-[var(--accent-primary)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Clean 3-Column Stat Strip */}
      <div className="mt-3 grid grid-cols-3 divide-x divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-subtle)]/65 py-2 text-center">
        <div className="px-0.5 sm:px-1 min-w-0">
          <span className="block text-[9px] sm:text-[10px] font-sans font-medium uppercase tracking-wide text-[var(--text-muted)] truncate">
            {priceHeaderLabel}
          </span>
          <span className="block font-mono tabular-nums text-xs sm:text-sm max-sm:tracking-tighter font-bold text-[var(--text-primary)] truncate">
            ₹{priceDisplay}
          </span>
          {hasDiscount && variant && (
            <s className="block font-mono tabular-nums text-[9px] text-[var(--text-faint)] leading-none truncate">
              ₹{variant.mrp_inr.toLocaleString("en-IN")}
            </s>
          )}
        </div>

        <div className="px-0.5 sm:px-1 min-w-0">
          {/* Phones: "Protein" (the "per 32g" line below gives the basis); wider screens keep "Per Serving" etc. */}
          <span className="block text-[9px] sm:text-[10px] font-sans font-medium uppercase tracking-wide text-[var(--text-muted)] truncate">
            {showCalories ? (
              <>
                <span className="sm:hidden">Energy</span>
                <span className="max-sm:hidden">Calories</span>
              </>
            ) : (
              <>
                <span className="sm:hidden">Protein</span>
                <span className="max-sm:hidden">{headline.unitLabel}</span>
              </>
            )}
          </span>
          <span className="block font-mono tabular-nums text-xs sm:text-sm max-sm:tracking-tighter font-bold text-[var(--accent-primary)] truncate">
            {showCalories ? (
              <>
                {headline.caloriesText}
                <span className="text-[9px] font-medium"> kcal</span>
              </>
            ) : (
              headline.proteinText
            )}
          </span>
          {servingDisplay && (
            <span className="block font-mono tabular-nums text-[9px] text-[var(--text-muted)] leading-none truncate">
              {/* The phone column fits 8 characters, so "per 250ml" becomes "/250ml" there. */}
              {servingDisplay.length > 8 ? (
                <>
                  <span className="sm:hidden">{servingDisplay.replace(/^per /, "/")}</span>
                  <span className="max-sm:hidden">{servingDisplay}</span>
                </>
              ) : (
                servingDisplay
              )}
            </span>
          )}
        </div>

        <div className="px-0.5 sm:px-1 min-w-0">
          <span className="block text-[9px] sm:text-[10px] font-sans font-medium uppercase tracking-wide text-[var(--text-muted)] truncate">
            Pack
          </span>
          <span className="block font-mono tabular-nums text-xs sm:text-sm max-sm:tracking-tighter font-semibold text-[var(--text-secondary)] truncate">
            {netWeightDisplay}
          </span>
        </div>
      </div>

      {/* Dedicated Full-Width Action Button */}
      <button
        type="button"
        onClick={handleCartClick}
        aria-label={
          isAdded
            ? `Remove ${product.name} from compare cart`
            : `Add ${product.name} to compare cart`
        }
        className={cn(
          "mt-2.5 w-full rounded-xl py-2 px-3 text-[11px] sm:text-xs font-sans font-semibold transition-colors cursor-pointer touch-manipulation",
          isAdded
            ? "border border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--accent-primary)] hover:border-[var(--danger-border)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-text)]"
            : "border border-[var(--border-hairline)] bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:bg-[var(--accent-primary)] hover:text-[var(--accent-on-primary)]"
        )}
      >
        {isAdded ? (
          <>
            <span className="sm:hidden">✓ In Compare</span>
            <span className="max-sm:hidden">✓ In Compare Cart</span>
          </>
        ) : (
          <>
            <span className="sm:hidden">+ Compare</span>
            <span className="max-sm:hidden">+ Add to Compare Cart</span>
          </>
        )}
      </button>
    </article>
  );
};
