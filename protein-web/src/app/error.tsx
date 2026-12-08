"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="container max-w-xl mx-auto px-4 py-24 flex flex-col items-center text-center gap-4 font-sans">
      <span className="text-5xl" aria-hidden="true">
        ⚠️
      </span>
      <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
        Something went wrong
      </h1>
      <p className="text-sm text-[var(--text-secondary)]">
        We couldn&apos;t load this page. Please try again in a moment.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-2 px-6 py-2.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-on-primary)] text-xs font-semibold transition-colors cursor-pointer"
      >
        Try again
      </button>
    </div>
  );
}
