"use client";

import React from "react";
import { useCurrentMinute } from "@/hooks/useCurrentMinute";
import { priceCheckLabel } from "@/lib/priceAge";

export interface PriceCheckedLabelProps {
  /** When a price check last read this store (price_last_checked); null when it never has. */
  checkedAt: string | null | undefined;
  /** "stock" when the store only confirmed that the product is out of stock. */
  subject?: "price" | "stock";
}

/** Small "Checked 3 hours ago" / "Not checked yet" text beside a store price. */
export const PriceCheckedLabel: React.FC<PriceCheckedLabelProps> = ({
  checkedAt,
  subject = "price",
}) => {
  const now = useCurrentMinute();
  const label = priceCheckLabel(checkedAt, now, subject);

  // The age appears once the page is running in the visitor's browser; until then a blank of the
  // same height keeps the row from jumping.
  return (
    <span className="text-[11px] font-sans text-[var(--text-secondary)] text-balance">
      {label ?? "\u00a0"}
    </span>
  );
};
