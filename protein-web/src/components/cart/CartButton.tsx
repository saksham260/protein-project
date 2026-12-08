"use client";

import React from "react";
import { useCart } from "@/context/CartContext";
import { cn } from "@/lib/utils";

export interface CartButtonProps {
  className?: string;
  hideTextOnMobile?: boolean;
}

export const CartButton: React.FC<CartButtonProps> = ({
  className,
  hideTextOnMobile = false,
}) => {
  const { itemCount, openCart } = useCart();

  return (
    <button
      type="button"
      onClick={openCart}
      aria-label={`View compare cart (${itemCount} items)`}
      className={cn(
        "group relative flex items-center justify-center gap-1 md:gap-1.5 h-8 md:h-9 rounded-lg md:rounded-xl text-[11px] md:text-sm font-sans font-semibold tracking-tight whitespace-nowrap cursor-pointer shrink-0 border select-none touch-manipulation transition-[width,padding,background-color,border-color,color] duration-300 ease-out after:content-[''] after:absolute after:-inset-0.5 md:after:hidden",
        hideTextOnMobile
          ? "w-8 px-0 md:w-auto md:px-3.5"
          : "px-1.5 max-[355px]:w-8 max-[355px]:px-0 md:w-auto md:px-3.5",
        itemCount > 0
          ? "bg-[var(--accent-tint)] text-[var(--text-primary)] border-[var(--accent-border)] hover:border-[var(--accent-primary)]"
          : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] hover:border-[var(--border-strong)]",
        className
      )}
    >
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={cn(
          "transition-colors shrink-0",
          itemCount > 0
            ? "text-[var(--accent-primary)]"
            : "text-[var(--text-muted)] group-hover:text-[var(--text-primary)]"
        )}
      >
        <circle cx="8" cy="21" r="1" />
        <circle cx="19" cy="21" r="1" />
        <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
      </svg>
      <span
        className={cn(
          "tracking-tight font-semibold",
          hideTextOnMobile ? "max-md:hidden" : "max-[355px]:hidden inline"
        )}
      >
        Cart
      </span>

      {itemCount > 0 && (
        <span
          className={cn(
            "rounded-full bg-[var(--accent-primary)] text-[var(--accent-on-primary)] font-bold flex items-center justify-center font-mono tabular-nums",
            "max-md:absolute max-md:-top-1.5 max-md:-right-1 max-md:min-w-[16px] max-md:h-[16px] max-md:px-1 max-md:text-[9px] max-md:ring-2 max-md:ring-[var(--bg-surface)]",
            "md:min-w-[18px] md:h-[18px] md:px-1 md:text-[10px] md:ml-0.5"
          )}
        >
          {itemCount}
        </span>
      )}
    </button>
  );
};
