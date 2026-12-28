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
import { SITE_NAME } from "@/lib/site";
import { NavCategoryIcon } from "@/components/layout/NavCategoryIcon";
import { cn } from "@/lib/utils";

/**
 * Home tab icon (24px grid, drawn at 20px), always in the brand green: a line house, or a solid
 * house with a door cut out when Home is the selected tab (`filled`). On devices with a mouse,
 * hovering the tab (`group/navtab`) shows the solid house too.
 */
const HomeIcon = ({ filled = false }: { filled?: boolean }) => (
  <svg
    viewBox="0 0 24 24"
    className="w-5 h-5 shrink-0 text-[var(--accent-primary)]"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <g className={filled ? "hidden" : "group-hover/navtab:hidden"}>
      <path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19Z" />
      <path d="M10 20.5v-5.5h4v5.5" />
    </g>
    <path
      className={filled ? undefined : "hidden group-hover/navtab:inline"}
      fill="currentColor"
      fillRule="evenodd"
      d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19Z M9 20.5V14.5a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 .5.5v6Z"
    />
  </svg>
);

// Shared by the real category tabs and the hidden measuring copy, so measured widths match.
// `group/navtab` lets the icons inside switch to their clicked look while the tab is hovered.
const TAB_CLASS =
  "group/navtab relative flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs lg:text-[13px] font-sans whitespace-nowrap cursor-pointer border-b-2 transition-colors";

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

  // Category tab strip ("priority+" navigation): Home, then as many primary category tabs as fit
  // the current width, then a "More" menu holding the tabs that did not fit plus the secondary
  // categories. Narrowing the window moves tabs into the menu one at a time; widening brings them back.
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  // null until measured in the browser. Until then CSS reproduces the old layout (all tabs from md up,
  // Home + Categories below md), so the server-rendered page looks right before hydration.
  const [visibleCount, setVisibleCount] = useState<number | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setIsMoreOpen(false);
      }
    };
    if (isMoreOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("touchstart", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, [isMoreOpen]);

  const homeTab = PRIMARY_CATEGORY_TABS[0];
  const categoryTabs = PRIMARY_CATEGORY_TABS.slice(1);

  const currentCategorySlug = pathname.startsWith("/category/")
    ? pathname.replace("/category/", "").split("/")[0]
    : null;
  const currentCategory = CATEGORIES.find((c) => c.slug === currentCategorySlug);

  // Measure the hidden copy of the strip (Home, every category tab, the widest More label) and
  // count how many category tabs fit next to Home and More. ResizeObserver fires once on observe
  // and again on every width change; fonts.ready re-measures once web fonts have loaded.
  useEffect(() => {
    const nav = navRef.current;
    const measure = measureRef.current;
    if (!nav || !measure) return;
    const compute = () => {
      const items = Array.from(measure.children) as HTMLElement[];
      const homeEl = items.find((el) => el.dataset.measure === "home");
      const moreEls = items.filter((el) => el.dataset.measure === "more");
      const tabEls = items.filter((el) => el.dataset.measure === "tab");
      if (!homeEl || moreEls.length === 0) return;
      const gap = parseFloat(getComputedStyle(nav).columnGap) || 0;
      const available = nav.clientWidth;
      const moreWidth = Math.max(...moreEls.map((el) => el.getBoundingClientRect().width));
      let used = homeEl.getBoundingClientRect().width + gap + moreWidth;
      let count = 0;
      for (const el of tabEls) {
        const width = el.getBoundingClientRect().width;
        if (used + gap + width > available) break;
        used += gap + width;
        count += 1;
      }
      setVisibleCount(count);
    };
    const observer = new ResizeObserver(compute);
    observer.observe(nav);
    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) compute();
    });
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [currentCategorySlug]);

  const visibleTabs = visibleCount === null ? categoryTabs : categoryTabs.slice(0, visibleCount);
  const overflowTabs = visibleCount === null ? categoryTabs : categoryTabs.slice(visibleCount);
  const menuCategories = [
    ...overflowTabs.flatMap((tab) => CATEGORIES.filter((c) => c.slug === tab.id)),
    ...SECONDARY_CATEGORIES,
  ];
  // The category shown on the More button when the current page's category lives in the menu
  const activeMenuCategory =
    visibleCount === null
      ? SECONDARY_CATEGORIES.find((c) => c.slug === currentCategorySlug)
      : menuCategories.find((c) => c.slug === currentCategorySlug);
  const isCompact = visibleCount === 0; // only Home + Categories fit: both stretch to half width

  // Close menus on route change
  const [menusPathname, setMenusPathname] = useState(pathname);
  if (menusPathname !== pathname) {
    setMenusPathname(pathname);
    setIsMoreOpen(false);
  }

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
            <span className="font-heading text-xs md:text-base font-extrabold tracking-tight text-[var(--text-primary)] leading-none whitespace-nowrap py-[0.2em]">
              {SITE_NAME}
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

      {/* Row 2: one category tab strip for every width (tabs that don't fit go into the More menu) */}
      <div className="w-full border-t border-[var(--border-hairline)]/80 bg-[var(--bg-surface)]/75">
        <div className="container max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 relative z-20">
          {/* Hidden copy used only to measure tab widths; same classes as the real tabs */}
          <div
            ref={measureRef}
            aria-hidden="true"
            className="absolute left-0 top-0 flex w-max invisible pointer-events-none"
          >
            <span data-measure="home" className={TAB_CLASS}>
              <HomeIcon />
              <span>{homeTab.name}</span>
            </span>
            {categoryTabs.map((tab) => (
              <span key={tab.id} data-measure="tab" className={TAB_CLASS}>
                <NavCategoryIcon slug={tab.id} emoji={tab.icon} />
                <span>{tab.name}</span>
              </span>
            ))}
            <span data-measure="more" className={TAB_CLASS}>
              <NavCategoryIcon slug="more-categories" />
              <span>More Categories</span>
              <span className="w-3.5 h-3.5" />
            </span>
            {currentCategory && (
              <span data-measure="more" className={TAB_CLASS}>
                <NavCategoryIcon slug={currentCategory.slug} emoji={currentCategory.icon} active />
                <span>{currentCategory.name}</span>
                <span className="w-3.5 h-3.5" />
              </span>
            )}
          </div>

          <nav
            ref={navRef}
            aria-label="Product categories"
            className={cn(
              "flex items-center w-full gap-1 lg:gap-2 -mb-px",
              isCompact ? "justify-between" : "justify-center"
            )}
          >
            {/* Home */}
            {(() => {
              const isHomeActive = pathname === "/" && activeCategory === "all";
              return (
                <button
                  ref={(el) => {
                    tabRefs.current[homeTab.id] = el;
                  }}
                  type="button"
                  onClick={() => {
                    setActiveCategory("all");
                    setIsMoreOpen(false);
                    if (pathname !== "/") {
                      router.push("/");
                    } else {
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }
                  }}
                  className={cn(
                    TAB_CLASS,
                    (isCompact || visibleCount === null) && "max-md:flex-1",
                    isCompact && "flex-1",
                    isHomeActive
                      ? "border-[var(--accent-primary)] text-[var(--accent-primary)] font-semibold"
                      : "border-transparent text-[var(--text-secondary)] font-medium hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                  )}
                >
                  <HomeIcon filled={isHomeActive} />
                  <span>{homeTab.name}</span>
                </button>
              );
            })()}

            {/* Category tabs that fit */}
            {visibleTabs.map((tab) => {
              const isTabActive = currentCategorySlug === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  type="button"
                  onClick={() => router.push(`/category/${tab.id}`)}
                  className={cn(
                    TAB_CLASS,
                    // Before measuring, match the old layout: category tabs only from md up
                    visibleCount === null && "max-md:hidden",
                    isTabActive
                      ? "border-[var(--accent-primary)] text-[var(--accent-primary)] font-semibold"
                      : "border-transparent text-[var(--text-secondary)] font-medium hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                  )}
                >
                  <NavCategoryIcon slug={tab.id} emoji={tab.icon} active={isTabActive} />
                  <span>{tab.name}</span>
                </button>
              );
            })}

            {/* More / Categories menu */}
            <div
              className={cn(
                "relative shrink-0",
                (isCompact || visibleCount === null) && "max-md:flex-1",
                isCompact && "flex-1"
              )}
              ref={moreRef}
            >
              <button
                type="button"
                onClick={() => setIsMoreOpen((prev) => !prev)}
                aria-expanded={isMoreOpen}
                aria-label="Toggle more categories"
                className={cn(
                  TAB_CLASS,
                  "w-full",
                  activeMenuCategory || isMoreOpen
                    ? "border-[var(--accent-primary)] text-[var(--accent-primary)] font-semibold"
                    : "border-transparent text-[var(--text-secondary)] font-medium hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                )}
              >
                {activeMenuCategory ? (
                  <NavCategoryIcon
                    slug={activeMenuCategory.slug}
                    emoji={activeMenuCategory.icon}
                    active
                  />
                ) : (
                  <NavCategoryIcon slug="more-categories" active={isMoreOpen} />
                )}
                {activeMenuCategory ? (
                  <span className="truncate">{activeMenuCategory.name}</span>
                ) : visibleCount === null ? (
                  <>
                    <span className="md:hidden">Categories</span>
                    <span className="max-md:hidden">More Categories</span>
                  </>
                ) : (
                  <span>{isCompact ? "Categories" : "More Categories"}</span>
                )}
                <svg
                  className={cn(
                    "w-3.5 h-3.5 transition-transform duration-200 shrink-0",
                    isMoreOpen && "rotate-180"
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

              {isMoreOpen && (
                <div className="absolute top-full right-0 mt-1.5 w-[320px] max-w-[calc(100vw-24px)] max-h-[75vh] overflow-y-auto p-2 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-xl)] z-50 flex flex-col gap-0.5">
                  <div className="px-3 py-2 border-b border-[var(--border-hairline)] flex items-center justify-between">
                    <span className="text-[11px] font-sans font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      {isCompact ? "Categories" : "More Categories"}
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-[var(--accent-primary)]">
                      {menuCategories.length}
                    </span>
                  </div>

                  <div className="flex flex-col gap-0.5 pt-1">
                    {menuCategories.map((cat) => {
                      const isCatActive = currentCategorySlug === cat.slug;
                      return (
                        <button
                          key={cat.slug}
                          type="button"
                          onClick={() => {
                            setIsMoreOpen(false);
                            router.push(`/category/${cat.slug}`);
                          }}
                          className={cn(
                            "group/navtab flex items-center justify-between p-2.5 rounded-xl text-left transition-colors text-sm font-sans cursor-pointer",
                            isCatActive
                              ? "bg-[var(--accent-tint)] text-[var(--accent-primary)] font-semibold"
                              : "text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)]"
                          )}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <NavCategoryIcon
                              slug={cat.slug}
                              emoji={cat.icon}
                              active={isCatActive}
                              size="menu"
                            />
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

                    <div className="pt-1 mt-1 border-t border-[var(--border-hairline)]">
                      <Link
                        href="/explore"
                        onClick={() => setIsMoreOpen(false)}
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
          </nav>
        </div>
      </div>
    </header>
  );
};
