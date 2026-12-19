"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ImageWithFallback } from "@/components/ui/ImageWithFallback";
import { ProductWithVariants, TestReport } from "@/types/product";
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
import { headlineNutrition, priceLabel } from "@/lib/metrics";
import { resolveVariantStorePrices } from "@/lib/redirect";
import { splitProductName, cn, getPreferredDefaultVariantIndex } from "@/lib/utils";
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
  const locationPrices = getForVariant(activeVariant?.id);
  const amazonOverride = getAmazonOverride(activeVariant?.id);
  const priceSummary = resolveVariantStorePrices(activeVariant, locationPrices, {
    brandName: brand.name,
    productName: product.name,
    amazonOverride,
  });

  const price = activeVariant ? priceSummary.effectiveSellingPrice : null;
  const hasDiscount = Boolean(activeVariant && price !== null && price < activeVariant.mrp_inr);
  const cheapestChannelLabel =
    priceSummary.hasComparison && priceSummary.cheapestOffer
      ? `Cheapest on ${PLATFORM_INFO[priceSummary.cheapestOffer.platform].name}`
      : null;
  const hasIngredientData = Boolean(activeVariant?.ingredient_list.length);

  // Unified headline protein & calorie figures matching ProductCard
  const headline = headlineNutrition(activeVariant, category.slug);

  const isVegan = Boolean(
    product.is_vegan || activeVariant?.dietary_tags?.some((t) => t.toLowerCase() === "vegan")
  );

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

  // Brand, name and pack line. Below lg (single-column layout) it renders above the image so the
  // name and price are on the first screen; on desktop it renders at the top of the right column.
  const titleBlock = (
    <>
      <span className="text-xs sm:text-sm font-sans uppercase tracking-wider text-[var(--accent-primary)] font-semibold">
        {brand.name}
      </span>

      <h1 className="font-heading text-2xl sm:text-3xl md:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight leading-tight">
        {baseName}
      </h1>

      {packInfo && (
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] text-xs sm:text-sm font-sans font-semibold text-[var(--text-secondary)] w-fit mt-0.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)] shrink-0" />
          <span>{packInfo}</span>
        </div>
      )}
    </>
  );

  const redFlagBanner = (
    <RedFlagWarning flags={redFlags} mode="banner" hasIngredientData={hasIngredientData} />
  );

  return (
    <div className="container max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 flex flex-col gap-8 font-sans">
      {/* Split-Screen Studio Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Left Side: Studio Framed Product Image */}
        <div className="lg:col-span-5 lg:sticky lg:top-28 flex flex-col gap-4">
          <div className="lg:hidden flex flex-col gap-1.5">{titleBlock}</div>

          <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4 sm:p-5 shadow-[var(--shadow-soft-sm)] flex flex-col gap-3">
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

            {/* Neutral Studio Image Frame */}
            <div className="relative w-full aspect-[4/3] max-h-[260px] sm:aspect-square sm:max-h-[380px] rounded-xl bg-[var(--bg-surface-subtle)] p-4 sm:p-8 flex items-center justify-center overflow-hidden">
              {imageUrl ? (
                <div className="relative w-full h-full">
                  <ImageWithFallback
                    src={imageUrl}
                    alt={product.name}
                    fill
                    priority
                    className="object-contain object-center transition-transform duration-300 hover:scale-105"
                    sizes="(max-width: 1024px) 100vw, 40vw"
                    fallback={noImage}
                  />
                </div>
              ) : (
                noImage
              )}
            </div>

            {/* Clean Footer Specs */}
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] pt-1">
              <span>
                Net Wt:{" "}
                <strong className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                  {activeVariant.net_weight_g}g
                </strong>
              </span>
              <span>
                Serving:{" "}
                <strong className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                  {activeVariant.serving_size_g}g
                </strong>
              </span>
            </div>
          </div>

          <div className="hidden lg:block">{redFlagBanner}</div>
        </div>

        {/* Right Side: Data, Metrics, Actions */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          {/* Brand & Title Header (desktop; phones and tablets show titleBlock above the image) */}
          <div
            className={
              product.description ? "flex flex-col gap-1.5" : "hidden lg:flex flex-col gap-1.5"
            }
          >
            <div className="hidden lg:flex flex-col gap-1.5">{titleBlock}</div>

            {product.description && (
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed mt-1.5">
                {product.description}
              </p>
            )}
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
              value={headline.proteinG || "—"}
              unit={headline.proteinG ? "g" : undefined}
              size="lg"
              accent="emerald"
              subtext={headline.subtext}
              align="center"
            />
          </div>

          {/* Below lg the red-flag banner follows the price strip instead of the image */}
          <div className="lg:hidden">{redFlagBanner}</div>

          {/* Efficiency & Protein Density */}
          <EfficiencyMeter
            costPerGram={priceSummary.effectiveCostPerGram}
            proteinDensityPct={activeVariant.protein_density_pct}
          />

          {/* Variant Selector */}
          <VariantSelector
            variants={variants}
            selectedIndex={selectedVariantIndex}
            onSelectIndex={setSelectedVariantIndex}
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

          {/* Stacked Single-Column Purchase Channels */}
          <RedirectButtons
            productId={product.id}
            redirectLinks={activeVariant?.redirect_links || []}
            variant={activeVariant}
            brandName={brand.name}
            productName={product.name}
            variantId={activeVariant?.id}
          />

          <GenuineCheckCard
            brandName={brand.name}
            brandStoreUrl={activeVariant.redirect_links?.find((link) => link.platform === "d2c")?.url}
          />

          {/* Nutrition Breakdown */}
          <div className="flex flex-col gap-4 pt-4 border-t border-[var(--border-hairline)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
              />
            </div>

            <NutritionPanel variant={activeVariant} mode={nutritionMode} />
          </div>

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
    </div>
  );
};
