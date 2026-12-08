"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { fetchCatalog } from "@/lib/catalogClient";
import { icmrReferenceGrams, ICMR_RDA_G_PER_KG, rankByDailyCost } from "@/lib/proteinCost";
import { formatPrice, splitProductName } from "@/lib/utils";
import type { ProductWithVariants } from "@/types/product";

const NUMBER_FIELD =
  "w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm font-mono tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)]";
const SELECT_FIELD =
  "w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm font-sans text-[var(--text-primary)] focus:border-[var(--accent-primary)]";
const LABEL = "flex flex-col gap-1.5 text-xs font-sans font-medium text-[var(--text-secondary)]";

const FORMS = [
  { value: "", label: "Any form" },
  { value: "protein-powders", label: "Protein powders" },
  { value: "protein-bars", label: "Protein bars" },
  { value: "rtd-drinks", label: "Ready-to-drink" },
  { value: "protein-spreads", label: "Peanut butter & spreads" },
];

const toPositiveNumber = (text: string) => {
  const value = Number(text);
  return Number.isFinite(value) && value > 0 ? value : null;
};

export function CostCalculator() {
  const [catalog, setCatalog] = useState<ProductWithVariants[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [weight, setWeight] = useState("");
  const [grams, setGrams] = useState("25");
  const [categorySlug, setCategorySlug] = useState("");
  const [diet, setDiet] = useState<"" | "vegetarian" | "vegan">("");
  const [hideRedFlags, setHideRedFlags] = useState(true);

  useEffect(() => {
    let isMounted = true;
    fetchCatalog()
      .then((products) => {
        if (isMounted) setCatalog(products);
      })
      .catch(() => {
        if (isMounted) setLoadFailed(true);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const weightKg = toPositiveNumber(weight);
  const gramsPerDay = toPositiveNumber(grams);

  const results = useMemo(() => {
    if (!catalog || !gramsPerDay) return [];
    return rankByDailyCost(catalog, {
      gramsPerDay,
      categorySlug: categorySlug || undefined,
      diet: diet || undefined,
      hideRedFlags,
    });
  }, [catalog, gramsPerDay, categorySlug, diet, hideRedFlags]);

  return (
    <div className="flex flex-col gap-6 font-sans">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-5 rounded-2xl bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)]">
        <label className={LABEL}>
          Protein from this product, per day (g)
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={300}
            value={grams}
            onChange={(e) => setGrams(e.target.value)}
            className={NUMBER_FIELD}
          />
        </label>
        <label className={LABEL}>
          Your weight in kg (optional)
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={300}
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
            placeholder="e.g. 70"
            className={NUMBER_FIELD}
          />
        </label>
        <label className={LABEL}>
          Form
          <select
            value={categorySlug}
            onChange={(e) => setCategorySlug(e.target.value)}
            className={SELECT_FIELD}
          >
            {FORMS.map((form) => (
              <option key={form.value} value={form.value}>
                {form.label}
              </option>
            ))}
          </select>
        </label>
        <label className={LABEL}>
          Diet
          <select
            value={diet}
            onChange={(e) => setDiet(e.target.value as typeof diet)}
            className={SELECT_FIELD}
          >
            <option value="">Any</option>
            <option value="vegetarian">Vegetarian</option>
            <option value="vegan">Vegan</option>
          </select>
        </label>
        <label className="sm:col-span-2 flex items-center gap-2.5 text-xs font-medium text-[var(--text-primary)] cursor-pointer">
          <input
            type="checkbox"
            checked={hideRedFlags}
            onChange={(e) => setHideRedFlags(e.target.checked)}
            className="accent-[var(--accent-primary)]"
          />
          Hide products with label red flags
        </label>
      </div>

      {weightKg && (
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
          For reference, ICMR-NIN&apos;s safe protein requirement for healthy Indian adults is{" "}
          <span className="font-mono tabular-nums font-semibold">{ICMR_RDA_G_PER_KG}g</span> per kg
          of body weight a day, which is about{" "}
          <strong className="font-mono tabular-nums text-[var(--text-primary)]">
            {icmrReferenceGrams(weightKg)}g/day
          </strong>{" "}
          at your weight, from all food combined.
        </p>
      )}

      {loadFailed && (
        <p role="alert" className="text-xs text-[var(--danger-text)]">
          Couldn&apos;t load the products. Please refresh the page.
        </p>
      )}

      {!catalog && !loadFailed && (
        <div
          className="h-64 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] skeleton-shimmer"
          aria-hidden="true"
        />
      )}

      {catalog && !gramsPerDay && (
        <p className="text-xs text-[var(--text-muted)]">
          Enter how much protein you want per day.
        </p>
      )}

      {catalog && gramsPerDay && results.length === 0 && (
        <p className="text-xs text-[var(--text-muted)]">No products match these choices.</p>
      )}

      {results.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-soft-sm)]">
          <table className="w-full min-w-[560px] border-collapse text-xs">
            <caption className="sr-only">
              Cheapest products for {gramsPerDay}g of protein a day
            </caption>
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-subtle)]/60 text-left text-[var(--text-muted)]">
                <th scope="col" className="p-3.5 font-semibold">
                  Product
                </th>
                <th scope="col" className="p-3.5 font-semibold">
                  Per day
                </th>
                <th scope="col" className="p-3.5 font-semibold">
                  Per 30 days
                </th>
                <th scope="col" className="p-3.5 font-semibold">
                  Packs in 30 days
                </th>
              </tr>
            </thead>
            <tbody>
              {results.map(({ product, variant, perDay, perMonth, packsPerMonth }) => {
                const { baseName, packInfo } = splitProductName(
                  product.name,
                  variant.variant_name
                );
                return (
                  <tr
                    key={variant.id}
                    className="border-b border-[var(--border-hairline)] last:border-b-0 hover:bg-[var(--bg-surface-subtle)]/40 transition-colors text-[var(--text-primary)]"
                  >
                    <td className="p-3.5">
                      <Link
                        href={`/product/${product.slug}`}
                        className="flex flex-col gap-0.5 hover:text-[var(--accent-primary)] transition-colors"
                      >
                        <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold">
                          {product.brand?.name}
                        </span>
                        <span className="font-heading font-bold text-sm">{baseName}</span>
                        <span className="text-xs text-[var(--text-secondary)]">
                          {packInfo ?? variant.variant_name}
                        </span>
                      </Link>
                    </td>
                    <td className="p-3.5 font-mono tabular-nums font-bold text-[var(--accent-primary)]">
                      {formatPrice(perDay)}
                    </td>
                    <td className="p-3.5 font-mono tabular-nums font-medium">
                      {formatPrice(perMonth)}
                    </td>
                    <td className="p-3.5 font-mono tabular-nums text-[var(--text-secondary)]">
                      {packsPerMonth.toFixed(1)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
