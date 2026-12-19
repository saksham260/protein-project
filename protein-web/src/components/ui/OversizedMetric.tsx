import React from "react";
import { cn } from "@/lib/utils";

export interface OversizedMetricProps {
  label: React.ReactNode;
  value: string | number;
  unit?: string;
  prefix?: string;
  subtext?: string;
  size?: "sm" | "md" | "lg" | "xl";
  accent?: "white" | "primary" | "neon" | "emerald" | "crimson" | "danger" | "muted" | "orange";
  labelClassName?: string;
  align?: "left" | "center";
  className?: string;
}

export const OversizedMetric: React.FC<OversizedMetricProps> = ({
  label,
  value,
  unit,
  prefix,
  subtext,
  size = "md",
  accent = "primary",
  labelClassName,
  align = "left",
  className,
}) => {
  const strVal = String(value);
  const isLong = strVal.length >= 5;
  const isMedium = strVal.length === 4;

  const sizeStyles = {
    sm: {
      value: isLong ? "text-sm sm:text-base" : isMedium ? "text-base sm:text-lg" : "text-lg sm:text-xl",
      label: "text-[10px]",
      unit: "text-xs",
    },
    md: {
      value: isLong ? "text-lg sm:text-xl" : isMedium ? "text-xl sm:text-2xl" : "text-2xl sm:text-3xl",
      label: "text-[11px]",
      unit: "text-xs sm:text-sm",
    },
    lg: {
      value: isLong ? "text-lg sm:text-2xl md:text-3xl" : "text-xl sm:text-3xl md:text-4xl",
      label: "text-[11px] sm:text-xs",
      unit: "text-xs sm:text-sm md:text-base",
    },
    xl: {
      value: isLong ? "text-3xl sm:text-4xl" : "text-4xl sm:text-5xl",
      label: "text-xs",
      unit: "text-base",
    },
  };

  const accentColors: Record<NonNullable<OversizedMetricProps["accent"]>, string> = {
    white: "text-[var(--text-primary)]",
    primary: "text-[var(--text-primary)]",
    neon: "text-[var(--accent-primary)]",
    emerald: "text-[var(--accent-primary)]",
    crimson: "text-[var(--danger-text)]",
    danger: "text-[var(--danger-text)]",
    muted: "text-[var(--text-secondary)]",
    orange: "text-[var(--warning-text)]",
  };

  const conf = sizeStyles[size];
  const isCenter = align === "center";

  return (
    <div
      className={cn(
        "flex flex-col select-none min-w-0",
        isCenter && "items-center text-center",
        className
      )}
    >
      <span
        className={cn(
          "uppercase font-sans tracking-wider font-semibold mb-1 truncate max-w-full",
          labelClassName || "text-[var(--text-muted)]",
          conf.label
        )}
      >
        {label}
      </span>
      <div
        className={cn(
          "flex items-baseline gap-0.5 font-mono tabular-nums whitespace-nowrap",
          isCenter && "justify-center"
        )}
      >
        {prefix && (
          <span
            className={cn(
              "font-bold shrink-0",
              conf.unit,
              accent === "emerald" || accent === "neon"
                ? "text-[var(--accent-primary)]"
                : "text-[var(--text-secondary)]"
            )}
          >
            {prefix}
          </span>
        )}
        <span
          className={cn(
            "font-extrabold tracking-tight whitespace-nowrap leading-none",
            conf.value,
            accentColors[accent]
          )}
        >
          {value}
        </span>
        {unit && (
          <span
            className={cn(
              "font-semibold text-[var(--text-muted)] ml-0.5 shrink-0",
              conf.unit
            )}
          >
            {unit}
          </span>
        )}
      </div>
      {subtext && (
        <span
          className={cn(
            "text-[10px] sm:text-xs font-sans text-[var(--text-muted)] mt-1 truncate max-w-full",
            isCenter && "text-center"
          )}
        >
          {subtext}
        </span>
      )}
    </div>
  );
};
