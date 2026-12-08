import React from "react";
import Link from "next/link";

export const InfoPage: React.FC<{ title: string; updated?: string; children: React.ReactNode }> = ({
  title,
  updated,
  children,
}) => (
  <div className="container max-w-3xl mx-auto px-4 sm:px-6 py-10 md:py-14 flex flex-col gap-7 font-sans">
    <nav
      aria-label="Breadcrumb"
      className="flex items-center gap-2 text-xs text-[var(--text-muted)]"
    >
      <Link href="/" className="hover:text-[var(--text-primary)] transition-colors">
        Home
      </Link>
      <span aria-hidden="true">/</span>
      <span className="text-[var(--text-primary)] font-semibold">{title}</span>
    </nav>

    <header className="flex flex-col gap-1.5 pb-5 border-b border-[var(--border-hairline)]">
      <h1 className="font-heading text-3xl sm:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight">
        {title}
      </h1>
      {updated && <p className="text-xs text-[var(--text-muted)]">Last updated: {updated}</p>}
    </header>

    <div className="flex flex-col gap-7 text-sm leading-relaxed text-[var(--text-secondary)]">
      {children}
    </div>
  </div>
);

export const InfoSection: React.FC<{ id?: string; title: string; children: React.ReactNode }> = ({
  id,
  title,
  children,
}) => (
  <section id={id} className="flex flex-col gap-3 scroll-mt-28">
    <h2 className="font-heading text-lg font-bold text-[var(--text-primary)] tracking-tight">
      {title}
    </h2>
    {children}
  </section>
);
