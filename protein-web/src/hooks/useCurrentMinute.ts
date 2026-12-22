"use client";

import { useSyncExternalStore } from "react";

const MINUTE_MS = 60_000;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function notify() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (timer === null) {
    timer = setInterval(notify, MINUTE_MS);
    // Browsers slow timers down in background tabs: catch up as soon as the tab is looked at again.
    document.addEventListener("visibilitychange", notify);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== null) {
      clearInterval(timer);
      timer = null;
      document.removeEventListener("visibilitychange", notify);
    }
  };
}

/** Rounded down to the minute, so the value is stable between renders within that minute. */
function readMinute(): number {
  return Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;
}

/**
 * The visitor's current time to the minute, updated every minute; one shared timer per page.
 * Null on the server and during hydration: product pages are cached for an hour or more, so a
 * relative time worked out on the server would be stale, and would not match the browser's.
 */
export function useCurrentMinute(): number | null {
  return useSyncExternalStore<number | null>(subscribe, readMinute, () => null);
}
