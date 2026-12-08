import React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  href?: string;
  hoverEffect?: boolean;
  padding?: "none" | "sm" | "md" | "lg";
  glow?: boolean;
}

export const Card: React.FC<CardProps> = ({
  className,
  href,
  hoverEffect = false,
  padding = "md",
  glow = false,
  children,
  ...props
}) => {
  const paddingStyles: Record<string, string> = {
    none: "p-0",
    sm: "p-3 sm:p-4",
    md: "p-4 sm:p-6",
    lg: "p-6 sm:p-8",
  };

  const baseStyles = cn(
    "relative overflow-hidden rounded-2xl border transition-all duration-200",
    "bg-[var(--bg-surface)] border-[var(--border-hairline)] shadow-[var(--shadow-soft-sm)]",
    paddingStyles[padding],
    hoverEffect &&
      "hover:border-[var(--border-strong)] hover:-translate-y-0.5 hover:shadow-[var(--shadow-soft-lg)] cursor-pointer",
    glow && "border-[var(--accent-border)] ring-1 ring-[var(--accent-border)]",
    className
  );

  if (href) {
    return (
      <Link
        href={href}
        className={baseStyles}
        style={{ textDecoration: "none", display: "block" }}
      >
        {children}
      </Link>
    );
  }

  return (
    <div className={baseStyles} {...props}>
      {children}
    </div>
  );
};
