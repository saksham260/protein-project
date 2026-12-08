"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { NavbarSearch } from "@/components/search/NavbarSearch";
import { CartButton } from "@/components/cart/CartButton";
import { LoginButton } from "@/components/auth/LoginButton";
import { LocationButton } from "@/components/location/LocationButton";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { useCategory } from "@/context/CategoryContext";
import { PRIMARY_CATEGORY_TABS, SECONDARY_CATEGORIES } from "@/components/layout/CategoryBar";
import { CATEGORIES } from "@/lib/constants";
import { cn } from "@/lib/utils";

export const Navbar: React.FC = () => {
  const router = useRouter();
  const pathname = usePathname();
  const isHome = pathname === "/";
  const [isScrolled, setIsScrolled] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const isMobileExpanded = isScrolled || isSearchOpen;

  const { activeCategory, setActiveCategory } = useCategory();
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const handleScroll = () => {
      const top = window.scrollY || document.documentElement.scrollTop || 0;
      setIsScrolled(top > 8);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const currentTab = pathname.startsWith("/category/")
      ? pathname.replace("/category/", "").split("/")[0]
      : pathname === "/top-picks"
      ? "top-picks"
      : isHome
      ? activeCategory
      : null;

    if (currentTab && tabRefs.current[currentTab]) {
      tabRefs.current[currentTab]?.scrollIntoView({
        behavior: "smooth",
        inline: "center",
        block: "nearest",
      });
    }
  }, [pathname, isHome, activeCategory]);

  // Mobile categories dropdown state
  const [isMobileCategoriesOpen, setIsMobileCategoriesOpen] = useState(false);
  const categoriesDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (
        categoriesDropdownRef.current &&
        !categoriesDropdownRef.current.contains(e.target as Node)
      ) {
        setIsMobileCategoriesOpen(false);
      }
    };
    if (isMobileCategoriesOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("touchstart", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, [isMobileCategoriesOpen]);

  // Desktop More Categories dropdown state
  const [isDesktopMoreOpen, setIsDesktopMoreOpen] = useState(false);
  const desktopMoreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (
        desktopMoreRef.current &&
        !desktopMoreRef.current.contains(e.target as Node)
      ) {
        setIsDesktopMoreOpen(false);
      }
    };
    if (isDesktopMoreOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("touchstart", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, [isDesktopMoreOpen]);

  // Close menus on route change
  const [menusPathname, setMenusPathname] = useState(pathname);
  if (menusPathname !== pathname) {
    setMenusPathname(pathname);
    setIsMobileCategoriesOpen(false);
    setIsDesktopMoreOpen(false);
  }

  const currentCategorySlug = pathname.startsWith("/category/")
    ? pathname.replace("/category/", "").split("/")[0]
    : null;

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full bg-[var(--glass-bg)] backdrop-blur-md border-b border-[var(--border-hairline)] transition-shadow duration-200 select-none",
        isScrolled && "shadow-[var(--shadow-soft-sm)]"
      )}
    >
      {/* Row 1: Brand, Search, Utility Actions */}
      <div
        className={cn(
          "container max-w-7xl mx-auto px-2 md:px-6 lg:px-8 h-14 md:h-15 flex items-center md:justify-between gap-1 md:gap-4 relative",
          isSearchOpen ? "z-40" : "z-30"
        )}
      >
        {/* Brand Logo */}
        <Link
          href="/"
          onClick={() => setActiveCategory("all")}
          className="flex items-center gap-1.5 md:gap-2.5 group shrink-0"
        >
          <span className="w-7 h-7 md:w-8 md:h-8 rounded-xl bg-[var(--accent-primary)] flex items-center justify-center text-[var(--accent-on-primary)] font-extrabold text-xs md:text-sm shadow-xs group-hover:bg-[var(--accent-primary-hover)] transition-colors shrink-0">
            ⚡
          </span>
          <div
            className={cn(
              "flex flex-col justify-center overflow-hidden origin-left transition-[max-width,opacity,margin] duration-300 ease-out md:transition-none md:max-w-[220px] md:opacity-100 md:pointer-events-auto md:ml-0",
              isMobileExpanded
                ? "max-w-0 opacity-0 pointer-events-none -ml-1.5"
                : "max-w-[110px] opacity-100 ml-0"
            )}
          >
            <span className="font-heading text-xs md:text-base font-extrabold tracking-tight text-[var(--text-primary)] leading-none whitespace-nowrap">
              Protein Engine
            </span>
          </div>
        </Link>

        {/* Mobile-only animated flex spacer: pushes collapsed search icon right when unscrolled, smoothly shrinks to 0 on scroll */}
        <div
          aria-hidden="true"
          className={cn(
            "md:hidden transition-[flex-grow] duration-300 ease-out",
            isMobileExpanded ? "grow-0 w-0" : "grow"
          )}
        />

        {/* Search Bar */}
        <NavbarSearch
          isScrolled={isScrolled}
          isSearchOpen={isSearchOpen}
          onSearchOpenChange={setIsSearchOpen}
        />

        {/* User Actions: Location, Theme, Login & Compare Cart */}
        <div className="flex items-center gap-1 md:gap-2 shrink-0">
          <LocationButton hideTextOnMobile={isMobileExpanded} />
          <ThemeToggle />
          <LoginButton hideTextOnMobile={isMobileExpanded} />
          <CartButton hideTextOnMobile={isMobileExpanded} />
        </div>
      </div>

      {/* Row 2: Docked Seamless Horizontal Category Tab Strip */}
      <div className="w-full border-t border-[var(--border-hairline)]/80 bg-[var(--bg-surface)]/75">
        <div className="container max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 relative z-20">
          {/* Desktop Horizontal Tab Strip */}
          <nav
            aria-label="Product categories"
            className="hidden md:flex items-center justify-center gap-1 lg:gap-2 -mb-px"
          >
            {PRIMARY_CATEGORY_TABS.map((tab) => {
              const isTabActive =
                tab.id === "all"
                  ? pathname === "/" && activeCategory === "all"
                  : tab.id === "top-picks"
                  ? pathname === "/top-picks" || (pathname === "/" && activeCategory === "top-picks")
                  : currentCategorySlug === tab.id;

              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  type="button"
                  onClick={() => {
                    if (tab.id === "all") {
                      setActiveCategory("all");
                      if (pathname !== "/") {
                        router.push("/");
                      } else {
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }
                    } else if (tab.id === "top-picks") {
                      router.push("/top-picks");
                    } else {
                      router.push(`/category/${tab.id}`);
                    }
                  }}
                  className={cn(
                    "relative flex items-center gap-1.5 px-3.5 py-2.5 text-xs lg:text-[13px] font-sans whitespace-nowrap cursor-pointer border-b-2 transition-colors",
                    isTabActive
                      ? "border-[var(--accent-primary)] text-[var(--accent-primary)] font-semibold"
                      : "border-transparent text-[var(--text-secondary)] font-medium hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                  )}
                >
                  <span className="text-sm leading-none" aria-hidden="true">
                    {tab.icon}
                  </span>
                  <span>{tab.name}</span>
                </button>
              );
            })}

            {/* Desktop More Categories Dropdown */}
            {(() => {
              const activeSecondaryCat = SECONDARY_CATEGORIES.find(
                (c) => c.slug === currentCategorySlug
              );
              const isSecondaryActive = Boolean(activeSecondaryCat);

              return (
                <div className="relative shrink-0" ref={desktopMoreRef}>
                  <button
                    type="button"
                    onClick={() => setIsDesktopMoreOpen((prev) => !prev)}
                    aria-expanded={isDesktopMoreOpen}
                    aria-label="Toggle more categories"
                    className={cn(
                      "relative flex items-center gap-1.5 px-3.5 py-2.5 text-xs lg:text-[13px] font-sans whitespace-nowrap cursor-pointer border-b-2 transition-colors",
                      isSecondaryActive || isDesktopMoreOpen
                        ? "border-[var(--accent-primary)] text-[var(--accent-primary)] font-semibold"
                        : "border-transparent text-[var(--text-secondary)] font-medium hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                    )}
                  >
                    <span className="text-sm leading-none" aria-hidden="true">
                      {activeSecondaryCat ? activeSecondaryCat.icon : "✨"}
                    </span>
                    <span>
                      {activeSecondaryCat ? activeSecondaryCat.name : "More Categories"}
                    </span>
                    <svg
                      className={cn(
                        "w-3.5 h-3.5 transition-transform duration-200 shrink-0",
                        isDesktopMoreOpen && "rotate-180"
                      )}
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </button>

                  {isDesktopMoreOpen && (
                    <div className="absolute top-full right-0 mt-1.5 w-[320px] p-2 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-xl)] z-50 flex flex-col gap-0.5">
                      <div className="px-3 py-2 border-b border-[var(--border-hairline)] flex items-center justify-between">
                        <span className="text-[11px] font-sans font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          More Categories
                        </span>
                        <span className="text-[11px] font-mono font-semibold text-[var(--accent-primary)]">
                          {SECONDARY_CATEGORIES.length}
                        </span>
                      </div>

                      <div className="flex flex-col gap-0.5 pt-1">
                        {SECONDARY_CATEGORIES.map((cat) => {
                          const isCatActive = currentCategorySlug === cat.slug;
                          return (
                            <button
                              key={cat.slug}
                              type="button"
                              onClick={() => {
                                setIsDesktopMoreOpen(false);
                                router.push(`/category/${cat.slug}`);
                              }}
                              className={cn(
                                "flex items-center justify-between p-2.5 rounded-xl text-left transition-colors text-sm font-sans cursor-pointer",
                                isCatActive
                                  ? "bg-[var(--accent-tint)] text-[var(--accent-primary)] font-semibold"
                                  : "text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)]"
                              )}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="text-lg shrink-0" aria-hidden="true">
                                  {cat.icon}
                                </span>
                                <div className="truncate">
                                  <div className="font-semibold tracking-tight truncate text-xs sm:text-sm">
                                    {cat.name}
                                  </div>
                                  <div className="text-[11px] text-[var(--text-muted)] truncate">
                                    {cat.description}
                                  </div>
                                </div>
                              </div>
                              {isCatActive && (
                                <span className="text-[var(--accent-primary)] text-xs font-bold pl-2">
                                  ✓
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </nav>

          {/* Mobile Docked Tab Bar */}
          {(() => {
            const isHomeActive = pathname === "/" && activeCategory === "all";
            const isTopPicksActive =
              pathname === "/top-picks" || (pathname === "/" && activeCategory === "top-picks");
            const isCategoryActive = currentCategorySlug !== null;
            const activeCatObj = CATEGORIES.find((c) => c.slug === currentCategorySlug);

            return (
              <div className="flex md:hidden items-center justify-between gap-1 w-full relative -mb-px">
                <button
                  type="button"
                  onClick={() => {
                    setActiveCategory("all");
                    setIsMobileCategoriesOpen(false);
                    if (pathname !== "/") {
                      router.push("/");
                    } else {
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }
                  }}
                  className={cn(
                    "flex-1 flex items-center justify-center gap-1.5 px-2 py-2.5 text-xs font-sans whitespace-nowrap cursor-pointer border-b-2 transition-colors",
                    isHomeActive
                      ? "border-[var(--accent-primary)] text-[var(--accent-primary)] font-semibold"
                      : "border-transparent text-[var(--text-secondary)] font-medium"
                  )}
                >
                  <span className="text-sm" aria-hidden="true">
                    🏠
                  </span>
                  <span>Home</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsMobileCategoriesOpen(false);
                    router.push("/top-picks");
                  }}
                  className={cn(
                    "flex-1 flex items-center justify-center gap-1.5 px-2 py-2.5 text-xs font-sans whitespace-nowrap cursor-pointer border-b-2 transition-colors",
                    isTopPicksActive
                      ? "border-[var(--accent-primary)] text-[var(--accent-primary)] font-semibold"
                      : "border-transparent text-[var(--text-secondary)] font-medium"
                  )}
                >
                  <span className="text-sm" aria-hidden="true">
                    🏆
                  </span>
                  <span>Top Picks</span>
                </button>

                <div className="flex-1 relative" ref={categoriesDropdownRef}>
                  <button
                    type="button"
                    onClick={() => setIsMobileCategoriesOpen((prev) => !prev)}
                    aria-expanded={isMobileCategoriesOpen}
                    aria-label="Toggle categories menu"
                    className={cn(
                      "w-full flex items-center justify-center gap-1 px-2 py-2.5 text-xs font-sans whitespace-nowrap cursor-pointer border-b-2 transition-colors",
                      isCategoryActive || isMobileCategoriesOpen
                        ? "border-[var(--accent-primary)] text-[var(--accent-primary)] font-semibold"
                        : "border-transparent text-[var(--text-secondary)] font-medium"
                    )}
                  >
                    <span className="text-sm" aria-hidden="true">
                      {activeCatObj?.icon || "🏷️"}
                    </span>
                    <span className="truncate">{activeCatObj?.name || "Categories"}</span>
                    <svg
                      className={cn(
                        "w-3 h-3 transition-transform duration-200 shrink-0",
                        isMobileCategoriesOpen && "rotate-180"
                      )}
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </button>

                  {isMobileCategoriesOpen && (
                    <div className="absolute top-full right-0 w-[280px] max-w-[calc(100vw-24px)] mt-1.5 p-2 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-xl)] z-50 flex flex-col gap-0.5 max-h-[75vh] overflow-y-auto">
                      <div className="px-3 py-1.5 border-b border-[var(--border-hairline)] flex items-center justify-between">
                        <span className="text-[11px] font-sans font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Categories
                        </span>
                        <span className="text-[11px] font-mono font-semibold text-[var(--accent-primary)]">
                          {CATEGORIES.length}
                        </span>
                      </div>

                      <div className="flex flex-col gap-0.5 pt-1">
                        {CATEGORIES.map((cat) => {
                          const isCatActive = currentCategorySlug === cat.slug;
                          return (
                            <button
                              key={cat.slug}
                              type="button"
                              onClick={() => {
                                setIsMobileCategoriesOpen(false);
                                router.push(`/category/${cat.slug}`);
                              }}
                              className={cn(
                                "flex items-center justify-between p-2.5 rounded-xl text-left transition-colors text-xs font-sans cursor-pointer",
                                isCatActive
                                  ? "bg-[var(--accent-tint)] text-[var(--accent-primary)] font-semibold"
                                  : "text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)]"
                              )}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="text-base shrink-0" aria-hidden="true">
                                  {cat.icon}
                                </span>
                                <div className="flex flex-col min-w-0">
                                  <span className="font-semibold leading-tight truncate">
                                    {cat.name}
                                  </span>
                                  <span className="text-[10px] text-[var(--text-muted)] line-clamp-1 leading-tight mt-0.5">
                                    {cat.description}
                                  </span>
                                </div>
                              </div>
                              <span className="text-xs ml-2 shrink-0 text-[var(--text-muted)]">
                                →
                              </span>
                            </button>
                          );
                        })}

                        <div className="pt-1 mt-1 border-t border-[var(--border-hairline)]">
                          <Link
                            href="/explore"
                            onClick={() => setIsMobileCategoriesOpen(false)}
                            className="flex items-center justify-between p-2.5 rounded-xl text-xs font-semibold text-[var(--accent-primary)] hover:bg-[var(--bg-surface-subtle)] transition-colors"
                          >
                            <div className="flex items-center gap-2">
                              <span aria-hidden="true">⚡</span>
                              <span>Explore All Products</span>
                            </div>
                            <span>→</span>
                          </Link>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </header>
  );
};
