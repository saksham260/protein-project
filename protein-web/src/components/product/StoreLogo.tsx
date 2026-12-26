import React from "react";
import Image from "next/image";
import { Platform } from "@/types/product";
import { PLATFORM_INFO } from "@/lib/constants";
import { cn } from "@/lib/utils";

/**
 * Store logo files, served from public/images/stores. Each is the store's own square site icon.
 * A store with no entry here (the brand's own store) keeps its emoji from PLATFORM_INFO.
 */
const STORE_LOGOS: Partial<Record<Platform, string>> = {
  amazon: "/images/stores/amazon.png",
  blinkit: "/images/stores/blinkit.png",
  zepto: "/images/stores/zepto.png",
  instamart: "/images/stores/instamart.png",
  flipkart_minutes: "/images/stores/flipkart-minutes.png",
};

export interface StoreLogoProps {
  platform: Platform;
  /** Rendered size in CSS pixels (square). */
  size: number;
  /** Classes for the logo image (rounding, filters). */
  className?: string;
  /** Classes for the emoji fallback (font size). */
  fallbackClassName?: string;
}

/** A store's logo for store links; decorative, because the store name is always written beside it. */
export const StoreLogo: React.FC<StoreLogoProps> = ({ platform, size, className, fallbackClassName }) => {
  const src = STORE_LOGOS[platform];
  if (!src) {
    return (
      <span aria-hidden="true" className={fallbackClassName}>
        {PLATFORM_INFO[platform].icon}
      </span>
    );
  }
  return (
    <Image
      src={src}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      className={cn("shrink-0 object-contain", className)}
      style={{ width: size, height: size }}
    />
  );
};
