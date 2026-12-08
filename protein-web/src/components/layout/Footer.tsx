import React from "react";
import Link from "next/link";
import { AMAZON_DISCLOSURE, CATEGORIES } from "@/lib/constants";

export const Footer: React.FC = () => {
  return (
    <footer className="w-full border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] mt-20 py-14 text-[var(--text-secondary)] text-sm font-sans">
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-10">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
          {/* Brand Column */}
          <div className="flex flex-col gap-3 md:col-span-2">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-on-primary)] flex items-center justify-center text-xs font-extrabold">
                ⚡
              </span>
              <span className="font-heading font-extrabold text-base tracking-tight text-[var(--text-primary)]">
                The Protein Discovery Engine
              </span>
            </div>
            <p className="text-xs sm:text-[13px] text-[var(--text-secondary)] max-w-md leading-relaxed">
              Compare packaged protein products sold in India by true cost per gram, using label
              data. We scan ingredient lists for maltitol, added amino acids, and hidden sugars. We
              don&apos;t lab-test products, so always check the pack.
            </p>
            <nav
              aria-label="About"
              className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-1 text-xs font-medium"
            >
              <Link
                href="/best"
                className="text-[var(--text-primary)] hover:text-[var(--accent-primary)] transition-colors"
              >
                Best Value Lists
              </Link>
              <Link
                href="/protein-cost-calculator"
                className="text-[var(--text-primary)] hover:text-[var(--accent-primary)] transition-colors"
              >
                Cost Calculator
              </Link>
              <Link
                href="/how-we-rate"
                className="text-[var(--text-primary)] hover:text-[var(--accent-primary)] transition-colors"
              >
                How We Rate
              </Link>
              <Link
                href="/privacy"
                className="text-[var(--text-primary)] hover:text-[var(--accent-primary)] transition-colors"
              >
                Privacy
              </Link>
              <Link
                href="/terms"
                className="text-[var(--text-primary)] hover:text-[var(--accent-primary)] transition-colors"
              >
                Terms
              </Link>
            </nav>
          </div>

          {/* Categories */}
          <div className="flex flex-col gap-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
              Categories
            </h4>
            <ul className="flex flex-col gap-1.5 text-xs">
              {CATEGORIES.map((cat) => (
                <li key={cat.slug}>
                  <Link
                    href={`/category/${cat.slug}`}
                    className="text-[var(--text-secondary)] hover:text-[var(--accent-primary)] transition-colors"
                  >
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Quality Hierarchy */}
          <div className="flex flex-col gap-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
              Quality Tiers
            </h4>
            <ul className="flex flex-col gap-2 text-xs text-[var(--text-secondary)]">
              <li>
                <span className="font-semibold text-[var(--text-primary)]">Tier 1:</span> Pure
                Isolates (&gt;90%)
              </li>
              <li>
                <span className="font-semibold text-[var(--text-primary)]">Tier 2:</span>{" "}
                Concentrates &amp; Milk Protein
              </li>
              <li>
                <span className="font-semibold text-[var(--text-primary)]">Tier 3:</span> Plant,
                Yeast &amp; Peanut Protein
              </li>
              <li>
                <span className="font-semibold text-[var(--text-primary)]">Tier 4:</span> Incomplete
                / Fillers
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-6 border-t border-[var(--border-hairline)] text-xs text-[var(--text-muted)]">
          <p>© {new Date().getFullYear()} The Protein Discovery Engine. All rights reserved.</p>
          <p>{AMAZON_DISCLOSURE} We may also earn commissions from other store links.</p>
        </div>
      </div>
    </footer>
  );
};
