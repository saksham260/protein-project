"use client";

import React, { useState } from "react";
import { ImageWithFallback } from "@/components/ui/ImageWithFallback";
import Link from "next/link";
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
import { PLATFORM_INFO } from "@/lib/constants";
import { priceLabel } from "@/lib/metrics";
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
  const totalCaloriesPack = activeVariant?.calories_kcal != null
    ? Math.round(activeVariant.calories_kcal * (activeVariant.servings_per_pack || 1)).toLocaleString("en-IN")
    : "—";
  const totalProteinPack = activeVariant
    ? (activeVariant.protein_g * (activeVariant.servings_per_pack || 1)).toFixed(0)
    : "—";

  const noImage = (
    <div className="flex flex-col items-center justify-center text-center p-8 gap-3">
      <span className="text-7xl">{category.icon}</span>
      <span className="text-xs uppercase font-mono tracking-widest text-[#A1A1AA]">
        {brand.name}
      </span>
    </div>
  );

  if (!activeVariant) {
    return (
      <div className="container max-w-xl mx-auto px-4 py-24 flex flex-col items-center text-center gap-4">
        <h1 className="text-2xl font-black text-white tracking-tight">{product.name}</h1>
        <p className="text-sm text-[#A1A1AA]">This product has no pack sizes listed right now.</p>
        <Link href="/explore" className="text-xs font-mono font-bold text-[#D97706] hover:underline">
          Browse all products →
        </Link>
      </div>
    );
  }

  return (
    <div className="container max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 md:py-16 flex flex-col gap-12">
      {/* Minimalist Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs font-mono text-zinc-500">
        <Link href="/" className="hover:text-white transition-colors">
          Home
        </Link>
        <span>/</span>
        <Link href="/explore" className="hover:text-white transition-colors">
          Explore
        </Link>
        <span>/</span>
        <Link href={`/category/${category.slug}`} className="hover:text-white transition-colors">
          {category.name}
        </Link>
        <span>/</span>
        <span className="text-zinc-200 font-bold">{product.name}</span>
      </nav>

      {/* Asymmetrical Split-Screen Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start">
        {/* Left Side: Product Image */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 flex flex-col gap-6">
          <div className="relative w-full h-[380px] sm:h-[480px] rounded-3xl bg-[#121215] border border-[#27272A] flex items-center justify-center overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.85)]">
            {imageUrl ? (
              <ImageWithFallback
                src={imageUrl}
                alt={product.name}
                fill
                priority
                className="object-cover object-center transition-transform duration-700 hover:scale-105"
                sizes="(max-width: 1024px) 100vw, 42vw"
                fallback={noImage}
              />
            ) : (
              noImage
            )}

            {/* Subtle Vignette */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent pointer-events-none" />

            {/* Top Category & Vegan Badge */}
            <div className="absolute top-5 left-5 z-10 flex items-center gap-2">
              <span className="text-xs font-mono px-3 py-1 rounded-full bg-[#27272A]/90 text-[#E4E4E7] border border-[#3F3F46] shadow-sm backdrop-blur-sm">
                {category.name}
              </span>
              {(product.is_vegan || activeVariant?.dietary_tags?.some((t) => t.toLowerCase() === "vegan")) && (
                <span className="text-xs font-mono font-bold px-3 py-1 rounded-full bg-emerald-950/90 text-emerald-400 border border-emerald-600/50 shadow-sm backdrop-blur-sm flex items-center gap-1.5">
                  🌱 Vegan
                </span>
              )}
            </div>

            {/* Top Right Tier Badge */}
            {activeVariant?.protein_tier && (
              <div className="absolute top-5 right-5 z-10">
                <ProteinTierBadge tier={activeVariant.protein_tier} size="md" />
              </div>
            )}

            {/* Bottom Specs */}
            <div className="absolute bottom-5 left-5 right-5 z-10 flex items-center justify-between pointer-events-none">
              <span className="px-3 py-1 rounded-full bg-[#27272A]/90 text-xs font-mono text-[#E4E4E7] border border-[#3F3F46]">
                Net Wt: {activeVariant?.net_weight_g}g
              </span>
              <span className="px-3 py-1 rounded-full bg-[#27272A]/90 text-xs font-mono text-[#E4E4E7] border border-[#3F3F46]">
                Serving: {activeVariant?.serving_size_g}g
              </span>
            </div>
          </div>

          {/* Clinical Formulation Warning Banner */}
          <RedFlagWarning flags={redFlags} mode="banner" hasIngredientData={hasIngredientData} />
        </div>

        {/* Right Side: Data, Metrics, Actions */}
        <div className="lg:col-span-7 flex flex-col gap-8">
          {/* Brand & Title Header */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <span className="text-sm sm:text-base font-mono uppercase tracking-wider text-[#F59E0B] font-bold">
                {brand.name}
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-white tracking-tight">
                {baseName}
              </h1>
              {packInfo && (
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-sm sm:text-base font-bold text-[#F59E0B] font-mono w-fit tracking-wide shadow-sm">
                  <span className="w-2 h-2 rounded-full bg-[#F59E0B] shrink-0" />
                  {packInfo}
                </div>
              )}
            </div>

            {product.description && (
              <p className="text-sm text-[#A1A1AA] leading-relaxed mt-1 font-sans">
                {product.description}
              </p>
            )}
          </div>

          {/* OVERSIZED CORE METRICS DISPLAY */}
          <div className="grid grid-cols-3 gap-2 sm:gap-4 p-3.5 sm:p-6 rounded-2xl sm:rounded-3xl bg-[#18181B] border border-[#27272A] shadow-[0_12px_40px_rgba(0,0,0,0.6)]">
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
              accent="white"
              subtext={
                cheapestChannelLabel
                  ? hasDiscount
                    ? `${cheapestChannelLabel} · MRP ₹${activeVariant.mrp_inr.toLocaleString("en-IN")}`
                    : cheapestChannelLabel
                  : hasDiscount
                  ? `MRP ₹${activeVariant.mrp_inr.toLocaleString("en-IN")}`
                  : priceSummary.lowestPrice !== null || priceLabel(activeVariant) === "Price"
                  ? "Store price"
                  : "Retail Price"
              }
              align="center"
              labelClassName="text-[#F59E0B] font-bold"
            />

            <OversizedMetric
              label="Calories"
              value={totalCaloriesPack}
              unit="kcal"
              size="lg"
              accent="white"
              subtext={activeVariant?.net_weight_g ? `${activeVariant.net_weight_g}g pack` : "Total Calories"}
              align="center"
              labelClassName="text-[#F59E0B] font-bold"
            />

            <OversizedMetric
              label="Protein"
              value={totalProteinPack}
              unit="g"
              size="lg"
              accent="white"
              subtext={activeVariant?.net_weight_g ? `${activeVariant.net_weight_g}g pack` : "Total Protein"}
              align="center"
              labelClassName="text-[#F59E0B] font-bold"
            />
          </div>

          {/* The site's headline numbers: what a gram of protein costs, and how lean the product is */}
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

          {/* Add to Cart / Shortlist Action */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <button
              type="button"
              onClick={handleCartClick}
              aria-label={isAdded ? "Remove from cart" : "Add to cart"}
              className={cn(
                "flex-1 flex items-center justify-center gap-2.5 px-6 py-4 rounded-2xl font-sans font-bold text-sm sm:text-base cursor-pointer select-none transition-all duration-300 ease-out active:scale-[0.98] shadow-lg",
                isAdded
                  ? "bg-[#DC2626]/15 hover:bg-[#DC2626]/25 text-[#EF4444] border border-[#EF4444]/40 shadow-[0_0_20px_rgba(239,68,68,0.2)]"
                  : "bg-gradient-to-r from-[#D97706] to-[#F59E0B] hover:brightness-110 text-black border border-[#F59E0B]/50 shadow-[0_0_24px_rgba(217,119,6,0.3)]"
              )}
            >
              {isAdded ? (
                <>
                  <svg
                    className="w-5 h-5 stroke-[2.5] shrink-0"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                  <span>Remove from Cart</span>
                </>
              ) : (
                <>
                  <svg
                    className="w-5 h-5 shrink-0"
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
                  <span>Add to Cart</span>
                </>
              )}
            </button>

            {isAdded && (
              <button
                type="button"
                onClick={openCart}
                className="px-5 py-4 rounded-2xl bg-[#1C1916] hover:bg-[#26221E] text-[#F5F2EB] border border-[#332D27] hover:border-[#D97706]/50 font-mono text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all duration-300 shadow-md cursor-pointer"
              >
                <span>View Cart</span>
                <span>→</span>
              </button>
            )}
          </div>

          {/* Purchase Section with Cheapest in Neon Yellow */}
          <ProductViewTracker productId={product.id} variantId={activeVariant?.id} />
          {(category?.slug === "adult-nutrition" ||
            activeVariant?.dietary_tags?.includes("diabetic-friendly") ||
            product.name.toLowerCase().includes("kids") ||
            product.name.toLowerCase().includes("junior") ||
            product.description?.toLowerCase().includes("medical nutrition") ||
            product.description?.toLowerCase().includes("diabetic care")) && (
            <HealthDisclaimer />
          )}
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

          {/* Nutrition Panel with iOS-style Segmented Toggle */}
          <div className="flex flex-col gap-4 pt-4 border-t border-[#27272A]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-white tracking-tight">
                  Nutritional Breakdown
                </h2>
                <p className="text-xs font-mono text-[#A1A1AA]">
                  From the product label, as listed by the brand. Check the pack.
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
          <div className="flex flex-col gap-4 pt-6 border-t border-[#27272A]">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-white tracking-tight">
                Label Red-Flag Check
              </h2>
              <span className="text-xs font-mono text-[#A1A1AA]">
                Automated scan of the ingredient list
              </span>
            </div>

            <RedFlagWarning flags={redFlags} mode="clinical-deck" hasIngredientData={hasIngredientData} />
          </div>

          {/* Protein Quality & Ingredients Deck */}
          <div className="flex flex-col gap-6 pt-6 border-t border-[#27272A]">
            <LabReportPanel reports={testReports} variant={activeVariant} />

            <div className="p-6 rounded-3xl bg-[#18181B] border border-[#27272A] flex flex-col gap-4 shadow-[0_12px_40px_rgba(0,0,0,0.6)]">
              <h3 className="text-xs font-mono uppercase tracking-widest text-[#A1A1AA] font-bold">
                Protein Source
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
                <div className="flex flex-col gap-1 p-4 rounded-2xl bg-[#27272A]/60 border border-[#27272A]">
                  <span className="text-[#A1A1AA] uppercase text-[10px]">Primary Protein Source</span>
                  <span className="text-white font-bold text-sm">
                    {activeVariant?.primary_protein_source || "Not Specified"}
                  </span>
                </div>

                <div className="flex flex-col gap-1 p-4 rounded-2xl bg-[#27272A]/60 border border-[#27272A]">
                  <span className="text-[#A1A1AA] uppercase text-[10px]">Added Amino Acids</span>
                  <span
                    className={`font-bold text-sm ${
                      activeVariant?.has_added_free_form_aminos
                        ? "text-[#F59E0B]"
                        : "text-[#E4E4E7]"
                    }`}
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
            <div className="p-6 rounded-3xl bg-[#18181B] border border-[#27272A] flex flex-col gap-3 shadow-[0_12px_40px_rgba(0,0,0,0.6)]">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-mono uppercase tracking-widest text-[#A1A1AA] font-bold">
                  Ingredient Deck ({activeVariant?.ingredient_list.length || 0})
                </h3>
                <span className="text-[10px] font-mono text-[#A1A1AA]">
                  Flagged items highlighted in Red
                </span>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {activeVariant?.ingredient_list.map((ing, idx) => {
                  const isFlagged = redFlags.some(
                    (rf) =>
                      rf.matched_ingredient &&
                      ing.toLowerCase().includes(rf.matched_ingredient.toLowerCase())
                  );

                  return (
                    <span
                      key={idx}
                      className={`px-3 py-1.5 rounded-full text-xs font-mono transition-colors ${
                        isFlagged
                          ? "bg-[#EF4444]/15 text-[#F87171] border border-[#EF4444]/30 font-bold"
                          : "bg-[#27272A] text-[#E4E4E7] border border-[#3F3F46]"
                      }`}
                    >
                      {ing}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Declared Allergens & Dietary Profile */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-6 rounded-3xl bg-[#18181B] border border-[#27272A] flex flex-col gap-2 shadow-[0_12px_40px_rgba(0,0,0,0.6)]">
                <span className="text-xs font-mono uppercase tracking-widest text-[#A1A1AA] font-bold">
                  Declared Allergens
                </span>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {activeVariant?.allergens.length ? (
                    activeVariant.allergens.map((a) => (
                      <span
                        key={a}
                        className="px-2.5 py-1 rounded-full text-xs font-mono bg-[#27272A] text-[#E4E4E7] border border-[#3F3F46]"
                      >
                        {a}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs font-mono text-[#A1A1AA]">
                      {hasAllergenData(activeVariant) ? "None declared" : "Allergen info missing"}
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-sans text-[#A1A1AA] leading-relaxed mt-1">
                  From the label, and it can be incomplete. If you have an allergy, always check the pack.
                </p>
              </div>

              <div className="p-6 rounded-3xl bg-[#18181B] border border-[#27272A] flex flex-col gap-2 shadow-[0_12px_40px_rgba(0,0,0,0.6)]">
                <span className="text-xs font-mono uppercase tracking-widest text-[#A1A1AA] font-bold">
                  Dietary Profile (As Labelled)
                </span>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {activeVariant?.dietary_tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2.5 py-1 rounded-full text-xs font-mono bg-[#27272A] text-[#E4E4E7] border border-[#3F3F46]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
