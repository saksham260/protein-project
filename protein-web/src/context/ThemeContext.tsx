"use client";

import React, { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from "react";

export type ThemeMode = "light" | "dark";

const STORAGE_KEY = "protein-theme";

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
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

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const theme = useSyncExternalStore(subscribeTheme, getThemeSnapshot, getServerThemeSnapshot);

  // Same DOM sync on mount as before (normally a no-op after the inline script); no React state set here.
  useEffect(() => {
    applyDomTheme(getThemeSnapshot());
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    storeTheme(next);
  }, []);

  const toggleTheme = useCallback(() => {
    storeTheme(getThemeSnapshot() === "dark" ? "light" : "dark");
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
