"use client";

import React from "react";
import Link from "next/link";
import { AwardCategory } from "@/lib/topPicksConfig";
import { ProductWithVariants } from "@/types/product";
import { AwardProductCard } from "@/components/product/AwardProductCard";
import { CATEGORIES } from "@/lib/constants";

export interface TopPicksClientProps {
  topPicks: Array<{
    award: AwardCategory;
    product: ProductWithVariants;
    editorialBlurb?: string;
  }>;
}

export function TopPicksClient({ topPicks }: TopPicksClientProps) {
  return (
    <div className="container max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 flex flex-col gap-8 font-sans">
      {/* Breadcrumb Navigation */}
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-2 text-xs text-[var(--text-muted)]"
      >
        <Link href="/" className="hover:text-[var(--text-primary)] transition-colors">
          Home
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-[var(--text-primary)] font-semibold">Top Value Picks</span>
      </nav>

      {/* Studio Header */}
      <div className="flex flex-col gap-4 p-6 sm:p-8 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-sm)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-base" aria-hidden="true">
                🏆
              </span>
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
                Picked by Formula
              </span>
            </div>
            <h1 className="font-heading text-2xl sm:text-3xl md:text-4xl font-extrabold text-[var(--text-primary)] mt-1 tracking-tight">
              Top Value Picks
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1.5 max-w-2xl leading-relaxed">
              The lowest cost per gram of protein in each category, among in-stock products with no
              red flags on their label. Commissions play no part in these picks.{" "}
              <Link
                href="/how-we-rate"
                className="font-semibold text-[var(--accent-primary)] hover:underline"
              >
                How we rate →
              </Link>
            </p>
          </div>
          <Link
            href="/explore"
            className="px-4 py-2 rounded-xl bg-[var(--bg-surface-subtle)] hover:bg-[var(--border-hairline)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] transition-colors self-start sm:self-auto shrink-0"
          >
            Explore Full Catalog →
          </Link>
        </div>
      </div>

      {/* Award Grid */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-hairline)]">
          <span className="text-xs uppercase tracking-wider font-semibold text-[var(--text-muted)]">
            Category Winners (
            <span className="font-mono tabular-nums text-[var(--text-primary)]">
              {topPicks.length}
            </span>
            )
          </span>
          <span className="text-xs font-semibold text-[var(--accent-primary)]">
            ✓ Zero label red flags
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5 items-stretch pt-1">
          {topPicks.map(({ award, product, editorialBlurb }) => (
            <AwardProductCard
              key={award.id}
              award={award}
              product={product}
              editorialBlurb={editorialBlurb}
            />
          ))}
        </div>
      </div>

      {/* Category Exploration Shortcuts */}
      <section className="flex flex-col gap-4 pt-6 border-t border-[var(--border-hairline)]">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
            Explore by Form Factor
          </span>
          <h2 className="font-heading text-xl sm:text-2xl font-extrabold text-[var(--text-primary)] mt-0.5 tracking-tight">
            Inspect Full Categories with Filters &amp; Sorting
          </h2>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          {CATEGORIES.map((cat) => (
            <Link
              key={cat.slug}
              href={`/category/${cat.slug}`}
              className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] shadow-[var(--shadow-soft-sm)] hover:shadow-[var(--shadow-soft-md)] transition-all flex flex-col gap-1.5 group"
            >
              <div className="flex items-center justify-between">
                <span className="text-2xl" aria-hidden="true">
                  {cat.icon}
                </span>
                <span className="text-xs text-[var(--text-muted)] group-hover:text-[var(--accent-primary)] group-hover:translate-x-0.5 transition-all">
                  →
                </span>
              </div>
              <span className="font-heading text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] transition-colors mt-1">
                {cat.name}
              </span>
              <span className="text-xs text-[var(--text-secondary)] line-clamp-1">
                {cat.description}
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
