"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ProductWithVariants } from "@/types/product";
import { AwardCategory } from "@/lib/topPicksConfig";
import { getProducts } from "@/lib/catalogClient";
import { CATEGORIES, PROTEIN_TIERS } from "@/lib/constants";
import { useCategory } from "@/context/CategoryContext";
import { ProductCard } from "@/components/product/ProductCard";
import { AwardProductCard } from "@/components/product/AwardProductCard";
import { SuggestedForYou } from "@/components/product/SuggestedForYou";
import { RotatingText } from "@/components/ui/RotatingText";

const CATEGORY_IMAGES: Record<string, string> = {
  "protein-powders": "/images/products/whey-protein-tub.jpg",
  "protein-bars": "/images/products/protein-bar-pack.jpg",
  "rtd-drinks": "/images/products/rtd-protein-drink.jpg",
  "savory-snacks": "/images/products/savory-snack-pack.jpg",
  "protein-spreads": "/images/products/peanut-butter-jar.jpg",
  "breakfast-cereals": "/images/products/savory-snack-pack.jpg",
  dairy: "/images/products/rtd-protein-drink.jpg",
  "cookies-baked": "/images/products/protein-bar-pack.jpg",
};

const HERO_QUICK_FILTERS = [
  {
    label: "Under ",
    metric: "₹3/g",
    suffix: "",
    href: "/explore?max_cost=3&sort=cost_per_g_asc",
    icon: "⚡",
  },
  {
    label: "",
    metric: "20g+",
    suffix: " Protein",
    href: "/explore?min_prot=20&sort=protein_desc",
    icon: "💪",
  },
  {
    label: "Zero Red Flags",
    metric: "",
    suffix: "",
    href: "/explore?clean=true&sort=cost_per_g_asc",
    icon: "🛡️",
  },
  {
    label: "",
    metric: "10-Min",
    suffix: " Delivery",
    href: "/explore?near=1&sort=cost_per_g_asc",
    icon: "🚀",
  },
];

export interface HomeClientProps {
  /** First batch only; the rest of the catalog loads on scroll. */
  initialProducts: ProductWithVariants[];
  totalProducts: number;
  categoryCounts: Record<string, number>;
  topPicks: Array<{
    award: AwardCategory;
    product: ProductWithVariants;
    editorialBlurb?: string;
  }>;
}

const INITIAL_BATCH_SIZE = 12;
const BATCH_INCREMENT = 12;

const ROTATING_WORDS = ["Products", "Powder", "Chips", "Drinks", "Bars", "Snacks"];
const ROTATING_FONT = {
  fontFamily: "var(--font-heading-family), system-ui, -apple-system, sans-serif",
  fontSize: "clamp(1.35rem, 3.2vw, 2.5rem)",
  fontWeight: 800,
  letterSpacing: "-0.03em",
  lineHeight: "1.15em",
  textAlign: "left" as const,
};

export const HomeClient: React.FC<HomeClientProps> = ({
  initialProducts,
  totalProducts,
  categoryCounts,
  topPicks,
}) => {
  const router = useRouter();
  const { activeCategory, setActiveCategory } = useCategory();
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_BATCH_SIZE);
  const [catalog, setCatalog] = useState<ProductWithVariants[]>(initialProducts);
  const fullCatalogRequested = useRef(false);
  const observerTarget = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeCategory !== "all") return;
    if (visibleCount >= totalProducts) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          if (!fullCatalogRequested.current) {
            fullCatalogRequested.current = true;
            getProducts()
              .then(setCatalog)
              .catch(() => {
                fullCatalogRequested.current = false;
              });
          }
          setVisibleCount((prev) => Math.min(prev + BATCH_INCREMENT, totalProducts));
        }
      },
      { threshold: 0.1, rootMargin: "300px" }
    );

    const currentTarget = observerTarget.current;
    if (currentTarget) {
      observer.observe(currentTarget);
    }

    return () => {
      if (currentTarget) observer.unobserve(currentTarget);
    };
  }, [activeCategory, visibleCount, totalProducts]);

  const handleSelectCategory = (slug: string) => {
    if (slug === "all") {
      setActiveCategory("all");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (slug === "top-picks") {
      setActiveCategory("top-picks");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      setActiveCategory(slug);
      router.push(`/category/${slug}`);
    }
  };

  return (
    <div className="flex flex-col min-h-screen">
      {/* Compact Clinical Studio Hero */}
      <section className="w-full border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] py-8 sm:py-12">
        <div className="container max-w-4xl mx-auto px-4 flex flex-col items-center text-center gap-3.5 sm:gap-4">
          <h1 className="font-heading flex flex-wrap items-center justify-center gap-2 sm:gap-3 text-2xl sm:text-4xl lg:text-[2.65rem] font-extrabold tracking-tight text-[var(--text-primary)] leading-tight">
            <span>Discover Protein</span>
            <span className="inline-flex items-center justify-start w-[135px] sm:w-[190px] md:w-[225px] shrink-0">
              <RotatingText
                prefix=""
                texts={ROTATING_WORDS}
                font={ROTATING_FONT}
                color="var(--accent-on-primary)"
                badgeBackground="var(--accent-primary)"
                badgePaddingX={12}
                badgePaddingY={3}
                badgeRadius={10}
                gap={0}
                auto={true}
              />
            </span>
          </h1>

          <p className="text-sm sm:text-base text-[var(--text-secondary)] max-w-2xl leading-relaxed font-sans">
            Compare true <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">₹/g</span>{" "}
            protein cost and live <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">10-minute</span>{" "}
            delivery stock across India.
          </p>

          {/* Quick-Filter Action Chips */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {HERO_QUICK_FILTERS.map((chip) => (
              <Link
                key={chip.href}
                href={chip.href}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-subtle)] px-3.5 py-1.5 text-xs font-sans font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-primary)] hover:bg-[var(--accent-tint)] hover:text-[var(--accent-primary)]"
              >
                <span aria-hidden="true">{chip.icon}</span>
                <span>
                  {chip.label}
                  {chip.metric && (
                    <span className="font-mono tabular-nums font-bold">{chip.metric}</span>
                  )}
                  {chip.suffix}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <div className="container max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-6 sm:pt-10 pb-20 flex flex-col gap-10 sm:gap-14">
        {/* Top Picks Active Tab View */}
        {activeCategory === "top-picks" && (
          <section className="flex flex-col gap-6 sm:gap-8 animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-3 border-b border-[var(--border-hairline)]">
              <div>
                <span className="text-xs font-sans font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
                  Picked by Formula
                </span>
                <h2 className="font-heading text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] mt-0.5 tracking-tight">
                  Top Value Picks
                </h2>
              </div>
              <button
                type="button"
                onClick={() => handleSelectCategory("all")}
                className="px-4 py-2 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] text-xs font-sans font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors self-start sm:self-auto cursor-pointer"
              >
                ← Back to All Products
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5 items-stretch">
              {topPicks.map(({ award, product, editorialBlurb }) => (
                <AwardProductCard
                  key={award.id}
                  award={award}
                  product={product}
                  editorialBlurb={editorialBlurb}
                />
              ))}
            </div>
          </section>
        )}

        {/* Default "All" Products Experience */}
        {activeCategory === "all" && (
          <>
            {/* SECTION 1: Suggested for You (signed-in users only) */}
            <SuggestedForYou />

            {/* SECTION 2: All Products with Infinite Scroll (Lead directly with scannable products) */}
            <section className="flex flex-col gap-4 sm:gap-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
                <div>
                  <span className="text-xs font-sans font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
                    Complete Catalog
                  </span>
                  <h2 className="font-heading text-xl sm:text-2xl font-extrabold text-[var(--text-primary)] mt-0.5 tracking-tight">
                    All Products
                  </h2>
                </div>
                <Link
                  href="/explore"
                  className="text-xs font-sans font-semibold text-[var(--accent-primary)] hover:underline transition-colors flex items-center gap-1 self-start sm:self-auto"
                >
                  <span>Filter &amp; Sort Catalog</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </div>

              {/* Product Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5 items-stretch">
                {catalog.slice(0, visibleCount).map((product) => (
                  <ProductCard key={`all-${product.id}`} product={product} />
                ))}
              </div>

              {/* Infinite scroll observer target */}
              <div ref={observerTarget} className="py-6 flex flex-col items-center justify-center">
                {visibleCount < totalProducts ? (
                  <div className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs font-sans text-[var(--text-secondary)] shadow-[var(--shadow-soft-sm)]">
                    <span className="w-3.5 h-3.5 rounded-full border-2 border-[var(--accent-primary)] border-t-transparent animate-spin inline-block" />
                    <span>
                      Loading more products (
                      <span className="font-mono tabular-nums font-semibold">
                        {visibleCount} / {totalProducts}
                      </span>
                      )…
                    </span>
                  </div>
                ) : (
                  <div className="text-center py-3">
                    <span className="text-xs font-sans font-medium text-[var(--text-muted)]">
                      ✓ Showing all{" "}
                      <span className="font-mono tabular-nums font-semibold">{totalProducts}</span>{" "}
                      products
                    </span>
                  </div>
                )}
              </div>
            </section>

            {/* SECTION 3: Explore by Categories */}
            <section className="flex flex-col gap-4 sm:gap-6 pt-8 sm:pt-10 border-t border-[var(--border-hairline)]">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
                <div>
                  <span className="text-xs font-sans font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
                    Browse By Form Factor
                  </span>
                  <h2 className="font-heading text-xl sm:text-2xl font-extrabold text-[var(--text-primary)] mt-0.5 tracking-tight">
                    Explore by Categories
                  </h2>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5 sm:gap-5 items-stretch">
                {CATEGORIES.map((cat) => {
                  const catImage =
                    CATEGORY_IMAGES[cat.slug] || "/images/products/whey-protein-tub.jpg";

                  return (
                    <Link
                      key={cat.slug}
                      href={`/category/${cat.slug}`}
                      className="group relative flex flex-col overflow-hidden rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] transition-all duration-200 text-left p-3 shadow-[var(--shadow-soft-sm)] hover:shadow-[var(--shadow-soft-lg)] hover:-translate-y-0.5 cursor-pointer"
                    >
                      <div className="relative w-full aspect-[16/10] overflow-hidden rounded-xl bg-[var(--bg-surface-subtle)]">
                        <Image
                          src={catImage}
                          alt={cat.name}
                          fill
                          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
                          className="object-cover object-center group-hover:scale-105 transition-transform duration-300 ease-out"
                        />
                        <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md text-[11px] font-mono tabular-nums font-semibold bg-[var(--bg-surface)]/92 backdrop-blur-sm text-[var(--text-primary)] border border-[var(--border-hairline)]">
                          {categoryCounts[cat.slug] ?? 0}
                        </span>
                        <span className="absolute bottom-2 left-2 w-7 h-7 rounded-lg bg-[var(--bg-surface)]/95 border border-[var(--border-hairline)] flex items-center justify-center text-sm shadow-xs">
                          {cat.icon}
                        </span>
                      </div>

                      <div className="pt-3 flex flex-col flex-1 justify-between gap-2">
                        <div>
                          <h3 className="font-heading text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] transition-colors tracking-tight flex items-center justify-between gap-1">
                            <span className="truncate">{cat.name}</span>
                            <span className="text-xs text-[var(--text-muted)] group-hover:text-[var(--accent-primary)] group-hover:translate-x-0.5 transition-all shrink-0">
                              →
                            </span>
                          </h3>
                          <p className="text-xs font-sans text-[var(--text-secondary)] line-clamp-2 mt-1 leading-relaxed">
                            {cat.description}
                          </p>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>

            {/* SECTION 4: How We Rate */}
            <section className="flex flex-col gap-8 py-10 border-t border-[var(--border-hairline)]">
              <div className="text-center max-w-2xl mx-auto flex flex-col items-center gap-1">
                <span className="text-xs font-sans font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
                  Label-Based Analysis
                </span>
                <h2 className="font-heading text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
                  What We Check
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="flex flex-col gap-3 p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-sm)]">
                  <span className="w-10 h-10 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] flex items-center justify-center text-xl">
                    🚫
                  </span>
                  <h3 className="font-heading text-base font-bold text-[var(--text-primary)] tracking-tight">
                    Red-Flag Additive Scanner
                  </h3>
                  <p className="text-xs sm:text-sm font-sans text-[var(--text-secondary)] leading-relaxed">
                    We scan ingredient lists for maltitol (INS 965), added amino acids such as
                    glycine and taurine, hydrogenated or palm fats, and hidden sugars like corn
                    syrup.
                  </p>
                </div>

                <div className="flex flex-col gap-3 p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-sm)]">
                  <span className="w-10 h-10 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] flex items-center justify-center text-xl">
                    ⚖️
                  </span>
                  <h3 className="font-heading text-base font-bold text-[var(--text-primary)] tracking-tight">
                    True Cost per Gram (₹/g)
                  </h3>
                  <p className="text-xs sm:text-sm font-sans text-[var(--text-secondary)] leading-relaxed">
                    Serving sizes make products hard to compare. We divide the price by the total
                    protein in the pack, so you can see the true cost of each gram of protein.
                  </p>
                </div>

                <div className="flex flex-col gap-3 p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-sm)]">
                  <span className="w-10 h-10 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] flex items-center justify-center text-xl">
                    🧬
                  </span>
                  <h3 className="font-heading text-base font-bold text-[var(--text-primary)] tracking-tight">
                    4-Tier Protein Source Guide
                  </h3>
                  <p className="text-xs sm:text-sm font-sans text-[var(--text-secondary)] leading-relaxed">
                    {Object.entries(PROTEIN_TIERS)
                      .map(([tierKey, tier]) => `${tierKey}: ${tier.summary}`)
                      .join("; ")}
                    . Based on the protein source named on the label.{" "}
                    <Link
                      href="/how-we-rate"
                      className="font-semibold text-[var(--accent-primary)] hover:underline"
                    >
                      How we rate →
                    </Link>
                  </p>
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
};
