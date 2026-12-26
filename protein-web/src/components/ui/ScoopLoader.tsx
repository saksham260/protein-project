import React from "react";

export interface ScoopLoaderProps {
  /** Text under the scoop; also what screen readers announce. */
  label?: string;
}

// Shape data (SVG user units, viewBox below). Fixed numbers so the server and browser render the same.
const SURFACE_GRAINS = [
  { cx: 6.0, cy: 14.5, r: 1.5 },
  { cx: 7.7, cy: 13.5, r: 1.1 },
  { cx: 9.6, cy: 14.1, r: 1.5 },
  { cx: 11.6, cy: 13.4, r: 1.3 },
  { cx: 13.4, cy: 13.7, r: 1.1 },
  { cx: 15.2, cy: 14.4, r: 1.1 },
  { cx: 16.8, cy: 14.2, r: 1.3 },
  { cx: 18.6, cy: 14.1, r: 1.1 },
  { cx: 20.4, cy: 13.5, r: 1.3 },
  { cx: 22.4, cy: 13.9, r: 1.5 },
  { cx: 24.2, cy: 14.1, r: 1.5 },
  { cx: 26.1, cy: 14.1, r: 1.1 },
  { cx: 28.0, cy: 13.5, r: 1.5 },
  { cx: 29.9, cy: 14.1, r: 1.1 },
  { cx: 31.7, cy: 14.3, r: 1.2 },
  { cx: 33.5, cy: 13.8, r: 1.2 },
  { cx: 35.1, cy: 14.2, r: 1.3 },
  { cx: 36.8, cy: 14.0, r: 1.5 },
  { cx: 38.8, cy: 13.7, r: 1.2 },
  { cx: 40.9, cy: 14.0, r: 1.1 },
  { cx: 42.5, cy: 13.6, r: 1.5 },
  { cx: 44.3, cy: 14.6, r: 1.1 },
  { cx: 45.8, cy: 13.8, r: 1.5 },
];

// Lumps along the heap's curve (base path M9 18 Q26 0 43 18).
const HEAP_GRAINS = [
  { cx: 9.0, cy: 17.9, r: 1.5 },
  { cx: 10.9, cy: 15.8, r: 1.2 },
  { cx: 12.8, cy: 14.7, r: 1.5 },
  { cx: 14.7, cy: 13.1, r: 1.2 },
  { cx: 16.6, cy: 11.4, r: 1.7 },
  { cx: 18.4, cy: 10.6, r: 1.7 },
  { cx: 20.3, cy: 10.3, r: 1.5 },
  { cx: 22.2, cy: 9.2, r: 1.5 },
  { cx: 24.1, cy: 9.3, r: 1.5 },
  { cx: 26.0, cy: 8.6, r: 1.5 },
  { cx: 27.9, cy: 9.0, r: 1.7 },
  { cx: 29.8, cy: 9.1, r: 1.2 },
  { cx: 31.7, cy: 9.8, r: 1.5 },
  { cx: 33.6, cy: 10.5, r: 1.2 },
  { cx: 35.4, cy: 11.7, r: 1.5 },
  { cx: 37.3, cy: 12.7, r: 1.5 },
  { cx: 39.2, cy: 14.3, r: 1.5 },
  { cx: 41.1, cy: 16.3, r: 1.5 },
  { cx: 43.0, cy: 18.2, r: 1.5 },
];

// Grains falling into the scoop: x position, start delay (s), size.
const FALLING_GRAINS = [
  { cx: 22, delay: 0.0, r: 0.9 },
  { cx: 30, delay: 0.085, r: 0.7 },
  { cx: 18, delay: 0.17, r: 1.0 },
  { cx: 26, delay: 0.255, r: 0.6 },
  { cx: 34, delay: 0.34, r: 0.9 },
  { cx: 20, delay: 0.425, r: 0.7 },
  { cx: 28, delay: 0.51, r: 1.0 },
  { cx: 24, delay: 0.595, r: 0.8 },
  { cx: 32, delay: 0.68, r: 0.6 },
  { cx: 16, delay: 0.765, r: 0.8 },
  { cx: 27, delay: 0.85, r: 0.9 },
  { cx: 21, delay: 0.935, r: 0.6 },
  { cx: 35, delay: 1.02, r: 0.7 },
  { cx: 25, delay: 1.105, r: 1.0 },
  { cx: 19, delay: 1.19, r: 0.8 },
  { cx: 31, delay: 1.275, r: 0.9 },
];

// Speckles in the 6x6 powder texture tile: light and dark specks.
const LIGHT_SPECKS = [
  { cx: 0.8, cy: 1.1 },
  { cx: 3.9, cy: 0.6 },
  { cx: 2.4, cy: 3.3 },
  { cx: 5.2, cy: 4.1 },
  { cx: 1.1, cy: 5.0 },
];
const DARK_SPECKS = [
  { cx: 2.0, cy: 1.9 },
  { cx: 4.6, cy: 2.6 },
  { cx: 0.4, cy: 3.6 },
  { cx: 3.4, cy: 5.3 },
];

/**
 * Page-loading indicator: protein powder pours into a scoop as falling grains, the grainy powder
 * rises, heaps over the rim, then empties and starts again (2.4 s loop). The animation lives in
 * globals.css (.scoop-fill, .scoop-heap, .scoop-grain) and stops for people who ask for reduced motion.
 */
export const ScoopLoader: React.FC<ScoopLoaderProps> = ({ label = "Scooping up the best deals…" }) => {
  return (
    <div role="status" className="flex flex-col items-center justify-center gap-3">
      <svg viewBox="0 -22 72 74" width="104" height="107" aria-hidden="true" className="overflow-visible">
        <defs>
          <clipPath id="scoop-bowl-clip">
            <path d="M8 14 H44 V28 A18 16 0 0 1 8 28 Z" />
          </clipPath>
          {/* Grainy powder texture: brand green with light and dark specks */}
          <pattern id="scoop-grain-pattern" width="6" height="6" patternUnits="userSpaceOnUse">
            <rect width="6" height="6" className="fill-[var(--accent-primary)]" />
            {LIGHT_SPECKS.map((s, i) => (
              <circle key={`l${i}`} cx={s.cx} cy={s.cy} r="0.6" fill="#fff" fillOpacity="0.45" />
            ))}
            {DARK_SPECKS.map((s, i) => (
              <circle key={`d${i}`} cx={s.cx} cy={s.cy} r="0.6" fill="#000" fillOpacity="0.22" />
            ))}
          </pattern>
        </defs>

        {/* Handle */}
        <rect x="43" y="17" width="25" height="6" rx="3" className="fill-[var(--border-strong)]" />

        {/* Grains pouring in from above */}
        {FALLING_GRAINS.map((g, i) => (
          <circle
            key={`f${i}`}
            cx={g.cx}
            cy={-18}
            r={g.r}
            className="scoop-grain fill-[var(--accent-primary)]"
            style={{ animationDelay: `${g.delay}s` }}
          />
        ))}

        {/* Powder rising inside the bowl, with a lumpy grain surface, clipped to the bowl */}
        <g clipPath="url(#scoop-bowl-clip)">
          <g className="scoop-fill">
            <rect x="4" y="14" width="48" height="36" fill="url(#scoop-grain-pattern)" />
            {SURFACE_GRAINS.map((g, i) => (
              <circle key={`s${i}`} cx={g.cx} cy={g.cy} r={g.r} fill="url(#scoop-grain-pattern)" />
            ))}
          </g>
        </g>

        {/* Heap that builds up over the rim once the bowl is full */}
        <g className="scoop-heap">
          <path d="M9 18 Q26 0 43 18 Z" fill="url(#scoop-grain-pattern)" />
          {HEAP_GRAINS.map((g, i) => (
            <circle key={`h${i}`} cx={g.cx} cy={g.cy} r={g.r} fill="url(#scoop-grain-pattern)" />
          ))}
        </g>

        {/* Bowl outline (open at the top), drawn last so it sits on top */}
        <path
          d="M8 14 V28 A18 16 0 0 0 44 28 V14"
          className="fill-none stroke-[var(--text-secondary)]"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="text-sm font-sans font-medium text-[var(--text-secondary)]">{label}</span>
    </div>
  );
};
