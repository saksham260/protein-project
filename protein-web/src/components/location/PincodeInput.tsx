"use client";

import React, { useId, useRef, useState } from "react";
import { usePincode } from "@/hooks/usePincode";
import { PINCODE_PATTERN } from "@/lib/availability";
import { cn, resetMobileZoom } from "@/lib/utils";

export interface PincodeInputProps {
  className?: string;
  hideDetectButton?: boolean;
  onSaved?: (pincode: string) => void;
}

export const PincodeInput: React.FC<PincodeInputProps> = ({
  className,
  hideDetectButton = false,
  onSaved,
}) => {
  const { pincode, locality, setPincode, clearPincode, detectLocation } = usePincode();
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [touched, setTouched] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDetecting, setIsDetecting] = useState(false);

  const inputId = useId();
  const helpId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  if (pincode && !editing) {
    return (
      <div className={cn("flex items-center justify-between gap-3 text-xs font-sans", className)}>
        <span className="text-[var(--text-secondary)] min-w-0 truncate">
          Delivering to{" "}
          <span className="text-[var(--text-primary)] font-mono tabular-nums font-semibold">
            {pincode}
          </span>
          {locality && <span className="text-[var(--text-muted)]"> ({locality})</span>}
        </span>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              setDraft(pincode);
              setErrorMsg(null);
              setTouched(false);
              setEditing(true);
            }}
            className="font-semibold text-[var(--accent-primary)] hover:underline transition-colors cursor-pointer"
          >
            Change
          </button>
          <button
            type="button"
            onClick={() => {
              clearPincode();
              setDraft("");
              setErrorMsg(null);
            }}
            className="font-medium text-[var(--text-muted)] hover:text-[var(--danger-text)] transition-colors cursor-pointer"
          >
            Clear
          </button>
        </div>
      </div>
    );
  }

  const validateValue = (val: string): string | null => {
    if (!val.trim()) return "Enter a 6-digit Indian pincode (e.g. 560034).";
    if (!PINCODE_PATTERN.test(val.trim())) {
      return "Indian pincodes must be 6 digits and cannot start with 0.";
    }
    return null;
  };

  const handleDetect = async () => {
    setIsDetecting(true);
    setErrorMsg(null);
    const result = await detectLocation();
    setIsDetecting(false);
    if (result.ok) {
      setDraft(result.pincode);
      setEditing(false);
      onSaved?.(result.pincode);
    } else {
      setErrorMsg(result.error);
    }
  };

  return (
    <form
      noValidate
      className={cn("flex flex-col gap-1.5 font-sans", className)}
      onSubmit={(e) => {
        e.preventDefault();
        const err = validateValue(draft);
        if (err) {
          setErrorMsg(err);
          setTouched(true);
          inputRef.current?.focus();
          return;
        }
        const cleaned = draft.trim();
        setPincode(cleaned);
        setErrorMsg(null);
        setEditing(false);
        resetMobileZoom();
        onSaved?.(cleaned);
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-xs text-[var(--text-secondary)] font-medium">
          Delivery pincode <span className="text-[var(--text-muted)]">(6 digits)</span>
        </label>
        {!hideDetectButton && (
          <button
            type="button"
            onClick={() => void handleDetect()}
            disabled={isDetecting}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-primary)] hover:underline disabled:opacity-60 transition-colors cursor-pointer"
          >
            <svg
              width="12"
              height="12"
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
            <span>{isDetecting ? "Detecting…" : "Use my location"}</span>
          </button>
        )}
      </div>

      <div className="flex items-center gap-2">
        <input
          ref={inputRef}
          id={inputId}
          name="pincode"
          type="text"
          inputMode="numeric"
          autoComplete="postal-code"
          enterKeyHint="done"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={6}
          pattern="[1-9][0-9]{5}"
          value={draft}
          aria-invalid={errorMsg ? "true" : undefined}
          aria-describedby={helpId}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "").slice(0, 6);
            setDraft(digits);
            if (errorMsg && PINCODE_PATTERN.test(digits)) {
              setErrorMsg(null);
            }
          }}
          onBlur={() => {
            if (draft.length > 0 || touched) {
              setTouched(true);
              setErrorMsg(validateValue(draft));
            }
          }}
          placeholder="e.g. 560034"
          className={cn(
            "w-full min-w-0 px-3 py-2 min-h-[38px] rounded-xl bg-[var(--bg-surface)] border text-base sm:text-xs font-mono tabular-nums text-[var(--text-primary)] placeholder:font-sans placeholder:text-[var(--text-faint)] transition-colors",
            errorMsg
              ? "border-[var(--danger-text)]"
              : "border-[var(--border-hairline)] focus:border-[var(--accent-primary)]"
          )}
        />
        <button
          type="submit"
          className="px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-sans font-semibold bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-on-primary)] transition-colors cursor-pointer shrink-0"
        >
          Save
        </button>
        {editing && (
          <button
            type="button"
            onClick={() => {
              setEditing(false);
              setErrorMsg(null);
            }}
            className="px-2.5 py-2 min-h-[38px] rounded-xl text-xs font-sans font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer shrink-0"
          >
            Cancel
          </button>
        )}
      </div>

      <div id={helpId} role="status" aria-live="polite" className="min-h-[0.25rem]">
        {errorMsg ? (
          <p className="text-[11px] font-sans text-[var(--danger-text)]">{errorMsg}</p>
        ) : (
          <p className="text-[11px] font-sans text-[var(--text-muted)]">
            Shows live Blinkit, Zepto &amp; Instamart prices and delivery ETAs for your area.
          </p>
        )}
      </div>
    </form>
  );
};
