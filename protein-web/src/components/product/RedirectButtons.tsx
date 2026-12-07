"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AvailabilitySummary,
  ProductVariant,
  QuickCommercePlatform,
  RedirectLink,
} from "@/types/product";
import {
  isQuickCommercePlatform,
  ResolvedStoreOffer,
  resolveVariantStorePrices,
} from "@/lib/redirect";
import { cn, formatPrice } from "@/lib/utils";
import { AMAZON_DISCLOSURE, PLATFORM_INFO } from "@/lib/constants";
import { usePincode } from "@/hooks/usePincode";
import { useLivePriceRefresh, useLocationPrices } from "@/hooks/useLocationPrices";
import {
  getAvailabilitySummaries,
  isReportedAvailable,
  MIN_REPORTS_TO_TRUST,
  reportAvailability,
} from "@/lib/availability";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { useAuth } from "@/context/AuthContext";
import { logActivity, logOutboundClick } from "@/lib/activity";
import { PincodeInput } from "@/components/location/PincodeInput";

export interface RedirectButtonsProps {
  redirectLinks: RedirectLink[];
  brandName: string;
  productName: string;
  variant?: ProductVariant;
  variantId?: string;
  /** When set, clicks through to a purchase page are saved to the signed-in user's activity. */
  productId?: string;
}

function availabilitySubtitle(summary: AvailabilitySummary | undefined, pincode: string): string {
  if (!pincode) return "Enter pincode above for exact local price";
  if (!summary) return `See local price · no stock reports near ${pincode} yet`;
  const counts = `${summary.yes_count} yes / ${summary.no_count} no`;
  if (isReportedAvailable(summary)) return `Reported in stock near you (${counts})`;
  return summary.yes_count + summary.no_count < MIN_REPORTS_TO_TRUST
    ? `Too few reports near you so far (${counts})`
    : `Reported unavailable near you (${counts})`;
}

function offerSubtitle(
  offer: ResolvedStoreOffer,
  summary: AvailabilitySummary | undefined,
  pincode: string
): string {
  if (offer.inStock === false) {
    return offer.price !== null
      ? `Out of stock · ${formatPrice(offer.price)}`
      : "Out of stock";
  }

  if (offer.price !== null) {
    return offer.deliveryEta
      ? `${formatPrice(offer.price)} · ⚡ ${offer.deliveryEta}`
      : formatPrice(offer.price);
  }

  if (isQuickCommercePlatform(offer.platform)) {
    const avail = availabilitySubtitle(summary, pincode);
    return offer.deliveryEta ? `⚡ ${offer.deliveryEta} · ${avail}` : avail;
  }

  return "See current price";
}

export const RedirectButtons: React.FC<RedirectButtonsProps> = ({
  redirectLinks = [],
  brandName,
  productName,
  variant,
  variantId,
  productId,
}) => {
  const { user } = useAuth();
  const { pincode } = usePincode();
  const { getForVariant, getAmazonOverride } = useLocationPrices();
  const resolvedVariantId = variantId ?? variant?.id;
  const locationPrices = getForVariant(resolvedVariantId);
  const amazonOverride = getAmazonOverride(resolvedVariantId);
  const { isRefreshing } = useLivePriceRefresh([resolvedVariantId]);

  const [summaries, setSummaries] = useState<AvailabilitySummary[]>([]);
  const [askFor, setAskFor] = useState<QuickCommercePlatform | null>(null);
  const [thanked, setThanked] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const canReport = Boolean(resolvedVariantId) && isSupabaseConfigured();

  useEffect(() => {
    if (!resolvedVariantId || !pincode) return;
    let isMounted = true;
    getAvailabilitySummaries([resolvedVariantId], pincode).then((data) => {
      if (isMounted) setSummaries(data);
    });
    return () => {
      isMounted = false;
    };
  }, [resolvedVariantId, pincode, refreshKey]);

  const effectiveVariant = useMemo<ProductVariant>(
    () =>
      variant
        ? { ...variant, redirect_links: redirectLinks }
        : ({
            id: resolvedVariantId ?? "variant",
            product_id: productId ?? "product",
            variant_name: productName,
            slug: productName,
            sku: null,
            barcode_ean: null,
            mrp_inr: 0,
            net_weight_g: 0,
            serving_size_g: 0,
            servings_per_pack: 1,
            serving_size_label: null,
            calories_kcal: 0,
            protein_g: 0,
            total_fat_g: 0,
            saturated_fat_g: 0,
            trans_fat_g: 0,
            cholesterol_mg: 0,
            total_carbs_g: 0,
            dietary_fiber_g: 0,
            total_sugars_g: 0,
            added_sugars_g: 0,
            sodium_mg: 0,
            additional_nutrients: {},
            ingredient_list: [],
            ingredient_deck_raw: [],
            allergens: [],
            dietary_tags: [],
            primary_protein_source: null,
            protein_tier: null,
            has_added_free_form_aminos: false,
            cost_per_g_protein: null,
            protein_density_pct: null,
            true_net_carbs_g: null,
            image_url: null,
            is_active: true,
            last_verified_at: "",
            created_at: "",
            updated_at: "",
            redirect_links: redirectLinks,
          } as ProductVariant),
    [variant, redirectLinks, resolvedVariantId, productId, productName]
  );

  const priceSummary = useMemo(
    () =>
      resolveVariantStorePrices(effectiveVariant, locationPrices, {
        brandName,
        productName,
        amazonOverride,
      }),
    [effectiveVariant, locationPrices, brandName, productName, amazonOverride]
  );

  const answer = async (isAvailable: boolean) => {
    if (!askFor || !resolvedVariantId || !pincode) return;
    const ok = await reportAvailability(resolvedVariantId, askFor, pincode, isAvailable);
    setAskFor(null);
    setThanked(ok);
    if (ok) setRefreshKey((k) => k + 1);
  };

  return (
    <div className="flex flex-col gap-4 p-6 rounded-3xl bg-[#18181B] border border-[#27272A] shadow-[0_12px_40px_rgba(0,0,0,0.6)]">
      <div className="flex items-center justify-between border-b border-[#27272A] pb-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono uppercase tracking-widest text-[#A1A1AA] font-bold">
            Purchase Channels
          </span>
          {isRefreshing && (
            <span className="inline-flex items-center gap-1.5 text-[10px] font-mono text-[#34D399]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#34D399] animate-pulse" aria-hidden="true" />
              <span>Checking live prices…</span>
            </span>
          )}
        </div>
        <span className="text-[11px] font-mono text-zinc-500">
          Opens the store&apos;s site
        </span>
      </div>

      <PincodeInput />

      <div className={cn("grid grid-cols-1 gap-3.5", priceSummary.offers.length > 1 && "sm:grid-cols-2")}>
        {priceSummary.offers.map((offer) => {
          const summary = pincode ? summaries.find((s) => s.platform === offer.platform) : undefined;
          const subtitle = offerSubtitle(offer, summary, pincode);
          const isOutOfStock = offer.inStock === false;

          const displayTitle =
            offer.platform === "d2c"
              ? `${brandName} Official Store`
              : offer.isSearchUrl && offer.price === null
              ? `Search on ${PLATFORM_INFO[offer.platform].name}`
              : PLATFORM_INFO[offer.platform].name;

          const actionLabel = isOutOfStock
            ? "Check"
            : offer.isSearchUrl && offer.price === null
            ? "Search"
            : "Buy";

          return (
            <a
              key={offer.platform}
              href={offer.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                void logOutboundClick({
                  productId,
                  variantId: resolvedVariantId,
                  platform: offer.platform,
                });
                if (user && productId) {
                  void logActivity(user.id, {
                    productId,
                    variantId: resolvedVariantId,
                    eventType: "purchase_click",
                    platform: offer.platform,
                  });
                }
                if (isQuickCommercePlatform(offer.platform) && canReport) {
                  setAskFor(offer.platform);
                  setThanked(false);
                }
              }}
              className={cn(
                "relative flex items-center justify-between p-4 rounded-2xl border select-none cursor-pointer group active:scale-[0.98] transition-all duration-300 ease-out",
                offer.isCheapest
                  ? "bg-[#10B981] text-black border-[#10B981] shadow-[0_0_24px_rgba(16,185,129,0.25)] md:hover:bg-[#26221E] md:hover:text-[#F5F2EB] md:hover:border-[#D97706]/50 md:hover:shadow-[0_0_16px_rgba(217,119,6,0.18),0_2px_8px_rgba(0,0,0,0.4)]"
                  : isOutOfStock
                  ? "bg-[#1F1F23]/80 text-zinc-400 border-dashed border-[#3F3F46]/80 opacity-80 md:hover:opacity-100 md:hover:bg-[#26221E] md:hover:text-[#F5F2EB] md:hover:border-[#D97706]/40"
                  : "bg-[#27272A] text-white border-[#3F3F46] md:hover:bg-[#26221E] md:hover:text-[#F5F2EB] md:hover:border-[#D97706]/50 md:hover:shadow-[0_0_16px_rgba(217,119,6,0.18),0_2px_8px_rgba(0,0,0,0.4)]"
              )}
            >
              {/* Cheapest Option Tag — shown ONLY when >= 2 in-stock stores have prices */}
              {offer.isCheapest && (
                <span className="absolute -top-2.5 right-4 px-2.5 py-0.5 rounded-full bg-[#0A0A0B] text-[#34D399] text-[10px] font-mono font-black tracking-wider uppercase border border-[#10B981]">
                  Cheapest Option
                </span>
              )}

              <div className="flex items-center gap-3 min-w-0">
                <span className={cn("text-2xl shrink-0", isOutOfStock && "grayscale opacity-70")} aria-hidden="true">
                  {offer.icon}
                </span>
                <div className="flex flex-col min-w-0">
                  <span
                    className={cn(
                      "text-sm font-bold tracking-tight font-sans transition-colors duration-300 truncate",
                      offer.isCheapest
                        ? "text-black md:group-hover:text-[#F5F2EB]"
                        : isOutOfStock
                        ? "text-zinc-300 md:group-hover:text-[#F5F2EB]"
                        : "text-white md:group-hover:text-[#F5F2EB]"
                    )}
                  >
                    {displayTitle}
                  </span>
                  <span
                    suppressHydrationWarning
                    className={cn(
                      "text-xs font-mono font-medium transition-colors duration-300 truncate",
                      offer.isCheapest
                        ? "text-black/80 font-bold md:group-hover:text-[#968E85]"
                        : isOutOfStock
                        ? "text-red-400/90 md:group-hover:text-[#968E85]"
                        : "text-zinc-400 md:group-hover:text-[#968E85]"
                    )}
                  >
                    {subtitle}
                  </span>
                </div>
              </div>

              <div
                className={cn(
                  "flex items-center gap-1 text-xs font-mono font-bold shrink-0 pl-2 transition-all duration-300 md:group-hover:translate-x-1",
                  offer.isCheapest ? "text-black md:group-hover:text-[#D97706]" : "text-zinc-400 md:group-hover:text-[#D97706]"
                )}
              >
                <span>{actionLabel}</span>
                <span aria-hidden="true">↗</span>
              </div>
            </a>
          );
        })}
      </div>

      {/* Crowd-sourced availability prompt, shown after a quick-commerce click */}
      {askFor && (
        <div className="flex flex-col gap-3 p-4 rounded-2xl bg-[#27272A]/60 border border-[#3F3F46]">
          {pincode ? (
            <>
              <span className="text-xs font-mono text-[#E4E4E7]">
                Was it available on {PLATFORM_INFO[askFor].name} near {pincode}?
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void answer(true)}
                  className="px-4 py-2 rounded-xl text-xs font-mono font-bold bg-[#10B981] text-black cursor-pointer"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => void answer(false)}
                  className="px-4 py-2 rounded-xl text-xs font-mono font-bold bg-[#3F3F46] text-white cursor-pointer"
                >
                  No
                </button>
                <button
                  type="button"
                  onClick={() => setAskFor(null)}
                  className="px-3 py-2 text-xs font-mono text-zinc-500 hover:text-white cursor-pointer"
                >
                  Skip
                </button>
              </div>
            </>
          ) : (
            <span className="text-xs font-mono text-[#E4E4E7]">
              Add your pincode above to tell other shoppers if {PLATFORM_INFO[askFor].name} had it.
            </span>
          )}
        </div>
      )}
      {thanked && (
        <span className="text-xs font-mono text-[#34D399]">Thanks — your report helps shoppers near you.</span>
      )}

      <p className="text-[11px] font-sans text-zinc-500 leading-relaxed">
        Listed item selling prices shown (excludes platform handling or delivery fees). Prices can change, so check the store before buying. We may earn a commission on some links.{" "}
        {AMAZON_DISCLOSURE}
      </p>
    </div>
  );
};
