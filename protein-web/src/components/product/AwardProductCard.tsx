import React from "react";
import { ProductWithVariants } from "@/types/product";
import { AwardCategory } from "@/lib/topPicksConfig";
import { ProductCard } from "@/components/product/ProductCard";
import { AwardBadge } from "@/components/product/AwardBadge";

export interface AwardProductCardProps {
  product: ProductWithVariants;
  award: AwardCategory;
  editorialBlurb?: string;
}

export const AwardProductCard: React.FC<AwardProductCardProps> = ({
  product,
  award,
}) => {
  return (
    <div className="group relative flex flex-col gap-2 h-full">
      <div className="flex items-center">
        <AwardBadge emoji={award.badgeEmoji} label={award.label} />
      </div>
      <div className="relative flex-1 flex flex-col h-full rounded-2xl ring-1 ring-[var(--accent-border)] shadow-[var(--shadow-soft-md)] transition-all duration-200">
        <ProductCard product={product} />
      </div>
    </div>
  );
};
