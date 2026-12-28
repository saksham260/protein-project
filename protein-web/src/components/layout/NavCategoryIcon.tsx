import React from "react";
import Image from "next/image";

/**
 * Navbar icons with an unclicked and a clicked look, served from public/images/nav-icons
 * as <slug>.png and <slug>-active.png (64px copies; originals in protein-web/design/nav-icons-source).
 * Categories without a file here (Dairy) keep their emoji.
 */
const NAV_ICON_SLUGS = new Set([
  "protein-powders",
  "protein-bars",
  "rtd-drinks",
  "savory-snacks",
  "protein-spreads",
  "breakfast-cereals",
  "cookies-baked",
  "mass-gainers",
  "adult-nutrition",
  "staples",
  "more-categories",
]);

export interface NavCategoryIconProps {
  /** Category slug, or "more-categories" for the menu button. */
  slug: string;
  /** Shown when there is no image for this slug. */
  emoji?: string;
  /** Clicked look (the tab is the current page, or the menu is open). Hover also shows it. */
  active?: boolean;
  /** "tab" = 20px navbar tab icon, "menu" = 24px icon in the categories menu. */
  size?: "tab" | "menu";
}

export const NavCategoryIcon: React.FC<NavCategoryIconProps> = ({
  slug,
  emoji,
  active = false,
  size = "tab",
}) => {
  if (!NAV_ICON_SLUGS.has(slug)) {
    return (
      <span
        aria-hidden="true"
        className={size === "menu" ? "text-lg shrink-0 leading-none" : "text-sm shrink-0 leading-none"}
      >
        {emoji}
      </span>
    );
  }
  const px = size === "menu" ? 24 : 20;
  const box = size === "menu" ? "relative w-6 h-6 shrink-0" : "relative w-5 h-5 shrink-0";
  // Both looks are rendered and one is hidden, so switching tabs never waits for an image to load.
  // Inside a `group/navtab` element (navbar tab or menu item), hovering shows the clicked look.
  return (
    <span aria-hidden="true" className={box}>
      <Image
        src={`/images/nav-icons/${slug}.png`}
        alt=""
        width={px}
        height={px}
        className={active ? "hidden" : "w-full h-full object-contain group-hover/navtab:hidden"}
      />
      <Image
        src={`/images/nav-icons/${slug}-active.png`}
        alt=""
        width={px}
        height={px}
        className={
          active
            ? "w-full h-full object-contain"
            : "hidden w-full h-full object-contain group-hover/navtab:block"
        }
      />
    </span>
  );
};
