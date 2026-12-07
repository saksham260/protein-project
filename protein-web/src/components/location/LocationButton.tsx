"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { usePincode } from "@/hooks/usePincode";
import { PincodeInput } from "@/components/location/PincodeInput";
import { cn } from "@/lib/utils";

export interface LocationButtonProps {
  className?: string;
  hideTextOnMobile?: boolean;
}

/**
 * Compact top-navbar location button & light-dismiss popover so shoppers can set their
 * exact 6-digit pincode (or 1-tap GPS location) from any page and immediately see local
 * quick-commerce prices on ProductCards, Cart, Compare, and Product Detail.
 */
export const LocationButton: React.FC<LocationButtonProps> = ({
  className,
  hideTextOnMobile = false,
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
        aria-label={pincode ? `Delivery pincode ${pincode}. Click to change` : "Set delivery pincode"}
        className={cn(
          "group relative flex items-center gap-1.5 sm:gap-2 min-h-[36px] sm:min-h-[34px] rounded-xl text-xs sm:text-sm font-sans font-bold tracking-tight whitespace-nowrap cursor-pointer shrink-0 border select-none touch-manipulation",
          hideTextOnMobile ? "max-md:px-2.5 px-3 sm:px-3.5" : "px-2.5 sm:px-3.5",
          pincode
            ? "bg-[#1C1916]/90 text-[#F5F2EB] border-[#10B981]/45"
            : "bg-[#1C1916]/85 text-[#968E85] border-[#332D27]",
          "md:hover:bg-[#26221E] md:hover:text-[#F5F2EB] md:hover:border-[#D97706]/50 md:hover:shadow-[0_0_16px_rgba(217,119,6,0.18),0_2px_8px_rgba(0,0,0,0.4)]",
          "active:scale-[0.98] transition-all duration-300 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D97706]",
          className
        )}
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={cn(
            "transition-colors duration-300 shrink-0",
            pincode ? "text-[#34D399]" : "text-[#968E85] md:group-hover:text-[#D97706]"
          )}
        >
          <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
          <circle cx="12" cy="10" r="3" />
        </svg>
        <span
          className={cn(
            "tracking-tight transition-colors duration-300",
            pincode ? "font-mono text-xs font-bold" : "font-bold",
            hideTextOnMobile ? "max-md:hidden" : "inline"
          )}
        >
          {pincode ? pincode : "Location"}
        </span>
        {pincode && hideTextOnMobile && (
          <span
            aria-hidden="true"
            className="md:hidden w-1.5 h-1.5 rounded-full bg-[#34D399]"
          />
        )}
      </button>

      {open && (
        <div
          id={panelId}
          className="absolute top-full right-0 mt-2 z-50 w-[300px] sm:w-[320px] max-w-[calc(100vw-24px)] p-3.5 rounded-2xl bg-[#181614]/98 border border-[#332D27] shadow-[0_16px_40px_rgba(0,0,0,0.85)] backdrop-blur-xl flex flex-col gap-3 font-sans"
        >
          <div className="flex items-center justify-between border-b border-[#332D27]/80 pb-2">
            <div className="flex flex-col">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#F59E0B] font-bold">
                Delivery Location
              </span>
              {pincode && locality && (
                <span className="text-[11px] font-mono text-[#968E85] truncate max-w-[220px]">
                  {locality} · {pincode}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                triggerRef.current?.focus();
              }}
              aria-label="Close location menu"
              className="w-6 h-6 rounded-lg bg-[#26221E] hover:bg-[#332D27] text-[#968E85] hover:text-[#F5F2EB] flex items-center justify-center text-xs transition-colors cursor-pointer"
            >
              ✕
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleGpsClick()}
            disabled={isDetecting}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#26221E] hover:bg-[#332D27] border border-[#332D27] hover:border-[#34D399]/50 text-xs font-mono font-bold text-[#34D399] disabled:opacity-60 transition-all cursor-pointer"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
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
            <p role="alert" className="text-[11px] font-mono text-red-400 leading-snug">
              {detectError}
            </p>
          )}

          <PincodeInput hideDetectButton onSaved={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
};
