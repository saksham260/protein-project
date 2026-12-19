"use client";

import React, { useState, useRef, useEffect } from "react";
import { SORT_OPTIONS } from "@/lib/constants";
import { cn } from "@/lib/utils";

export interface SortDropdownProps {
  currentSort?: string;
  onSortChange: (sortValue: string) => void;
}

export const SortDropdown: React.FC<SortDropdownProps> = ({
  currentSort = "featured",
  onSortChange,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const selectedOption =
    SORT_OPTIONS.find((opt) => opt.value === currentSort) || SORT_OPTIONS[0];

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="relative inline-block min-w-0 max-w-full text-left font-sans" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 max-w-full px-3.5 py-2 text-xs rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[var(--text-primary)] transition-colors select-none shadow-[var(--shadow-soft-sm)] cursor-pointer"
      >
        <span className="shrink-0 text-[var(--text-muted)] uppercase tracking-wider text-[10px] font-semibold">
          Sort:
        </span>
        <span className="min-w-0 truncate font-semibold text-[var(--text-primary)]">
          {selectedOption.label}
        </span>
        <svg
          className={cn(
            "shrink-0 w-3.5 h-3.5 text-[var(--text-muted)] transition-transform duration-200",
            isOpen && "rotate-180"
          )}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute right-0 z-50 mt-1.5 w-72 max-w-[calc(100vw-2rem)] rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-xl)] py-1.5 animate-fade-in overflow-hidden">
          {SORT_OPTIONS.map((opt) => {
            const isSelected = opt.value === currentSort;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onSortChange(opt.value);
                  setIsOpen(false);
                }}
                className={cn(
                  "w-full text-left px-4 py-2.5 text-xs transition-colors flex items-center justify-between cursor-pointer",
                  isSelected
                    ? "bg-[var(--accent-tint)] text-[var(--accent-primary)] font-semibold"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]"
                )}
              >
                <span>{opt.label}</span>
                {isSelected && <span className="text-[var(--accent-primary)] font-bold">✓</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
