"use client";

import React from "react";
import { useTheme } from "@/context/ThemeContext";
import { cn } from "@/lib/utils";

export interface ThemeToggleProps {
  className?: string;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ className }) => {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={(e) => {
        // The circle reveal grows from the centre of this button.
        const rect = e.currentTarget.getBoundingClientRect();
        toggleTheme({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
      }}
      aria-label={
        isDark ? "Switch to Clinical Lab Light theme" : "Switch to Athletic Slate Dark theme"
      }
      title={isDark ? "Switch to Light theme" : "Switch to Dark theme"}
      className={cn(
        "relative inline-flex items-center justify-center w-8 h-8 md:w-9 md:h-9 rounded-lg md:rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] hover:border-[var(--border-strong)] transition-colors cursor-pointer shrink-0 touch-manipulation after:content-[''] after:absolute after:-inset-0.5 md:after:hidden",
        className
      )}
    >
      {/* Sun icon shown in dark mode; spins and grows in when switching to dark */}
      <svg
        className="absolute inset-0 m-auto w-4 h-4 transition-[rotate,scale,opacity] duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none -rotate-90 scale-0 opacity-0 dark:rotate-0 dark:scale-100 dark:opacity-100"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2" />
        <path d="M12 20v2" />
        <path d="m4.93 4.93 1.41 1.41" />
        <path d="m17.66 17.66 1.41 1.41" />
        <path d="M2 12h2" />
        <path d="M20 12h2" />
        <path d="m6.34 17.66-1.41 1.41" />
        <path d="m19.07 4.93-1.41 1.41" />
      </svg>
      {/* Moon icon shown in light mode; spins and grows in when switching to light */}
      <svg
        className="absolute inset-0 m-auto w-4 h-4 transition-[rotate,scale,opacity] duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none rotate-0 scale-100 opacity-100 dark:rotate-90 dark:scale-0 dark:opacity-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
      </svg>
    </button>
  );
};
