import React from "react";
import { getProducts, toListProduct } from "@/lib/data";
import { HomeClient } from "@/app/HomeClient";

export const revalidate = 3600; // 1 hour ISR, so an expired brand-store price does not stay on the cards

export const metadata = { alternates: { canonical: "/" } };

/** Products sent with the page; the rest load when the visitor scrolls to them. */
const FIRST_BATCH = 12;

export default async function HomePage() {
  const allProducts = await getProducts();

  const categoryCounts: Record<string, number> = {};
  for (const product of allProducts) {
    const slug = product.category?.slug;
    if (slug) categoryCounts[slug] = (categoryCounts[slug] ?? 0) + 1;
  }

  return (
    <HomeClient
      initialProducts={allProducts.slice(0, FIRST_BATCH).map(toListProduct)}
      totalProducts={allProducts.length}
      categoryCounts={categoryCounts}
    />
  );
}
