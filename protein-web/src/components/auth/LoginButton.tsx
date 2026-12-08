"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";

export interface LoginButtonProps {
  className?: string;
  hideTextOnMobile?: boolean;
}

export const LoginButton: React.FC<LoginButtonProps> = ({
  className,
  hideTextOnMobile = false,
}) => {
  const { user, isReady, isAvailable, signInWithGoogle, signOut } = useAuth();
  const [showToast, setShowToast] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const displayName: string =
    user?.user_metadata?.full_name || user?.user_metadata?.name || user?.email || "Account";
  const firstName = displayName.split(" ")[0];

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (user) {
      setMenuOpen((open) => !open);
      return;
    }
    if (isAvailable) {
      void signInWithGoogle();
      return;
    }
    setShowToast(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setShowToast(false);
    }, 2800);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [menuOpen]);

  return (
    <div ref={wrapperRef} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={handleClick}
        aria-label={user ? "Account menu" : "Login with Google"}
        aria-expanded={user ? menuOpen : undefined}
        disabled={!isReady}
        className={cn(
          "group relative flex items-center justify-center gap-1 md:gap-1.5 h-8 md:h-9 rounded-lg md:rounded-xl text-[11px] md:text-sm font-sans font-semibold tracking-tight whitespace-nowrap cursor-pointer shrink-0 border select-none touch-manipulation transition-[width,padding,background-color,border-color,color] duration-300 ease-out after:content-[''] after:absolute after:-inset-0.5 md:after:hidden",
          hideTextOnMobile
            ? "w-8 px-0 md:w-auto md:px-3.5"
            : "px-1.5 max-[355px]:w-8 max-[355px]:px-0 md:w-auto md:px-3.5",
          "bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] hover:border-[var(--border-strong)]",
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
          className="text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors shrink-0"
        >
          <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
        <span
          className={cn(
            "tracking-tight font-semibold max-md:max-w-[54px] max-md:truncate",
            hideTextOnMobile ? "max-md:hidden" : "max-[355px]:hidden inline"
          )}
        >
          {user ? firstName : "Login"}
        </span>
      </button>

      {showToast && (
        <div className="absolute top-full right-0 mt-2 z-50 whitespace-nowrap px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-lg)] text-[var(--text-primary)] text-xs font-sans flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[var(--accent-primary)] animate-pulse" />
          <span>Login isn&apos;t set up yet</span>
        </div>
      )}

      {user && menuOpen && (
        <div className="max-md:fixed max-md:right-3 max-md:top-14 md:absolute md:top-full md:right-0 md:mt-2 z-50 w-[260px] max-w-[calc(100vw-24px)] p-2 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-xl)] flex flex-col gap-1 font-sans">
          <div className="px-3 py-1.5 border-b border-[var(--border-hairline)] flex flex-col gap-0.5 min-w-0">
            <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold">
              Signed in
            </span>
            <span className="text-xs text-[var(--text-primary)] font-semibold truncate">
              {displayName}
            </span>
            <span className="text-[11px] text-[var(--text-muted)] truncate">{user.email}</span>
          </div>
          <Link
            href="/privacy#your-data"
            onClick={() => setMenuOpen(false)}
            className="mt-1 flex items-center gap-2.5 p-2.5 rounded-xl text-left text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] transition-colors"
          >
            <span className="text-base shrink-0" aria-hidden="true">
              🔒
            </span>
            <span>Privacy &amp; my data</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              void signOut();
            }}
            className="flex items-center gap-2.5 p-2.5 rounded-xl text-left text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
          >
            <span className="text-base shrink-0" aria-hidden="true">
              🚪
            </span>
            <span>Sign out</span>
          </button>
        </div>
      )}
    </div>
  );
};
