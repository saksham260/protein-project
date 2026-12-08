import React from "react";
import { cn } from "@/lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?:
    | "default"
    | "success"
    | "warning"
    | "danger"
    | "info"
    | "tier1"
    | "tier2"
    | "tier3"
    | "tier4"
    | "clean";
  size?: "sm" | "md";
  dot?: boolean;
}

export const Badge: React.FC<BadgeProps> = ({
  className,
  variant = "default",
  size = "sm",
  dot = false,
  children,
  ...props
}) => {
  const baseStyles =
    "inline-flex items-center font-sans font-medium rounded-full border select-none transition-colors whitespace-nowrap";

  const sizeStyles: Record<string, string> = {
    sm: "text-[11px] px-2.5 py-0.5 gap-1.5 leading-normal",
    md: "text-xs px-3 py-1 gap-2 leading-normal",
  };

  const variantStyles: Record<string, { className: string; dotColor?: string }> = {
    default: {
      className:
        "bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)]",
      dotColor: "var(--text-muted)",
    },
    success: {
      className:
        "bg-[var(--accent-tint)] text-[var(--accent-primary)] border-[var(--accent-border)] font-semibold",
      dotColor: "var(--accent-primary)",
    },
    clean: {
      className:
        "bg-[var(--accent-tint)] text-[var(--accent-primary)] border-[var(--accent-border)] font-semibold",
      dotColor: "var(--accent-primary)",
    },
    warning: {
      className:
        "bg-[var(--warning-bg)] text-[var(--warning-text)] border-[var(--warning-border)] font-semibold",
      dotColor: "var(--warning-text)",
    },
    danger: {
      className:
        "bg-[var(--danger-bg)] text-[var(--danger-text)] border-[var(--danger-border)] font-semibold",
      dotColor: "var(--danger-text)",
    },
    info: {
      className:
        "bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] border-[var(--border-hairline)]",
      dotColor: "var(--text-secondary)",
    },
    tier1: {
      className:
        "bg-[var(--accent-tint)] text-[var(--accent-primary)] border-[var(--accent-border)] font-semibold",
      dotColor: "var(--accent-primary)",
    },
    tier2: {
      className:
        "bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] border-[var(--border-hairline)] font-semibold",
      dotColor: "var(--text-secondary)",
    },
    tier3: {
      className:
        "bg-[var(--warning-bg)] text-[var(--warning-text)] border-[var(--warning-border)] font-semibold",
      dotColor: "var(--warning-text)",
    },
    tier4: {
      className:
        "bg-[var(--danger-bg)] text-[var(--danger-text)] border-[var(--danger-border)] font-semibold",
      dotColor: "var(--danger-text)",
    },
  };

  const styleConfig = variantStyles[variant] || variantStyles.default;

  return (
    <span
      className={cn(baseStyles, sizeStyles[size], styleConfig.className, className)}
      {...props}
    >
      {dot && (
        <span
          style={{
            width: "6px",
            height: "6px",
            borderRadius: "50%",
            backgroundColor: styleConfig.dotColor || "currentColor",
            display: "inline-block",
          }}
        />
      )}
      {children}
    </span>
  );
};
