"use client";

import React, { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from "react";

export type ThemeMode = "light" | "dark";

const STORAGE_KEY = "protein-theme";

/** Screen point (px) the circle reveal grows from, usually the centre of the toggle button. */
export interface ThemeSwitchOrigin {
  x: number;
  y: number;
}

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: (origin?: ThemeSwitchOrigin) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  setTheme: () => {},
  toggleTheme: () => {},
});

function applyDomTheme(mode: ThemeMode) {
  if (typeof document === "undefined") return;
  const isDark = mode === "dark";
  document.documentElement.classList.toggle("dark", isDark);
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute("content", isDark ? "dark" : "light");
  }
}

// The theme lives in a small external store (localStorage plus an in-memory choice) read with
// useSyncExternalStore, so the provider never calls setState inside an effect. The server and the
// hydrating client both render "light" (getServerSnapshot); React then re-renders with the saved theme.
// The inline THEME_INIT_SCRIPT in app/layout.tsx has already applied it to <html> before paint.
let chosenTheme: ThemeMode | null = null; // set by setTheme / other tabs; wins when storage is blocked
const themeListeners = new Set<() => void>();

function readStoredTheme(): ThemeMode {
  try {
    return localStorage.getItem(STORAGE_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function getThemeSnapshot(): ThemeMode {
  return chosenTheme ?? readStoredTheme();
}

function getServerThemeSnapshot(): ThemeMode {
  return "light";
}

function notifyThemeListeners() {
  themeListeners.forEach((listener) => listener());
}

function subscribeTheme(listener: () => void) {
  themeListeners.add(listener);
  // Another tab changed the theme
  const handleStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      const next: ThemeMode = e.newValue === "dark" ? "dark" : "light";
      chosenTheme = next;
      applyDomTheme(next);
      listener();
    }
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    themeListeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

function storeTheme(next: ThemeMode) {
  chosenTheme = next;
  applyDomTheme(next);
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Apply visually even when storage is blocked
  }
  notifyThemeListeners();
}

const REVEAL_DURATION_MS = 550;
const REVEAL_CLASS = "theme-reveal"; // turns off the browser's default crossfade (globals.css)

/**
 * Switches theme with a circle that grows from `origin` and uncovers the new theme.
 * Uses the browser's View Transition API. Without it, without an origin, or when the visitor
 * asked for reduced motion, the theme switches instantly as before.
 */
function storeThemeWithReveal(next: ThemeMode, origin?: ThemeSwitchOrigin) {
  const reduceMotion =
    typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const canAnimate = typeof document !== "undefined" && typeof document.startViewTransition === "function";
  if (!origin || reduceMotion || !canAnimate) {
    storeTheme(next);
    return;
  }

  const root = document.documentElement;
  const { x, y } = origin;
  // Far enough to cover the furthest corner of the viewport.
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

  root.classList.add(REVEAL_CLASS);
  const transition = document.startViewTransition(() => storeTheme(next));

  transition.ready
    .then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        {
          duration: REVEAL_DURATION_MS,
          easing: "cubic-bezier(0.4, 0, 0.2, 1)",
          pseudoElement: "::view-transition-new(root)",
        }
      );
    })
    .catch(() => {
      // Transition skipped (e.g. tab hidden): the theme is already applied by the callback.
    });

  const cleanUp = () => root.classList.remove(REVEAL_CLASS);
  transition.finished.then(cleanUp, cleanUp);
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const theme = useSyncExternalStore(subscribeTheme, getThemeSnapshot, getServerThemeSnapshot);

  // Same DOM sync on mount as before (normally a no-op after the inline script); no React state set here.
  useEffect(() => {
    applyDomTheme(getThemeSnapshot());
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    storeTheme(next);
  }, []);

  const toggleTheme = useCallback((origin?: ThemeSwitchOrigin) => {
    storeThemeWithReveal(getThemeSnapshot() === "dark" ? "light" : "dark", origin);
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
