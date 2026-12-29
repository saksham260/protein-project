"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AvailabilitySummary,
  LocationPrice,
  ProductVariant,
  QuickCommercePlatform,
  RedirectLink,
} from "@/types/product";
import {
  isQuickCommercePlatform,
  PRODUCT_PAGE_EXTRA_STORES,
  ResolvedStoreOffer,
  resolveVariantStorePrices,
} from "@/lib/redirect";
import { brandStoreMrpText } from "@/lib/uncheckedStores";
import { cn, formatPrice } from "@/lib/utils";
import { AMAZON_DISCLOSURE, PLATFORM_INFO } from "@/lib/constants";
import { StoreLogo } from "@/components/product/StoreLogo";
import { usePincode } from "@/hooks/usePincode";
import {
  useLivePriceRefresh,
  useLocationPrices,
  useOtherAreaPrices,
} from "@/hooks/useLocationPrices";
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
import { PriceCheckedLabel } from "@/components/product/PriceCheckedLabel";

export interface RedirectButtonsProps {
  redirectLinks: RedirectLink[];
  brandName: string;
  productName: string;
  variant?: ProductVariant;
  variantId?: string;
  /** When set, clicks through to a purchase page are saved to the signed-in user's activity. */
  productId?: string;
}

function renderAvailabilityStatus(
  offer: ResolvedStoreOffer,
  summary: AvailabilitySummary | undefined,
  pincode: string,
  mrpInr: number | undefined,
  otherAreaPrice?: LocationPrice
): React.ReactNode {
  if (offer.inStock === false) {
    return (
      <span className="inline-flex flex-wrap items-center gap-x-2">
        <span className="text-[var(--danger-text)] font-medium">
          Out of stock
          {offer.price !== null && (
            <>
              {" · "}
              <s className="font-mono tabular-nums text-[var(--text-muted)]">
                {formatPrice(offer.price)}
              </s>
            </>
          )}
        </span>
        {/* A quick-commerce store can say "out of stock" without a price, and then the last known
            price is kept: only the stock was checked. The brand's own store shows no check time. */}
        {offer.price !== null && offer.platform !== "d2c" && (
          <PriceCheckedLabel
            checkedAt={offer.priceLastChecked}
            subject={isQuickCommercePlatform(offer.platform) ? "stock" : "price"}
          />
        )}
      </span>
    );
  }

  if (offer.notSoldHere) {
    return (
      <span className="text-[var(--text-secondary)]">
        Not sold at{" "}
        <span className="font-mono tabular-nums font-medium">{pincode || "this pincode"}</span>
      </span>
    );
  }

  if (offer.price !== null) {
    return (
      <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <span className="font-mono tabular-nums font-bold text-[var(--text-primary)]">
          {formatPrice(offer.price)}
        </span>
        {offer.deliveryEta && (
          <span className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-tint)] border border-[var(--accent-border)] px-1.5 py-0.5 text-[11px] font-sans font-semibold text-[var(--accent-primary)]">
            <span aria-hidden="true">⚡</span>
            <span className="font-mono tabular-nums">{offer.deliveryEta}</span>
          </span>
        )}
        {offer.platform !== "d2c" && <PriceCheckedLabel checkedAt={offer.priceLastChecked} />}
      </span>
    );
  }

  if (isQuickCommercePlatform(offer.platform)) {
    // No price for the viewer's pincode yet: show the newest saved price from another pincode,
    // clearly labelled with that pincode. Display only; it never counts as the cheapest store.
    const fallbackPrice =
      otherAreaPrice && otherAreaPrice.price_inr != null && otherAreaPrice.price_inr > 0
        ? otherAreaPrice.price_inr
        : null;
    const fallbackNode =
      fallbackPrice !== null ? (
        <span className="inline-flex flex-wrap items-center gap-x-2">
          <span>
            Last seen{" "}
            <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">
              {formatPrice(fallbackPrice)}
            </span>{" "}
            near <span className="font-mono tabular-nums">{otherAreaPrice!.pincode}</span>
          </span>
          <PriceCheckedLabel
            checkedAt={otherAreaPrice!.price_last_checked}
            subject={otherAreaPrice!.in_stock === false ? "stock" : "price"}
          />
        </span>
      ) : null;

    let statusNode: React.ReactNode;
    if (!pincode) {
      // The pincode box right above the list already says local prices need a pincode,
      // so rows no longer repeat it (it used to show on every quick-commerce row).
      statusNode = null;
    } else if (!summary && fallbackNode) {
      statusNode = null;
    } else if (!summary) {
      statusNode = (
        <span>
          Check live store stock near{" "}
          <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">
            {pincode}
          </span>
        </span>
      );
    } else {
      const counts = `${summary.yes_count} yes / ${summary.no_count} no`;
      if (isReportedAvailable(summary)) {
        statusNode = (
          <span className="text-[var(--accent-primary)] font-medium">
            Reported in stock near you (<span className="font-mono tabular-nums">{counts}</span>)
          </span>
        );
      } else if (summary.yes_count + summary.no_count < MIN_REPORTS_TO_TRUST) {
        statusNode = (
          <span>
            Few reports near{" "}
            <span className="font-mono tabular-nums font-medium">{pincode}</span> (
            <span className="font-mono tabular-nums">{counts}</span>)
          </span>
        );
      } else {
        statusNode = (
          <span className="text-[var(--danger-text)]">
            Reported unavailable near you (<span className="font-mono tabular-nums">{counts}</span>)
          </span>
        );
      }
    }

    if (!offer.deliveryEta && !fallbackNode && !statusNode) return null;

    return (
      <span className="inline-flex flex-wrap items-center gap-2 text-[var(--text-secondary)]">
        {offer.deliveryEta && (
          <span className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-tint)] border border-[var(--accent-border)] px-1.5 py-0.5 text-[11px] font-sans font-semibold text-[var(--accent-primary)]">
            <span aria-hidden="true">⚡</span>
            <span className="font-mono tabular-nums">{offer.deliveryEta}</span>
          </span>
        )}
        {fallbackNode}
        {fallbackNode && statusNode && <span aria-hidden="true">·</span>}
        {statusNode}
      </span>
    );
  }

  return (
    <span className="text-[var(--text-secondary)]">
      {brandStoreMrpText(offer, mrpInr) ?? "Check current store price"}
    </span>
  );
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
  const priceTarget = useMemo(
    () => ({
      brandName,
      productName,
      variantName: variant?.variant_name ?? "",
      mrpInr: variant?.mrp_inr ?? 0,
      netWeightG: variant?.net_weight_g,
      proteinG: variant?.protein_g,
    }),
    [brandName, productName, variant]
  );
  const otherAreaPrices = useOtherAreaPrices(resolvedVariantId, priceTarget);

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
        includePlatforms: PRODUCT_PAGE_EXTRA_STORES,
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
    <section
      aria-labelledby="store-prices-heading"
      className="flex flex-col gap-4 p-4 sm:p-5 rounded-2xl bg-[var(--bg-surface)] border-2 border-[var(--accent-primary)] ring-4 ring-[var(--accent-tint)] shadow-[var(--shadow-soft-lg)] font-sans"
    >
      {/* Highlighted header: this panel is the site's main feature, so it leads with a bold title */}
      <div className="flex items-start justify-between gap-3 -mx-4 sm:-mx-5 -mt-4 sm:-mt-5 px-4 sm:px-5 pt-4 sm:pt-5 pb-3 rounded-t-[14px] bg-[var(--accent-tint)] border-b border-[var(--accent-border)]">
        <div className="flex items-start gap-3 min-w-0">
          <span
            className="w-9 h-9 shrink-0 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-on-primary)] flex items-center justify-center text-base shadow-[var(--shadow-soft-sm)]"
            aria-hidden="true"
          >
            ⚡
          </span>
          <div className="flex flex-col min-w-0">
            <h2
              id="store-prices-heading"
              className="font-heading text-base sm:text-lg font-extrabold tracking-tight text-[var(--text-primary)] leading-tight"
            >
              Compare store prices
            </h2>
            <span className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
              {variant?.variant_name ? (
                <>
                  Prices for <span className="font-semibold">{variant.variant_name}</span>
                </>
              ) : (
                "Brand store, Amazon & quick-commerce apps"
              )}
            </span>
            {isRefreshing && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-primary)] mt-1">
                <span
                  className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)] animate-pulse"
                  aria-hidden="true"
                />
                <span>Checking live prices…</span>
              </span>
            )}
          </div>
        </div>
        <span className="shrink-0 text-[11px] text-[var(--text-muted)] mt-1">Opens store&apos;s site</span>
      </div>

      <PincodeInput />

      {/* Sleek Single-Column Stacked Store List */}
      <div className="flex flex-col divide-y divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)] overflow-hidden bg-[var(--bg-surface)]">
        {priceSummary.offers.map((offer) => {
          const summary = pincode
            ? summaries.find((s) => s.platform === offer.platform)
            : undefined;
          const isOutOfStock = offer.inStock === false;

          const displayTitle =
            offer.platform === "d2c"
              ? `${brandName} Official Store`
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
                "group flex items-center justify-between gap-3 px-3.5 sm:px-4 py-3 transition-colors select-none cursor-pointer",
                offer.isCheapest
                  ? "bg-[var(--accent-tint)]/75 hover:bg-[var(--accent-tint)]"
                  : isOutOfStock
                  ? "bg-[var(--bg-surface-subtle)]/50 opacity-80 hover:opacity-100 hover:bg-[var(--bg-surface-subtle)]"
                  : "bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-subtle)]"
              )}
            >
              {/* Store Icon + Title + Price/Availability */}
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <span
                  className={cn(
                    "w-9 h-9 rounded-lg bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] flex items-center justify-center text-lg shrink-0 overflow-hidden",
                    offer.isCheapest && "bg-[var(--bg-surface)] border-[var(--accent-border)]",
                    isOutOfStock && "grayscale opacity-70"
                  )}
                  aria-hidden="true"
                >
                  <StoreLogo platform={offer.platform} size={34} />
                </span>

                <div className="flex flex-col min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)] truncate">
                      {displayTitle}
                    </span>
                    {offer.isCheapest && (
                      <span className="px-2 py-0.5 rounded-full bg-[var(--accent-primary)] text-[var(--accent-on-primary)] text-[10px] font-sans font-semibold tracking-wide uppercase shrink-0">
                        Cheapest Option
                      </span>
                    )}
                  </div>

                  <div suppressHydrationWarning className="text-xs mt-0.5 min-w-0">
                    {renderAvailabilityStatus(
                      offer,
                      summary,
                      pincode,
                      variant?.mrp_inr,
                      isQuickCommercePlatform(offer.platform)
                        ? otherAreaPrices[offer.platform]
                        : undefined
                    )}
                  </div>
                </div>
              </div>

              {/* Isolated Far-Right Pill Action Button */}
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-sans font-semibold shrink-0 transition-colors",
                  offer.isCheapest
                    ? "bg-[var(--accent-primary)] text-[var(--accent-on-primary)] group-hover:bg-[var(--accent-primary-hover)]"
                    : offer.price !== null && !isOutOfStock
                    ? "bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] border border-[var(--border-hairline)] group-hover:border-[var(--accent-primary)] group-hover:text-[var(--accent-primary)]"
                    : "bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] border border-[var(--border-hairline)] group-hover:border-[var(--border-strong)] group-hover:text-[var(--text-primary)]"
                )}
              >
                <span>{actionLabel}</span>
                <span aria-hidden="true">↗</span>
              </span>
            </a>
          );
        })}
      </div>

      {/* Crowd-sourced availability prompt after a quick-commerce click */}
      {askFor && (
        <div className="flex flex-col gap-2.5 p-4 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)]">
          {pincode ? (
            <>
              <span className="text-xs text-[var(--text-primary)] font-medium">
                Was it available on {PLATFORM_INFO[askFor].name} near{" "}
                <span className="font-mono tabular-nums font-semibold">{pincode}</span>?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void answer(true)}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[var(--accent-primary)] text-[var(--accent-on-primary)] cursor-pointer"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => void answer(false)}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] cursor-pointer"
                >
                  No
                </button>
                <button
                  type="button"
                  onClick={() => setAskFor(null)}
                  className="px-2.5 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Skip
                </button>
              </div>
            </>
          ) : (
            <span className="text-xs text-[var(--text-secondary)]">
              Add your pincode above to tell other shoppers if {PLATFORM_INFO[askFor].name} had it.
            </span>
          )}
        </div>
      )}
      {thanked && (
        <span className="text-xs font-medium text-[var(--accent-primary)]">
          Thanks — your report helps shoppers near you.
        </span>
      )}

      <p className="text-[11px] font-sans text-[var(--text-muted)] leading-relaxed">
        Listed item selling prices shown (excludes platform handling or delivery fees). Prices can
        change, so check the store before buying. We may earn a commission on some links.{" "}
        {AMAZON_DISCLOSURE}
      </p>
    </section>
  );
};
