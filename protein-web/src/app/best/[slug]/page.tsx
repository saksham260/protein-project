import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductCard } from "@/components/product/ProductCard";
import { BEST_LISTS, buildBestList } from "@/lib/bestLists";
import { getProducts, toListProduct } from "@/lib/data";
import { siteUrl } from "@/lib/site";

export const revalidate = 86400; // 24 hours ISR

export function generateStaticParams() {
  return BEST_LISTS.map((list) => ({ slug: list.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const list = BEST_LISTS.find((l) => l.slug === slug);
  if (!list) return { title: "List Not Found" };
  return {
    title: list.title,
    description: list.description,
    alternates: { canonical: `/best/${slug}` },
    openGraph: { title: list.title, description: list.description, type: "website" },
  };
}

export default async function BestListPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const list = BEST_LISTS.find((l) => l.slug === slug);
  if (!list) notFound();

  const products = buildBestList(await getProducts(), list).map(toListProduct);
  const updated = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date());

  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: list.title,
    itemListElement: products.map((product, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: product.name,
      url: `${siteUrl()}/product/${product.slug}`,
    })),
  }).replace(/</g, "\\u003c");

  return (
    <div className="container max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 flex flex-col gap-6 font-sans">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />

      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-2 text-xs text-[var(--text-muted)]"
      >
        <Link href="/" className="hover:text-[var(--text-primary)] transition-colors">
          Home
        </Link>
        <span aria-hidden="true">/</span>
        <Link href="/best" className="hover:text-[var(--text-primary)] transition-colors">
          Best Value Lists
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-[var(--text-primary)] font-semibold">{list.name}</span>
      </nav>

      <header className="flex flex-col gap-2">
        <h1 className="font-heading text-2xl sm:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight">
          {list.title}
        </h1>
        <p className="text-sm text-[var(--text-secondary)] max-w-3xl leading-relaxed">
          {list.rule} Ranked from the lowest cost per gram of protein, showing each product&apos;s
          best-value pack. Only in-stock products with an ingredient list and no label red flags
          qualify.
        </p>
        <p className="text-xs text-[var(--text-muted)]">
          Updated {updated}.{" "}
          <Link
            href="/how-we-rate"
            className="font-semibold text-[var(--accent-primary)] hover:underline"
          >
            How we rate →
          </Link>
        </p>
      </header>

      {products.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">
          No products qualify for this list right now.
        </p>
      ) : (
        <ol className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5 items-stretch">
          {products.map((product, index) => (
            <li key={product.id} className="relative h-full">
              <span className="absolute -top-2 -left-2 z-20 w-7 h-7 rounded-full bg-[var(--accent-primary)] text-[var(--accent-on-primary)] text-xs font-mono tabular-nums font-bold flex items-center justify-center shadow-sm">
                {index + 1}
              </span>
              <ProductCard product={product} />
            </li>
          ))}
        </ol>
      )}

      <p className="text-xs text-[var(--text-muted)] leading-relaxed">
        Lowest cost isn&apos;t the same as best for you. These rankings use label data and known
        store prices, which can change. We may earn a commission on some store links, and that plays
        no part in these rankings.
      </p>
    </div>
  );
}
