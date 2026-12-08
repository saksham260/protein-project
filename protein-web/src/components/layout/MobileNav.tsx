"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CATEGORIES } from "@/lib/constants";
import { Button } from "@/components/ui/Button";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";

export interface MobileNavProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({ isOpen, onClose }) => {
  const { itemCount, openCart } = useCart();
  const { user, isReady, isAvailable, signInWithGoogle, signOut } = useAuth();
  const [showLoginToast, setShowLoginToast] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex flex-col justify-between bg-[var(--bg-canvas)]/98 backdrop-blur-xl p-5 md:hidden animate-fade-in overflow-y-auto select-none cursor-pointer font-sans"
      aria-modal="true"
      role="dialog"
    >
      <div
        className="flex flex-col gap-4 max-h-full"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        {/* Header with Close Button */}
        <div
          className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <Link
            href="/"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <span className="w-8 h-8 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-on-primary)] flex items-center justify-center text-sm font-extrabold">
              ⚡
            </span>
            <span className="font-heading font-extrabold text-base tracking-tight text-[var(--text-primary)]">
              Protein Engine
            </span>
          </Link>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            aria-label="Close menu"
            className="w-8 h-8 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-sm cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* User Quick Actions */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
              openCart();
            }}
            className="flex items-center justify-center gap-2 p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] text-xs font-semibold transition-colors cursor-pointer"
          >
            <span>🛒 Compare Cart</span>
            {itemCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-[var(--accent-primary)] text-[var(--accent-on-primary)] font-mono tabular-nums text-[10px] font-bold">
                {itemCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (user) {
                onClose();
                void signOut();
              } else if (isAvailable) {
                void signInWithGoogle();
              } else {
                setShowLoginToast(true);
                setTimeout(() => setShowLoginToast(false), 2500);
              }
            }}
            disabled={!isReady}
            className="flex items-center justify-center gap-2 p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] text-xs font-semibold transition-colors relative cursor-pointer"
          >
            <span>{user ? "👤 Sign out" : "👤 Login"}</span>
            {showLoginToast && (
              <span className="absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[10px] text-[var(--text-primary)] shadow-[var(--shadow-soft-md)]">
                Login isn&apos;t set up yet
              </span>
            )}
          </button>
        </div>

        {/* Navigation Links */}
        <nav
          className="flex flex-col gap-2.5"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <Link
            href="/explore"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[var(--text-primary)] font-semibold text-sm cursor-pointer transition-colors"
          >
            <span>Explore All Products</span>
            <span className="text-[var(--accent-primary)]">→</span>
          </Link>

          <div
            className="pt-1"
            onClick={(e) => {
              if (e.target === e.currentTarget) onClose();
            }}
          >
            <span className="text-[11px] uppercase font-semibold tracking-wider text-[var(--text-muted)] px-2">
              Categories
            </span>
            <div
              className="flex flex-col gap-1.5 mt-1.5"
              onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
              }}
            >
              {CATEGORIES.map((cat) => (
                <Link
                  key={cat.slug}
                  href={`/category/${cat.slug}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onClose();
                  }}
                  className="flex items-center gap-3 p-2.5 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] transition-colors text-xs cursor-pointer"
                >
                  <span className="text-base" aria-hidden="true">
                    {cat.icon}
                  </span>
                  <span className="font-medium">{cat.name}</span>
                </Link>
              ))}
            </div>
          </div>
        </nav>
      </div>

      <div
        className="flex flex-col gap-2 pt-3 border-t border-[var(--border-hairline)] mt-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <Button
          href="/explore"
          variant="primary"
          size="md"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
        >
          Browse Catalog
        </Button>
      </div>
    </div>
  );
};
