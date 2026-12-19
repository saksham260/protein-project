"use client";

import React, { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { useRecentSearches } from "@/hooks/useRecentSearches";
import { useSearch } from "@/hooks/useSearch";
import { effectiveCostPerGram } from "@/lib/metrics";
import { AnimatedSearchButton } from "@/components/ui/AnimatedSearchButton";
import { cn, formatPricePerGram, splitProductName, resetMobileZoom } from "@/lib/utils";

export interface SearchBarProps {
  id?: string;
  placeholder?: string;
  initialValue?: string;
  autoFocus?: boolean;
  className?: string;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  id = "hero-search-input",
  placeholder = "Search products, brands, or ingredients (e.g. Whey, Amul, Isolate)...",
  initialValue = "",
  autoFocus = false,
  className = "",
}) => {
  const router = useRouter();
  const [query, setQuery] = useState(initialValue);
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const { results, isLoading } = useSearch(query, 250);
  const suggestions = results.slice(0, 5);
  const recent = useRecentSearches();

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        resetMobileZoom();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : suggestions.length - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      inputRef.current?.blur();
      resetMobileZoom();
      if (selectedIndex >= 0 && suggestions[selectedIndex]) {
        router.push(`/product/${suggestions[selectedIndex].slug}`);
        setIsOpen(false);
      } else if (query.trim()) {
        recent.record(query);
        router.push(`/search?q=${encodeURIComponent(query.trim())}`);
        setIsOpen(false);
      }
    } else if (e.key === "Escape") {
      setIsOpen(false);
      inputRef.current?.blur();
      resetMobileZoom();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    inputRef.current?.blur();
    resetMobileZoom();
    if (query.trim()) {
      recent.record(query);
      router.push(`/search?q=${encodeURIComponent(query.trim())}`);
      setIsOpen(false);
    }
  };

  return (
    <div
      ref={containerRef}
      className={cn("relative w-full font-sans", isOpen && query.trim() ? "z-50" : "z-30", className)}
    >
      <form onSubmit={handleSubmit} className="relative flex items-center w-full">
        <input
          ref={inputRef}
          id={id}
          type="text"
          value={query}
          autoFocus={autoFocus}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
            setSelectedIndex(-1);
          }}
          onFocus={() => setIsOpen(Boolean(query.trim()))}
          onBlur={(e) => {
            if (containerRef.current && containerRef.current.contains(e.relatedTarget as Node)) {
              return;
            }
            setIsOpen(false);
            resetMobileZoom();
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full pl-5 sm:pl-6 pr-14 sm:pr-16 py-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] text-base md:text-sm placeholder:text-xs sm:placeholder:text-sm font-sans placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] shadow-[var(--shadow-soft-md)] transition-colors"
        />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setIsOpen(false);
                inputRef.current?.focus();
              }}
              className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1.5 transition-colors cursor-pointer"
              aria-label="Clear search"
            >
              ✕
            </button>
          )}
          <AnimatedSearchButton />
        </div>
      </form>

      {isOpen && query.trim() && (
        <div className="absolute top-full left-0 right-0 z-[100] mt-2 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-xl)] overflow-hidden py-2 animate-fade-in text-xs">
          {isLoading ? (
            <div className="p-4 text-[var(--text-muted)] text-center">Searching database…</div>
          ) : suggestions.length === 0 ? (
            <div className="p-4 text-[var(--text-muted)] text-center">
              No matching products. Press Enter to full-text search.
            </div>
          ) : (
            <div className="flex flex-col">
              <div className="px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Matches
              </div>
              {suggestions.map((p, idx) => {
                const variant = p.variants[0];
                const imageUrl = variant?.image_url || p.image_url;
                const isSelected = idx === selectedIndex;
                const { baseName, packInfo } = splitProductName(p.name, variant?.variant_name);
                return (
                  <Link
                    key={p.id}
                    href={`/product/${p.slug}`}
                    onClick={() => {
                      setIsOpen(false);
                      inputRef.current?.blur();
                      resetMobileZoom();
                    }}
                    className={cn(
                      "flex items-center justify-between px-3.5 py-2.5 transition-colors gap-3",
                      isSelected
                        ? "bg-[var(--accent-tint)] text-[var(--text-primary)]"
                        : "text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)]"
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative w-10 h-10 rounded-lg bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] overflow-hidden shrink-0 flex items-center justify-center p-1">
                        {imageUrl ? (
                          <Image
                            src={imageUrl}
                            alt={p.name}
                            fill
                            className="object-contain p-0.5"
                            sizes="40px"
                          />
                        ) : (
                          <span className="text-base select-none">{p.category?.icon || "⚡"}</span>
                        )}
                      </div>

                      <div className="flex flex-col min-w-0">
                        <span className="font-semibold text-[var(--text-primary)] text-sm line-clamp-1">
                          {baseName}
                        </span>
                        {packInfo && (
                          <span className="text-[11px] font-medium text-[var(--accent-primary)] leading-tight">
                            {packInfo}
                          </span>
                        )}
                        <span className="text-[11px] text-[var(--text-muted)] truncate">
                          {p.brand.name} · {p.category.name}
                        </span>
                      </div>
                    </div>

                    {variant?.mrp_inr ? (
                      <div className="flex items-baseline gap-0.5 font-mono tabular-nums text-[var(--text-primary)] shrink-0 pl-2">
                        <span className="text-xs font-medium text-[var(--text-muted)]">₹</span>
                        <span className="text-sm sm:text-base font-bold tracking-tight">
                          {variant.mrp_inr.toLocaleString("en-IN")}
                        </span>
                      </div>
                    ) : variant?.cost_per_g_protein ? (
                      <div className="flex items-center gap-1 font-mono tabular-nums font-bold text-[var(--accent-primary)] shrink-0 pl-2">
                        <span>{formatPricePerGram(effectiveCostPerGram(variant))}</span>
                      </div>
                    ) : null}
                  </Link>
                );
              })}
              <div className="border-t border-[var(--border-hairline)] mt-1 pt-1 px-4">
                <button
                  type="button"
                  onClick={handleSubmit}
                  className="w-full text-left py-2 text-xs text-[var(--accent-primary)] hover:underline font-semibold cursor-pointer"
                >
                  View all results for &quot;{query}&quot; →
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
