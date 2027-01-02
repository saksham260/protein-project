"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { useSearch } from "@/hooks/useSearch";
import { useRecentSearches } from "@/hooks/useRecentSearches";
import { cn, splitProductName, resetMobileZoom } from "@/lib/utils";

const SEARCH_SUGGESTIONS = [
  "Chips",
  "Bars",
  "Powders",
  "Drinks",
  "Snacks",
  "Amul",
  "MuscleBlaze",
  "Yoga Bar",
  "The Whole Truth",
  "Nakpro",
  "Cosmix",
  "Epigamia",
  "RiteBite",
  "Plantigo",
  "Phab",
  "Whey",
  "Isolate",
  "Buttermilk",
  "Biozyme",
  "Peanut",
  "Oats",
  "Plant",
];

export interface NavbarSearchProps {
  className?: string;
  placeholder?: string;
  isScrolled?: boolean;
  isSearchOpen?: boolean;
  onSearchOpenChange?: (open: boolean) => void;
}

export const NavbarSearch: React.FC<NavbarSearchProps> = ({
  className = "",
  placeholder,
  isScrolled = false,
  isSearchOpen: controlledSearchOpen,
  onSearchOpenChange,
}) => {
  const router = useRouter();
  const [internalSearchOpen, setInternalSearchOpen] = useState(false);
  const isSearchOpen = controlledSearchOpen ?? internalSearchOpen;

  // Stable across renders (onSearchOpenChange is Navbar's state setter), so listing it in the
  // click-outside effect's deps does not make that effect re-run on every render.
  const setSearchOpen = useCallback(
    (open: boolean) => {
      setInternalSearchOpen(open);
      onSearchOpenChange?.(open);
    },
    [onSearchOpenChange]
  );

  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const isExpanded = isScrolled || isSearchOpen || Boolean(query.trim());

  const [wordIndex, setWordIndex] = useState(0);
  const [displayedText, setDisplayedText] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const currentWord = SEARCH_SUGGESTIONS[wordIndex];
    let timer: NodeJS.Timeout;

    if (!isDeleting) {
      if (displayedText.length < currentWord.length) {
        timer = setTimeout(() => {
          setDisplayedText(currentWord.slice(0, displayedText.length + 1));
        }, 75);
      } else {
        timer = setTimeout(() => {
          setIsDeleting(true);
        }, 1500);
      }
    } else {
      if (displayedText.length > 0) {
        timer = setTimeout(() => {
          setDisplayedText(currentWord.slice(0, displayedText.length - 1));
        }, 40);
      } else {
        timer = setTimeout(() => {
          setIsDeleting(false);
          setWordIndex((prev) => (prev + 1) % SEARCH_SUGGESTIONS.length);
        }, 250);
      }
    }

    return () => clearTimeout(timer);
  }, [displayedText, isDeleting, wordIndex]);

  // Between words the typing animation is empty; show "Search for…" instead of Search for "".
  const activePlaceholder =
    placeholder || (displayedText ? `Search for "${displayedText}"` : "Search for…");

  const { results, isLoading } = useSearch(query, 250);
  const suggestions = results.slice(0, 5);

  const recent = useRecentSearches();
  const showRecent = isFocused && !query.trim() && recent.isSignedIn && recent.items.length > 0;

  const runSearch = (term: string) => {
    inputRef.current?.blur();
    resetMobileZoom();
    recent.record(term);
    router.push(`/search?q=${encodeURIComponent(term.trim())}`);
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (containerRef.current && containerRef.current.contains(target)) {
        return;
      }
      setIsOpen(false);
      setIsFocused(false);
      resetMobileZoom();
      if (!query.trim() && !isScrolled) {
        setSearchOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside, { passive: true });
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, [query, isScrolled, setSearchOpen]);

  const handleOpenSearch = (e: React.MouseEvent) => {
    if (!isExpanded) {
      setSearchOpen(true);
      setIsFocused(true);
      inputRef.current?.focus();
    } else if (e.target !== inputRef.current) {
      inputRef.current?.focus();
    }
  };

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
        recent.record(query);
        router.push(`/product/${suggestions[selectedIndex].slug}`);
        setIsOpen(false);
        setIsFocused(false);
      } else if (query.trim()) {
        runSearch(query);
        setIsOpen(false);
        setIsFocused(false);
      }
    } else if (e.key === "Escape") {
      setIsOpen(false);
      setIsFocused(false);
      inputRef.current?.blur();
      resetMobileZoom();
      if (!query.trim() && !isScrolled) {
        setSearchOpen(false);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isExpanded) {
      setSearchOpen(true);
      setIsFocused(true);
      inputRef.current?.focus();
      return;
    }
    inputRef.current?.blur();
    resetMobileZoom();
    if (query.trim()) {
      runSearch(query);
      setIsOpen(false);
      setIsFocused(false);
    } else {
      inputRef.current?.focus();
    }
  };

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative min-w-0 transition-[flex-grow,width,max-width,margin] duration-300 ease-out md:transition-none md:flex-1 md:w-full md:max-w-xl md:mx-4",
        (isOpen && query.trim()) || showRecent ? "z-50" : "z-30",
        isExpanded
          ? "flex-1 w-full mx-0.5"
          : "grow-0 w-8 max-w-[32px] shrink-0 mx-0",
        className
      )}
    >
      <form
        onSubmit={handleSubmit}
        onClick={handleOpenSearch}
        className={cn(
          "group relative flex items-center min-w-0 rounded-lg md:rounded-xl border overflow-hidden h-8 md:h-10 select-none bg-[var(--bg-surface-subtle)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] focus-within:bg-[var(--bg-surface)] focus-within:border-[var(--accent-primary)] focus-within:ring-2 focus-within:ring-[var(--accent-tint)] transition-[width,background-color,border-color,box-shadow] duration-300 ease-out md:w-full md:cursor-auto",
          isExpanded ? "w-full cursor-auto" : "w-8 cursor-pointer"
        )}
      >
        {/* Search Icon */}
        <div className="w-8 md:w-10 h-full flex items-center justify-center shrink-0 text-[var(--text-muted)] group-focus-within:text-[var(--accent-primary)] transition-colors pointer-events-none">
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
        </div>

        {/* Input */}
        <input
          ref={inputRef}
          type="text"
          value={query}
          aria-label="Search protein products"
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
            setSelectedIndex(-1);
          }}
          onFocus={() => {
            setIsFocused(true);
            setSearchOpen(true);
            if (query.trim()) setIsOpen(true);
          }}
          onBlur={(e) => {
            if (containerRef.current && containerRef.current.contains(e.relatedTarget as Node)) {
              return;
            }
            setIsFocused(false);
            resetMobileZoom();
            if (!query.trim() && !isScrolled) {
              setSearchOpen(false);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={activePlaceholder}
          tabIndex={0}
          className={cn(
            "min-w-0 h-full text-[var(--text-primary)] text-base md:text-sm placeholder:text-xs md:placeholder:text-sm font-sans placeholder:text-[var(--text-muted)] bg-transparent outline-none focus-visible:outline-none! pr-6 md:pr-8 md:relative md:flex-1 md:w-full md:opacity-100 md:pointer-events-auto md:block md:transition-none",
            isExpanded
              ? "relative flex-1 w-full opacity-100 block transition-opacity duration-200"
              : "max-md:absolute max-md:inset-0 max-md:w-full max-md:h-full max-md:opacity-0 max-md:z-10 max-md:cursor-pointer"
          )}
        />

        {/* Clear button */}
        {query && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setQuery("");
              setIsOpen(false);
              inputRef.current?.focus();
            }}
            className={cn(
              "absolute max-md:right-1.5 right-2.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1 transition-colors cursor-pointer z-20",
              !isExpanded && "max-md:hidden"
            )}
            aria-label="Clear search text"
          >
            ✕
          </button>
        )}
      </form>

      {/* Recent searches */}
      {showRecent && (
        <div className="max-md:fixed max-md:left-3 max-md:right-3 max-md:top-14 md:absolute md:top-full md:left-0 md:right-0 z-[100] md:mt-2 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-xl)] overflow-hidden py-2 font-sans text-xs">
          <div className="px-4 py-1.5 flex items-center justify-between border-b border-[var(--border-hairline)]">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Recent searches
            </span>
            <button
              type="button"
              onClick={recent.clear}
              className="text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--accent-primary)] transition-colors cursor-pointer"
            >
              Clear all
            </button>
          </div>
          {recent.items.map((item) => (
            <div
              key={item.key}
              className="flex items-center hover:bg-[var(--bg-surface-subtle)] transition-colors"
            >
              <button
                type="button"
                onClick={() => {
                  setQuery(item.query);
                  setIsOpen(false);
                  setIsFocused(false);
                  runSearch(item.query);
                }}
                className="flex-1 min-w-0 flex items-center gap-3 px-4 py-2.5 text-left text-[var(--text-primary)] cursor-pointer"
              >
                <span aria-hidden="true" className="text-[var(--text-muted)]">
                  🕘
                </span>
                <span className="truncate font-sans text-xs sm:text-sm">{item.query}</span>
              </button>
              <button
                type="button"
                onClick={() => recent.remove(item.key)}
                aria-label={`Remove ${item.query} from recent searches`}
                className="px-3.5 py-2.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Live Dropdown Suggestions */}
      {isOpen && query.trim() && (
        <div className="max-md:fixed max-md:left-3 max-md:right-3 max-md:top-14 md:absolute md:top-full md:left-0 md:right-0 z-[100] md:mt-2 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-xl)] overflow-hidden py-2 font-sans text-xs">
          {isLoading ? (
            <div className="p-4 text-[var(--text-muted)] text-center">Searching…</div>
          ) : suggestions.length === 0 ? (
            <div className="p-4 text-[var(--text-muted)] text-center">
              No matching products. Press Enter for full search.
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
                      recent.record(query);
                      setIsOpen(false);
                      setIsFocused(false);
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
                        <span className="font-semibold text-[var(--text-primary)] font-sans text-xs sm:text-sm line-clamp-1">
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

                    {variant?.mrp_inr && (
                      <div className="flex items-baseline gap-0.5 font-mono tabular-nums text-[var(--text-primary)] shrink-0 pl-2">
                        <span className="text-xs font-medium text-[var(--text-muted)]">₹</span>
                        <span className="text-sm sm:text-base font-bold tracking-tight">
                          {variant.mrp_inr.toLocaleString("en-IN")}
                        </span>
                      </div>
                    )}
                  </Link>
                );
              })}
              <Link
                href={`/search?q=${encodeURIComponent(query.trim())}`}
                onClick={() => {
                  recent.record(query);
                  setIsOpen(false);
                  setIsFocused(false);
                  inputRef.current?.blur();
                  resetMobileZoom();
                }}
                className="px-4 py-2.5 bg-[var(--bg-surface-subtle)] text-center text-[var(--accent-primary)] font-sans font-semibold text-xs hover:bg-[var(--accent-tint)] border-t border-[var(--border-hairline)] transition-colors"
              >
                View all results for &quot;{query}&quot; →
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
