export function formatPrice(price: number | null | undefined): string {
  if (price === null || price === undefined || isNaN(price)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(price);
}

export function formatPricePerGram(pricePerGram: number | null | undefined): string {
  if (pricePerGram === null || pricePerGram === undefined || isNaN(pricePerGram)) return "—";
  return `₹${pricePerGram.toFixed(2)}/g`;
}

export function formatPercentage(pct: number | null | undefined): string {
  if (pct === null || pct === undefined || isNaN(pct)) return "—";
  return `${pct.toFixed(1)}%`;
}

export function formatWeight(grams: number | null | undefined): string {
  if (!grams) return "—";
  if (grams >= 1000) {
    const kg = grams / 1000;
    return `${Number.isInteger(kg) ? kg : kg.toFixed(1)}kg`;
  }
  return `${grams}g`;
}

const MILLILITRES_RE = /\d\s*(?:ml|l|ltrs?|litres?|liters?)\b/i;

/** True when the pack or serving is named in ml or litres. The amounts are stored in the *_g columns either way. */
export function isLiquid(
  v: { variant_name?: string | null; serving_size_label?: string | null } | null | undefined
): boolean {
  return Boolean(v && MILLILITRES_RE.test(`${v.variant_name ?? ""} ${v.serving_size_label ?? ""}`));
}

/** A pack or serving amount in the unit the label uses: "250ml" and "1.98L" for drinks, "250g" and "1.25kg" for food. */
export function formatAmount(amount: number | null | undefined, liquid: boolean): string {
  if (!amount) return "—";
  if (amount >= 1000) return `${Number((amount / 1000).toFixed(2))}${liquid ? "L" : "kg"}`;
  return `${Number(amount.toFixed(1))}${liquid ? "ml" : "g"}`;
}

/** Scales a per-serving nutrition value to per 100 g, given the weight of that serving. */
export function computePer100g(value: number, servingSizeG: number): number {
  if (!servingSizeG || servingSizeG <= 0) return 0;
  return Number(((value / servingSizeG) * 100).toFixed(2));
}

export function cn(...classes: (string | boolean | undefined | null | number | false)[]): string {
  return classes.filter(Boolean).join(" ");
}

/** "1 Nov 2026, 3:45 pm" in India time. Amazon requires a full date and time beside its prices. */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}

/** "just now", "5 min ago", "3 h ago", "2 days ago". */
export function formatTimeAgo(iso: string | null | undefined, now: number = Date.now()): string {
  if (!iso) return "—";
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
}

export interface ProductNameParts {
  baseName: string;
  packInfo: string | null;
}

// A bracket inside the pack text is kept whole: "Box of 5 (52g bars)", not "Box of 5 (52g bars".
const PACK_REGEX = /\s*[\(\[]?\b((?:Pack|Box)\s+of\s+(?:\([^()]*\)|[^()\[\]])+)[\)\]]?/i;

/**
 * Splits a product name into base product name and pack specification.
 * e.g. "Millionaire Brownie 20g Protein Bar (Pack of 8)" -> { baseName: "Millionaire Brownie 20g Protein Bar", packInfo: "Pack of 8" }
 */
export function splitProductName(name: string, variantName?: string): ProductNameParts {
  if (!name) return { baseName: "", packInfo: null };

  const match = name.match(PACK_REGEX);
  if (match) {
    const packInfo = match[1].trim();
    const baseName = name.replace(match[0], "").replace(/[\s\-,]+$/, "").trim();
    return {
      baseName: baseName || name,
      packInfo,
    };
  }

  if (variantName) {
    const vMatch = variantName.match(PACK_REGEX);
    if (vMatch) {
      return {
        baseName: name.trim(),
        packInfo: vMatch[1].trim(),
      };
    }
  }

  return { baseName: name.trim(), packInfo: null };
}

let restoreViewportTimer: ReturnType<typeof setTimeout> | null = null;
let postKeyboardTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Resets mobile viewport zoom back to 1.0 (original scale) across Android and iOS browsers.
 * When the searchbar is active, mobile browsers zoom in for easier typing.
 * Once searching completes or the input blurs (becomes inactive), this function:
 * 1. Blurs any active element to trigger virtual keyboard dismissal (mobile only).
 * 2. Horizontally re-centers the viewport (window.scrollX to 0).
 * 3. Enforces initial-scale=1.0, maximum-scale=1.0, user-scalable=no immediately and again
 *    after keyboard dismissal (~200ms) to force rendering engines (WebKit and Blink) to snap back to 1.0.
 * 4. Triggers a CSS layout reflow.
 * 5. Restores user-scalable pinch-to-zoom after 450ms.
 */
export function resetMobileZoom(): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  // 1. Only run on mobile devices/screens; nothing zoomed on desktop, so focus must stay where it is
  const isMobile =
    window.innerWidth <= 768 ||
    /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
    (typeof window.visualViewport !== "undefined" && (window.visualViewport?.scale ?? 1) > 1);

  if (!isMobile) return;

  // 2. Blur any active input element to close virtual keyboard
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }

  const applyZoomReset = () => {
    // Reset any horizontal scroll offset that auto-zoom introduced
    if (window.scrollX !== 0) {
      window.scrollTo({ left: 0, top: window.scrollY });
    }

    let viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (!viewport) {
      viewport = document.createElement("meta");
      viewport.name = "viewport";
      document.head.appendChild(viewport);
    }

    // Force viewport to snap back to 1.0
    viewport.setAttribute(
      "content",
      "width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"
    );

    // CSS zoom reflow trick: triggers a rendering engine layout refresh
    try {
      const prevZoom = document.body.style.zoom;
      document.body.style.zoom = "0.9999";
      requestAnimationFrame(() => {
        document.body.style.zoom = prevZoom || "1";
      });
    } catch {
      // Ignore if browser doesn't support body.zoom
    }
  };

  // Run immediately
  applyZoomReset();

  if (postKeyboardTimer) clearTimeout(postKeyboardTimer);
  if (restoreViewportTimer) clearTimeout(restoreViewportTimer);

  // Re-run once the virtual keyboard is mid-to-fully dismissed (200ms)
  postKeyboardTimer = setTimeout(() => {
    applyZoomReset();
  }, 200);

  // Restore scalable viewport after the browser finishes rescaling so pinch-zoom is preserved
  restoreViewportTimer = setTimeout(() => {
    const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (viewport) {
      viewport.setAttribute(
        "content",
        "width=device-width, initial-scale=1.0, maximum-scale=5.0, user-scalable=yes"
      );
    }
    restoreViewportTimer = null;
    postKeyboardTimer = null;
  }, 450);
}

export interface MinimalVariant {
  variant_name?: string | null;
  slug?: string | null;
  servings_per_pack?: number | null;
  net_weight_g?: number | null;
  mrp_inr?: number | null;
}

/**
 * Finds the index of the individual (1 qty) or base purchase variant.
 * For products with multiple buy quantity options (e.g. single bottle vs 30-pack carton,
 * single bar vs box of 10, pack of 2 vs pack of 24), the default is set to the individual
 * (1 qty) option.
 */
export function getPreferredDefaultVariantIndex<T extends MinimalVariant>(variants?: T[] | null): number {
  if (!variants || variants.length <= 1) return 0;

  const singleKeywordRegex = /\b(single|individual|1\s*(bottle|pack|bar|sachet|pc|piece|can|tub|unit))\b/i;

  let bestIndex = 0;
  let bestScore = Infinity;

  variants.forEach((v, index) => {
    const name = (v.variant_name || "").trim();
    const slug = (v.slug || "").trim();

    const isExplicitSingle = singleKeywordRegex.test(name) || singleKeywordRegex.test(slug);

    const packMatch =
      name.match(/pack\s+of\s+(\d+)/i) ||
      name.match(/box\s+of\s+(\d+)/i) ||
      name.match(/(\d+)\s*(sachets|bars|packs|bottles|pieces|pcs)/i);
    const packQty = packMatch ? parseInt(packMatch[1], 10) : null;

    const servings = v.servings_per_pack || 1;
    const netWeight = v.net_weight_g || 999999;
    const mrp = v.mrp_inr || 999999;

    let score = 1000.0;

    if (isExplicitSingle || packQty === 1) {
      // Explicit 1 qty / single unit
      score = 0.0;
    } else if (servings === 1 && packQty === null) {
      // Single serving (e.g. ready-to-drink or single bar without "single" in title)
      score = 10.0;
    } else if (packQty !== null) {
      // Multi-pack: lower pack count preferred
      score = 100.0 + packQty;
    } else if (servings > 1) {
      score = 200.0 + servings;
    } else {
      score = 300.0;
    }

    // Tie-breaker: smaller net weight, then smaller MRP
    const weightFactor = netWeight / 100000.0;
    const mrpFactor = mrp / 1000000.0;
    const totalScore = score + weightFactor + mrpFactor;

    if (totalScore < bestScore) {
      bestScore = totalScore;
      bestIndex = index;
    }
  });

  return bestIndex;
}

/**
 * Re-orders variants so that the individual (1 qty) / base purchase option is first (index 0).
 */
export function sortVariantsDefaultFirst<T extends MinimalVariant>(variants?: T[] | null): T[] {
  if (!variants || variants.length <= 1) return variants ? [...variants] : [];
  const defaultIdx = getPreferredDefaultVariantIndex(variants);
  if (defaultIdx === 0) return [...variants];
  const defaultVariant = variants[defaultIdx];
  const rest = variants.filter((_, idx) => idx !== defaultIdx);
  return [defaultVariant, ...rest];
}

/**
 * Maps loose dietary tag strings (e.g. "no added sugar", "Clean Label", "gluten free", "Keto")
 * to standard canonical hyphenated slugs so filters and product metadata always match reliably.
 */
export function canonicalDietaryTag(raw?: string | null): string {
  if (!raw) return "";
  const s = raw.trim().toLowerCase().replace(/[\s_]+/g, "-");
  if (s === "keto" || s === "keto-friendly") return "keto-friendly";
  if (s === "no-added-sugar" || s === "zero-sugar") return "no-added-sugar";
  if (s === "gluten-free" || s === "glutenfree") return "gluten-free";
  if (s === "clean-label" || s === "cleanlabel" || s === "100%-natural") return "clean-label";
  if (s === "lactose-free" || s === "lactosefree") return "lactose-free";
  if (s === "diabetic-friendly" || s === "diabetic" || s === "diabetic-care") return "diabetic-friendly";
  if (s === "high-fibre" || s === "high-fiber") return "high-fibre";
  if (s === "nut-free") return "nut-free";
  if (s === "jain") return "jain";
  if (s === "vegan") return "vegan";
  if (s === "dairy-free" || s === "dairyfree") return "dairy-free";
  if (s === "vegetarian") return "vegetarian";
  return s;
}


