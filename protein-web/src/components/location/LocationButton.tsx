"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { usePincode } from "@/hooks/usePincode";
import { PincodeInput } from "@/components/location/PincodeInput";
import { cn } from "@/lib/utils";

export interface LocationButtonProps {
  className?: string;
  hideTextOnMobile?: boolean;
}

export const LocationButton: React.FC<LocationButtonProps> = ({
  className,
}) => {
  const { pincode, locality, detectLocation } = usePincode();
  const [open, setOpen] = useState(false);
  const [isDetecting, setIsDetecting] = useState(false);
  const [detectError, setDetectError] = useState<string | null>(null);

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const handleGpsClick = async () => {
    setIsDetecting(true);
    setDetectError(null);
    const res = await detectLocation();
    setIsDetecting(false);
    if (res.ok) {
      setOpen(false);
    } else {
      setDetectError(res.error);
    }
  };

  return (
    <div ref={wrapperRef} className="relative inline-flex items-center">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setDetectError(null);
          setOpen((prev) => !prev);
        }}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={pincode ? `Delivery pincode ${pincode}. Click to view or change` : "Set delivery pincode"}
        className={cn(
          "group relative flex items-center justify-center md:gap-1.5 w-8 h-8 md:w-auto md:h-9 px-0 md:px-3 rounded-lg md:rounded-xl text-xs md:text-sm font-sans font-semibold tracking-tight whitespace-nowrap cursor-pointer shrink-0 border select-none touch-manipulation transition-colors after:content-[''] after:absolute after:-inset-0.5 md:after:hidden",
          pincode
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
            pincode
              ? "text-[var(--accent-primary)]"
              : "text-[var(--text-muted)] group-hover:text-[var(--text-primary)]"
          )}
        >
          <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
          <circle cx="12" cy="10" r="3" />
        </svg>

        {/* Desktop only: inline pincode/Location label; Mobile stays a clean icon button until clicked */}
        <span
          className={cn(
            "hidden md:inline tracking-tight",
            pincode ? "font-mono tabular-nums text-xs font-semibold" : "font-sans font-semibold"
          )}
        >
          {pincode ? pincode : "Location"}
        </span>

        {/* Mobile active indicator dot when a pincode is saved */}
        {pincode && (
          <span
            aria-hidden="true"
            className="md:hidden absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[var(--accent-primary)] ring-2 ring-[var(--bg-surface)]"
          />
        )}
      </button>

      {open && (
        <div
          id={panelId}
          className="max-md:fixed max-md:left-3 max-md:right-3 max-md:top-14 md:absolute md:top-full md:right-0 md:left-auto md:mt-2 z-50 md:w-[320px] p-3.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-xl)] flex flex-col gap-3 font-sans"
        >
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-2">
            <div className="flex flex-col gap-0.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Delivery Location
              </span>
              {pincode ? (
                <span className="text-xs text-[var(--text-secondary)] truncate max-w-[240px]">
                  Current pincode:{" "}
                  <span className="font-mono tabular-nums font-bold text-[var(--accent-primary)]">
                    {pincode}
                  </span>
                  {locality ? ` · ${locality}` : ""}
                </span>
              ) : (
                <span className="text-xs text-[var(--text-muted)]">No pincode set yet</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                triggerRef.current?.focus();
              }}
              aria-label="Close location menu"
              className="w-6 h-6 rounded-lg bg-[var(--bg-surface-subtle)] hover:bg-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center text-xs transition-colors cursor-pointer"
            >
              ✕
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleGpsClick()}
            disabled={isDetecting}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[var(--accent-tint)] hover:bg-[var(--accent-primary)] border border-[var(--accent-border)] text-xs font-sans font-semibold text-[var(--accent-primary)] hover:text-[var(--accent-on-primary)] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
            </svg>
            <span>{isDetecting ? "Detecting GPS location…" : "Use my current location"}</span>
          </button>

          {detectError && (
            <p role="alert" className="text-xs font-sans text-[var(--danger-text)] leading-snug">
              {detectError}
            </p>
          )}

          <PincodeInput hideDetectButton onSaved={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
};
