"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ImageWithFallback } from "@/components/ui/ImageWithFallback";
import { ProductVariant, ProductWithVariants, TestReport } from "@/types/product";
import { VariantSelector } from "@/components/product/VariantSelector";
import { ProteinTierBadge } from "@/components/product/ProteinTierBadge";
import { NutritionPanel } from "@/components/product/NutritionPanel";
import { NutritionToggle, NutritionMode } from "@/components/product/NutritionToggle";
import { RedirectButtons } from "@/components/product/RedirectButtons";
import { ProductViewTracker } from "@/components/product/ProductViewTracker";
import { RedFlagWarning } from "@/components/product/RedFlagWarning";
import { EfficiencyMeter } from "@/components/product/EfficiencyMeter";
import { GenuineCheckCard } from "@/components/product/GenuineCheckCard";
import { LabReportPanel } from "@/components/product/LabReportPanel";
import { OversizedMetric } from "@/components/ui/OversizedMetric";
import { HealthDisclaimer } from "@/components/product/HealthDisclaimer";
import { hasAllergenData } from "@/lib/allergens";
import { compareHref, compareKey } from "@/lib/compare";
import { PLATFORM_INFO } from "@/lib/constants";
import { headlineNutrition, isLowProtein, listsTaurineWithoutFlag, priceLabel } from "@/lib/metrics";
import { isSoldOutForVisitor, resolveVariantStorePrices } from "@/lib/redirect";
import {
  splitProductName,
  cn,
  getPreferredDefaultVariantIndex,
  formatAmount,
  formatPricePerGram,
  isLiquid,
} from "@/lib/utils";
import { labelValue, type LabelNutrient } from "@/lib/labelValues";
import { useCart } from "@/context/CartContext";
import { useLocationPrices } from "@/hooks/useLocationPrices";

export interface ProductDetailProps {
  product: ProductWithVariants;
  testReports?: TestReport[];
}

export const ProductDetail: React.FC<ProductDetailProps> = ({ product, testReports = [] }) => {
  const { isInCart, addItem, removeItem, openCart } = useCart();
  const [selectedVariantIndex, setSelectedVariantIndex] = useState(() =>
    getPreferredDefaultVariantIndex(product.variants)
  );
  const [nutritionMode, setNutritionMode] = useState<NutritionMode>("per_serving");

  const variants = product.variants || [];
  const activeVariant = variants[selectedVariantIndex] || variants[0];
  const brand = product.brand;
  const category = product.category;
  const redFlags = activeVariant?.red_flags || [];
  const imageUrl = activeVariant?.image_url || product.image_url;

  const isAdded = isInCart(product.id, activeVariant?.id);

  const handleCartClick = () => {
    if (isAdded) {
      removeItem(product.id, activeVariant?.id);
    } else {
      addItem(product, activeVariant);
    }
  };

  const { baseName, packInfo } = splitProductName(product.name, activeVariant?.variant_name);
  const { getForVariant, getAmazonOverride } = useLocationPrices();
  const storePricesFor = (variant: ProductVariant | undefined) =>
    resolveVariantStorePrices(variant, getForVariant(variant?.id), {
      brandName: brand.name,
      productName: product.name,
      amazonOverride: getAmazonOverride(variant?.id),
    });
  const priceSummary = storePricesFor(activeVariant);

  const price = activeVariant ? priceSummary.effectiveSellingPrice : null;
  const hasDiscount = Boolean(activeVariant && price !== null && price < activeVariant.mrp_inr);
  const cheapestChannelLabel =
    priceSummary.hasComparison && priceSummary.cheapestOffer
      ? `Cheapest on ${PLATFORM_INFO[priceSummary.cheapestOffer.platform].name}`
      : null;
  const hasIngredientData = Boolean(activeVariant?.ingredient_list.length);

  // Unified headline protein & calorie figures matching ProductCard
  const headline = headlineNutrition(activeVariant, category.slug);
  // ₹/g and protein density say nothing useful about a product with next to no protein.
  const lowProtein = isLowProtein(activeVariant, category.slug);
  const listsTaurine = listsTaurineWithoutFlag(activeVariant);

  const isVegan = Boolean(
    product.is_vegan || activeVariant?.dietary_tags?.some((t) => t.toLowerCase() === "vegan")
  );

  // Back of the big image (hover flip): label values in the mode picked on the nutrition toggle.
  const flipIs100g = nutritionMode === "per_100g";
  // Drinks are measured in ml and L, everything else in g.
  const liquid = isLiquid(activeVariant);
  const amountUnit = liquid ? "ml" : "g";
  const amountText = (amount: number) => (liquid ? formatAmount(amount, true) : `${amount}g`);
  const flipNutritionBasis = flipIs100g
    ? `Per 100${amountUnit}`
    : activeVariant?.serving_size_g
      ? `Per serving · ${Number(activeVariant.serving_size_g.toFixed(1))}${amountUnit}`
      : "Per serving";
  const flipValue = (key: LabelNutrient, unit: string) =>
    labelValue(activeVariant, key, unit, { per100: flipIs100g });
  const flipNutritionRows = activeVariant
    ? [
        { label: "Energy", value: flipValue("calories_kcal", " kcal") },
        { label: "Protein", value: flipValue("protein_g", "g"), highlight: true },
        { label: "Carbohydrates", value: flipValue("total_carbs_g", "g") },
        { label: "Sugars", value: flipValue("total_sugars_g", "g"), sub: true },
        { label: "Added sugars", value: flipValue("added_sugars_g", "g"), sub: true },
        { label: "Total fat", value: flipValue("total_fat_g", "g") },
        { label: "Saturated fat", value: flipValue("saturated_fat_g", "g"), sub: true },
        { label: "Trans fat", value: flipValue("trans_fat_g", "g"), sub: true },
        { label: "Dietary fiber", value: flipValue("dietary_fiber_g", "g") },
        { label: "Sodium", value: flipValue("sodium_mg", "mg") },
      ]
    : [];

  const noImage = (
    <div className="flex flex-col items-center justify-center text-center p-8 gap-3">
      <span className="text-6xl">{category.icon}</span>
      <span className="text-xs uppercase font-sans font-semibold tracking-wider text-[var(--text-muted)]">
        {brand.name}
      </span>
    </div>
  );

  if (!activeVariant) {
    return (
      <div className="container max-w-xl mx-auto px-4 py-20 flex flex-col items-center text-center gap-4">
        <h1 className="font-heading text-2xl font-extrabold text-[var(--text-primary)] tracking-tight">
          {product.name}
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          This product has no pack sizes listed right now.
        </p>
        <Link
          href="/explore"
          className="text-xs font-sans font-semibold text-[var(--accent-primary)] hover:underline"
        >
          Browse all products →
        </Link>
      </div>
    );
  }

  const compareLink = compareHref([compareKey(product, activeVariant)]);

  // Brand, name and pack line (section 2a, every layout). Below lg the product image sits beside it.
  const titleBlock = (
    <>
      <span className="text-xs sm:text-sm font-sans uppercase tracking-wider text-[var(--accent-primary)] font-semibold">
        {brand.name}
      </span>

      <h1 className="font-heading text-xl sm:text-3xl md:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight leading-tight">
        {baseName}
      </h1>

      {packInfo && (
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] text-xs sm:text-sm font-sans font-semibold text-[var(--text-secondary)] w-fit mt-0.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)] shrink-0" />
          <span>{packInfo}</span>
        </div>
      )}

      {/* Same rule as on ProductCard, for the selected pack. The pack picker shows it too, but the picker is
          hidden when a product has only one pack. */}
      {isSoldOutForVisitor(activeVariant, priceSummary.offers) && (
        <span className="w-fit mt-0.5 rounded-md bg-[var(--danger-bg)] px-2 py-0.5 text-xs font-sans font-semibold text-[var(--danger-text)] border border-[var(--danger-border)]">
          Out of stock
        </span>
      )}
    </>
  );

  const redFlagBanner = (
    <RedFlagWarning
      flags={redFlags}
      mode="banner"
      hasIngredientData={hasIngredientData}
      listsTaurine={listsTaurine}
    />
  );

  return (
    <div className="container max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 flex flex-col gap-8 font-sans">
      {/* Three sections:
          1 = image, red-flag banner, nutrition table
          2 = name, price strip (2a) + everything else except store prices (2b)
          3 = store prices
          xl (1280px+): three columns [1 | 2a/2b | 3], section 3 pinned while scrolling.
          lg (1024-1279px): two columns [1 | 2a, 3, 2b].
          Below lg: one column ordered 2a, 3, 1, 2b (name and prices first). */}
      <div className="grid grid-cols-1 lg:grid-cols-12 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)_minmax(0,1fr)] lg:grid-rows-[auto_auto_1fr] xl:grid-rows-[auto_1fr] gap-6 lg:gap-x-10 items-start">
        {/* Section 1: image + nutrition */}
        <div className="max-lg:order-3 min-w-0 flex flex-col gap-4 lg:col-start-1 lg:col-span-5 lg:row-start-1 lg:row-span-3 xl:col-span-1 xl:row-span-2">
          {/* Big image card: lg+ only. Below lg the image is a thumbnail beside the name (section 2a). */}
          <div className="max-lg:hidden rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4 sm:p-5 shadow-[var(--shadow-soft-sm)] flex flex-col gap-3">
            {/* Top Badges Row (Classification pill omitted automatically if Unknown) */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-sans font-medium px-2.5 py-0.5 rounded-md bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] border border-[var(--border-hairline)]">
                  {category.name}
                </span>
                {isVegan && (
                  <span className="text-xs font-sans font-semibold px-2.5 py-0.5 rounded-md bg-[var(--accent-tint)] text-[var(--accent-primary)] border border-[var(--accent-border)]">
                    🌱 Vegan
                  </span>
                )}
              </div>

              {activeVariant?.protein_tier && (
                <ProteinTierBadge tier={activeVariant.protein_tier} size="md" />
              )}
            </div>

            {/* Neutral studio image frame. On devices with a mouse, hovering it flips the frame over
                to the nutrition facts (same Per serving / Per 100g choice as the table below). The
                hover target is this outer box, which doesn't move, so the flip can't flicker. */}
            <div className="group/flip relative w-full aspect-[4/3] max-h-[260px] sm:aspect-square sm:max-h-[380px] perspective-[1400px]">
              <div className="absolute inset-0 transform-3d transition-transform duration-[700ms] ease-[cubic-bezier(0.45,0.05,0.25,1)] motion-reduce:transition-none group-hover/flip:rotate-y-180">
                {/* Front: packaging photo */}
                <div className="absolute inset-0 rounded-xl bg-[var(--bg-surface-subtle)] p-4 sm:p-8 flex items-center justify-center overflow-hidden backface-hidden">
                  {imageUrl ? (
                    <div className="relative w-full h-full">
                      <ImageWithFallback
                        src={imageUrl}
                        alt={product.name}
                        fill
                        priority
                        className="object-contain object-center"
                        sizes="(max-width: 1024px) 100vw, 40vw"
                        fallback={noImage}
                      />
                    </div>
                  ) : (
                    noImage
                  )}
                </div>

                {/* Back: nutrition facts */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 flex flex-col overflow-hidden rounded-xl border border-[var(--accent-border)] bg-[var(--bg-surface)] p-4 sm:p-5 font-sans backface-hidden rotate-y-180"
                >
                  <div className="flex items-baseline justify-between gap-2 border-b-2 border-[var(--text-primary)] pb-2">
                    <span className="text-sm font-bold tracking-tight text-[var(--text-primary)]">
                      Nutrition Facts
                    </span>
                    <span className="text-xs text-[var(--text-muted)] truncate">
                      {flipNutritionBasis}
                    </span>
                  </div>
                  <dl className="flex-1 flex flex-col justify-between pt-1.5 text-[13px]">
                    {flipNutritionRows.map((row) => (
                      <div
                        key={row.label}
                        className={cn(
                          "flex items-baseline justify-between gap-3 border-b border-[var(--border-hairline)] last:border-b-0 py-0.5",
                          row.sub && "pl-3"
                        )}
                      >
                        <dt
                          className={
                            row.highlight
                              ? "font-semibold text-[var(--accent-primary)]"
                              : row.sub
                                ? "text-[var(--text-muted)]"
                                : "font-medium text-[var(--text-secondary)]"
                          }
                        >
                          {row.label}
                        </dt>
                        <dd
                          className={
                            row.highlight
                              ? "font-mono tabular-nums font-bold text-[var(--accent-primary)]"
                              : "font-mono tabular-nums font-medium text-[var(--text-primary)]"
                          }
                        >
                          {row.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </div>
            </div>

            {/* Clean Footer Specs */}
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] pt-1">
              <span>
                {liquid ? "Net Vol" : "Net Wt"}:{" "}
                <strong className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                  {amountText(activeVariant.net_weight_g)}
                </strong>
              </span>
              <span>
                Serving:{" "}
                <strong className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                  {amountText(activeVariant.serving_size_g)}
                </strong>
              </span>
            </div>
          </div>

          {redFlagBanner}

          {/* Nutrition Breakdown (macros), under the image */}
          <div className="flex flex-col gap-4 pt-2">
            <div className="flex flex-col gap-3">
              <div>
                <h2 className="font-heading text-lg sm:text-xl font-bold text-[var(--text-primary)] tracking-tight">
                  Nutritional Breakdown
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  From the product label, as listed by the brand. Always verify on the pack.
                </p>
              </div>

              <NutritionToggle
                mode={nutritionMode}
                onChange={setNutritionMode}
                servingSizeG={activeVariant?.serving_size_g}
                unit={amountUnit}
              />
            </div>

            <NutritionPanel variant={activeVariant} mode={nutritionMode} />
          </div>
        </div>

        {/* Section 2a: name + price strip */}
        <div className="max-lg:order-1 min-w-0 flex flex-col gap-6 lg:col-start-6 lg:col-span-7 lg:row-start-1 xl:col-start-2 xl:col-span-1">
          {/* Below lg: product image thumbnail beside the name, so the image is never below the fold */}
          <div className="flex items-start gap-3 sm:gap-4 lg:block">
            <div className="lg:hidden relative shrink-0 w-28 h-28 sm:w-36 sm:h-36 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] p-2 overflow-hidden flex items-center justify-center">
              {imageUrl ? (
                <div className="relative w-full h-full">
                  {/* Same src/sizes/priority as the lg+ image card, so the browser fetches one file for both */}
                  <ImageWithFallback
                    src={imageUrl}
                    alt={product.name}
                    fill
                    priority
                    className="object-contain object-center"
                    sizes="(max-width: 1024px) 100vw, 40vw"
                    fallback={
                      <span className="text-3xl" aria-hidden="true">
                        {category.icon}
                      </span>
                    }
                  />
                </div>
              ) : (
                <span className="text-3xl" aria-hidden="true">
                  {category.icon}
                </span>
              )}
            </div>

            <div className="flex flex-col gap-1.5 min-w-0 flex-1">
              {titleBlock}

              {/* Below lg the image card (with its badges and specs) is hidden, so the same facts show
                  here as one plain text line; items are joined by "·" via CSS, so a missing item
                  (no vegan tag, unknown tier) never leaves a stray separator. */}
              <div className="lg:hidden flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5 text-xs text-[var(--text-secondary)] [&>*+*]:before:content-['·'] [&>*+*]:before:mr-1.5 [&>*+*]:before:text-[var(--text-muted)]">
                <span>{category.name}</span>
                {isVegan && (
                  <span className="font-semibold text-[var(--accent-primary)]">🌱 Vegan</span>
                )}
                {activeVariant?.protein_tier && (
                  <ProteinTierBadge tier={activeVariant.protein_tier} variant="text" />
                )}
              </div>
              <p className="lg:hidden text-xs text-[var(--text-secondary)]">
                {liquid ? "Net Vol" : "Net Wt"}{" "}
                <strong className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                  {amountText(activeVariant.net_weight_g)}
                </strong>
                {" · "}Serving{" "}
                <strong className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                  {amountText(activeVariant.serving_size_g)}
                </strong>
              </p>

              {/* Description: here from lg up; on phones it moves below the store prices (section 2b) */}
              {product.description && (
                <p className="max-lg:hidden text-sm text-[var(--text-secondary)] leading-relaxed mt-1.5">
                  {product.description}
                </p>
              )}
            </div>
          </div>

          {/* Core Headline Metrics Strip */}
          <div className="grid grid-cols-3 divide-x divide-[var(--border-hairline)] p-4 sm:p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-sm)]">
            <OversizedMetric
              label={
                priceSummary.lowestPrice !== null && price !== null && price < activeVariant.mrp_inr
                  ? "Best Price"
                  : priceLabel(activeVariant) === "From"
                  ? "Best Price"
                  : priceLabel(activeVariant)
              }
              prefix="₹"
              value={price != null ? price.toLocaleString("en-IN") : "—"}
              size="lg"
              accent="primary"
              subtext={
                cheapestChannelLabel
                  ? hasDiscount
                    ? `${cheapestChannelLabel} · MRP ₹${activeVariant.mrp_inr.toLocaleString("en-IN")}`
                    : cheapestChannelLabel
                  : hasDiscount
                  ? `MRP ₹${activeVariant.mrp_inr.toLocaleString("en-IN")}`
                  : priceSummary.lowestPrice !== null || priceLabel(activeVariant) === "Price"
                  ? "Store price"
                  : "Retail MRP"
              }
              align="center"
            />

            <OversizedMetric
              label="Calories"
              value={headline.caloriesText}
              unit="kcal"
              size="lg"
              accent="primary"
              subtext={headline.subtext}
              align="center"
            />

            <OversizedMetric
              label={
                <>
                  Protein
                  <span className="hidden sm:inline"> ({headline.unitLabel})</span>
                </>
              }
              value={headline.proteinG}
              unit="g"
              size="lg"
              accent="emerald"
              subtext={headline.subtext}
              align="center"
            />
          </div>

        </div>

        {/* Section 3: store prices (own pinned column on xl; under the price strip below xl) */}
        <div className="max-lg:order-2 min-w-0 lg:col-start-6 lg:col-span-7 lg:row-start-2 xl:col-start-3 xl:col-span-1 xl:row-start-1 xl:row-span-2 xl:sticky xl:top-28">
          <RedirectButtons
            productId={product.id}
            redirectLinks={activeVariant?.redirect_links || []}
            variant={activeVariant}
            brandName={brand.name}
            productName={product.name}
            variantId={activeVariant?.id}
          />
        </div>

        {/* Section 2b: everything else except store prices */}
        <div className="max-lg:order-4 min-w-0 flex flex-col gap-6 lg:col-start-6 lg:col-span-7 lg:row-start-3 xl:col-start-2 xl:col-span-1 xl:row-start-2">
          {product.description && (
            <p className="lg:hidden text-sm text-[var(--text-secondary)] leading-relaxed">
              {product.description}
            </p>
          )}

          {/* Efficiency & Protein Density */}
          {!lowProtein && (
            <EfficiencyMeter
              costPerGram={priceSummary.effectiveCostPerGram}
              proteinDensityPct={activeVariant.protein_density_pct}
            />
          )}

          {/* Variant Selector */}
          <VariantSelector
            variants={variants}
            selectedIndex={selectedVariantIndex}
            onSelectIndex={setSelectedVariantIndex}
            isSoldOut={(variant) => isSoldOutForVisitor(variant, storePricesFor(variant).offers)}
          />

          {/* Constrained Inline Primary CTA + Companion Compare Control */}
          {/* Phones: full-width add button, then Compare + Open Cart sharing one row. sm+ keeps the inline row. */}
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
            <button
              type="button"
              onClick={handleCartClick}
              aria-label={isAdded ? "Remove from compare cart" : "Add to compare cart"}
              className={cn(
                "col-span-2 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-sans font-semibold text-sm cursor-pointer select-none transition-colors shadow-[var(--shadow-soft-sm)]",
                isAdded
                  ? "bg-[var(--accent-tint)] text-[var(--accent-primary)] border border-[var(--accent-border)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-text)] hover:border-[var(--danger-border)]"
                  : "bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-on-primary)]"
              )}
            >
              {isAdded ? (
                <>
                  <span>✓ In Compare Cart</span>
                </>
              ) : (
                <>
                  <svg
                    className="w-4 h-4 shrink-0"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="8" cy="21" r="1" />
                    <circle cx="19" cy="21" r="1" />
                    <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
                  </svg>
                  <span>Add to Compare Cart</span>
                </>
              )}
            </button>

            <Link
              href={compareLink}
              className={cn(
                "inline-flex items-center justify-center gap-2 px-3 sm:px-5 py-3 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] font-sans text-sm font-semibold transition-colors shadow-[var(--shadow-soft-sm)]",
                !isAdded && "col-span-2"
              )}
            >
              <span aria-hidden="true">⚖️</span>
              <span>
                Compare<span className="max-sm:hidden"> Side-by-Side</span>
              </span>
            </Link>

            {isAdded && (
              <button
                type="button"
                onClick={openCart}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-[var(--bg-surface-subtle)] hover:bg-[var(--border-hairline)] text-[var(--text-primary)] border border-[var(--border-hairline)] font-sans text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
              >
                <span>Open Cart</span>
                <span aria-hidden="true">→</span>
              </button>
            )}
          </div>

          <ProductViewTracker productId={product.id} variantId={activeVariant?.id} />

          {(category?.slug === "adult-nutrition" ||
            activeVariant?.dietary_tags?.includes("diabetic-friendly") ||
            product.name.toLowerCase().includes("kids") ||
            product.name.toLowerCase().includes("junior") ||
            product.description?.toLowerCase().includes("medical nutrition") ||
            product.description?.toLowerCase().includes("diabetic care")) && <HealthDisclaimer />}

          <GenuineCheckCard
            brandName={brand.name}
            brandStoreUrl={activeVariant.redirect_links?.find((link) => link.platform === "d2c")?.url}
          />

          {/* Label Red-Flag Breakdown Section */}
          <div className="flex flex-col gap-3.5 pt-4 border-t border-[var(--border-hairline)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-heading text-lg sm:text-xl font-bold text-[var(--text-primary)] tracking-tight">
                Label Red-Flag Check
              </h2>
              <span className="text-xs text-[var(--text-muted)]">
                Automated scan of the ingredient list
              </span>
            </div>

            <RedFlagWarning
              flags={redFlags}
              mode="clinical-deck"
              hasIngredientData={hasIngredientData}
            />
          </div>

          {/* Protein Quality & Ingredients Deck */}
          <div className="flex flex-col gap-5 pt-4 border-t border-[var(--border-hairline)]">
            <LabReportPanel reports={testReports} variant={activeVariant} />

            <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex flex-col gap-3.5 shadow-[var(--shadow-soft-sm)]">
              <h3 className="text-xs uppercase tracking-wider text-[var(--text-muted)] font-semibold">
                Protein Source
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="flex flex-col gap-1 p-3.5 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)]">
                  <span className="text-[var(--text-muted)] uppercase text-[10px] font-semibold tracking-wider">
                    Primary Protein Source
                  </span>
                  <span className="text-[var(--text-primary)] font-semibold text-sm">
                    {activeVariant?.primary_protein_source || "Not Specified"}
                  </span>
                </div>

                <div className="flex flex-col gap-1 p-3.5 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)]">
                  <span className="text-[var(--text-muted)] uppercase text-[10px] font-semibold tracking-wider">
                    Added Amino Acids
                  </span>
                  <span
                    className={cn(
                      "font-semibold text-sm",
                      activeVariant?.has_added_free_form_aminos
                        ? "text-[var(--warning-text)]"
                        : "text-[var(--text-primary)]"
                    )}
                  >
                    {!hasIngredientData
                      ? "No ingredient list available"
                      : activeVariant?.has_added_free_form_aminos
                      ? "Listed on the label"
                      : listsTaurine
                      ? "Taurine (listed on the label)"
                      : "None listed on the label"}
                  </span>
                </div>
              </div>
            </div>

            {/* Complete Ingredient Deck */}
            <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex flex-col gap-3 shadow-[var(--shadow-soft-sm)]">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs uppercase tracking-wider text-[var(--text-muted)] font-semibold">
                  Ingredient Deck (
                  <span className="font-mono tabular-nums">
                    {activeVariant?.ingredient_list.length || 0}
                  </span>
                  )
                </h3>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Flagged additives highlighted in red
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {activeVariant?.ingredient_list.map((ing, idx) => {
                  const isFlagged = redFlags.some(
                    (rf) =>
                      rf.matched_ingredient &&
                      ing.toLowerCase().includes(rf.matched_ingredient.toLowerCase())
                  );

                  return (
                    <span
                      key={idx}
                      className={cn(
                        "px-2.5 py-1 rounded-lg text-xs font-sans transition-colors",
                        isFlagged
                          ? "bg-[var(--danger-bg)] text-[var(--danger-text)] border border-[var(--danger-border)] font-semibold"
                          : "bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] border border-[var(--border-hairline)]"
                      )}
                    >
                      {ing}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Declared Allergens & Dietary Profile */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex flex-col gap-2 shadow-[var(--shadow-soft-sm)]">
                <span className="text-xs uppercase tracking-wider text-[var(--text-muted)] font-semibold">
                  Declared Allergens
                </span>
                <div className="flex flex-wrap gap-1.5 mt-0.5">
                  {activeVariant?.allergens.length ? (
                    activeVariant.allergens.map((a) => (
                      <span
                        key={a}
                        className="px-2.5 py-1 rounded-lg text-xs font-medium bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] border border-[var(--border-hairline)]"
                      >
                        {a}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-[var(--text-secondary)]">
                      {hasAllergenData(activeVariant) ? "None declared" : "Allergen info missing"}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[var(--text-muted)] leading-relaxed mt-1">
                  From the label, and it can be incomplete. If you have an allergy, always check the
                  pack.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex flex-col gap-2 shadow-[var(--shadow-soft-sm)]">
                <span className="text-xs uppercase tracking-wider text-[var(--text-muted)] font-semibold">
                  Dietary Profile (As Labelled)
                </span>
                <div className="flex flex-wrap gap-1.5 mt-0.5">
                  {activeVariant?.dietary_tags.length ? (
                    activeVariant.dietary_tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2.5 py-1 rounded-lg text-xs font-medium bg-[var(--accent-tint)] text-[var(--accent-primary)] border border-[var(--accent-border)]"
                      >
                        {tag}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-[var(--text-muted)]">No dietary tags listed</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Add-to-compare bar for every layout (phones, 2-column laptops, 3-column wide screens).
          It is sticky (not fixed) as the last item of this page, so it stays at the bottom of the screen
          while scrolling the product and stops above the footer instead of covering it.
          MobileCompareBar hides itself on product pages so the two bars never overlap on phones. */}
      <div className="sticky bottom-3 sm:bottom-4 z-40 rounded-2xl bg-[var(--glass-bg)] backdrop-blur-md border border-[var(--border-hairline)] shadow-[var(--shadow-soft-xl)] select-none">
        <div className="px-3 sm:px-5 py-2.5 sm:py-3 flex items-center gap-2 sm:gap-4">
          <div className="max-sm:hidden flex flex-col min-w-0 flex-1">
            <span className="text-[11px] uppercase tracking-wider font-semibold text-[var(--text-muted)] truncate">
              {brand.name}
            </span>
            <span className="font-heading text-sm font-bold text-[var(--text-primary)] truncate">
              {baseName}
              {packInfo && (
                <span className="font-sans font-medium text-[var(--text-secondary)]"> · {packInfo}</span>
              )}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-3 shrink-0 max-sm:mr-auto">
            <span className="font-mono tabular-nums text-base sm:text-lg font-extrabold text-[var(--text-primary)] leading-tight">
              {price != null ? `₹${price.toLocaleString("en-IN")}` : "—"}
            </span>
            {!lowProtein && priceSummary.effectiveCostPerGram != null && (
              <span className="font-mono tabular-nums text-[11px] sm:text-xs font-bold text-[var(--accent-primary)]">
                {formatPricePerGram(priceSummary.effectiveCostPerGram)}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleCartClick}
            aria-label={isAdded ? "Remove from compare cart" : "Add to compare cart"}
            className={cn(
              "shrink-0 inline-flex items-center justify-center gap-2 h-11 px-4 sm:px-5 rounded-xl font-sans font-semibold text-sm cursor-pointer touch-manipulation transition-colors",
              isAdded
                ? "bg-[var(--accent-tint)] text-[var(--accent-primary)] border border-[var(--accent-border)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-text)] hover:border-[var(--danger-border)]"
                : "bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-on-primary)]"
            )}
          >
            {isAdded ? (
              <>
                <span className="sm:hidden">✓ In Compare</span>
                <span className="max-sm:hidden">✓ In Compare Cart</span>
              </>
            ) : (
              <>
                <span className="sm:hidden">+ Add to Compare</span>
                <span className="max-sm:hidden">+ Add to Compare Cart</span>
              </>
            )}
          </button>

          {isAdded && (
            <button
              type="button"
              onClick={openCart}
              className="shrink-0 inline-flex items-center gap-1.5 h-11 px-3 sm:px-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer touch-manipulation transition-colors"
            >
              <span className="sm:hidden">Cart</span>
              <span className="max-sm:hidden">Open Cart</span>
              <span aria-hidden="true">→</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
