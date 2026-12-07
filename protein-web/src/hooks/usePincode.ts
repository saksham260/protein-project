"use client";

import { useCallback, useSyncExternalStore } from "react";
import { PINCODE_PATTERN } from "@/lib/availability";

const STORAGE_KEY = "protein-engine-pincode";
const META_STORAGE_KEY = "protein-engine-location-meta";
const CHANGE_EVENT = "protein-engine-pincode-change";

export interface LocationMeta {
  lat?: number | null;
  lon?: number | null;
  locality?: string | null;
}

export interface LocationSnapshot {
  pincode: string;
  locality: string | null;
  lat: number | null;
  lon: number | null;
}

const EMPTY_SNAPSHOT: LocationSnapshot = {
  pincode: "",
  locality: null,
  lat: null,
  lon: null,
};

let cachedRawKey = "";
let cachedSnapshot: LocationSnapshot = EMPTY_SNAPSHOT;

function readSnapshot(): LocationSnapshot {
  try {
    const rawPin = window.localStorage.getItem(STORAGE_KEY) || "";
    const pincode = PINCODE_PATTERN.test(rawPin) ? rawPin : "";
    const rawMeta = pincode ? window.localStorage.getItem(META_STORAGE_KEY) || "" : "";
    const combinedKey = `${pincode}|${rawMeta}`;
    if (combinedKey === cachedRawKey) return cachedSnapshot;

    let locality: string | null = null;
    let lat: number | null = null;
    let lon: number | null = null;

    if (pincode && rawMeta) {
      try {
        const parsed = JSON.parse(rawMeta) as LocationMeta;
        locality = typeof parsed.locality === "string" && parsed.locality.trim() ? parsed.locality.trim() : null;
        lat = typeof parsed.lat === "number" && Number.isFinite(parsed.lat) ? parsed.lat : null;
        lon = typeof parsed.lon === "number" && Number.isFinite(parsed.lon) ? parsed.lon : null;
      } catch {
        // Ignore malformed metadata
      }
    }

    cachedRawKey = combinedKey;
    cachedSnapshot = pincode ? { pincode, locality, lat, lon } : EMPTY_SNAPSHOT;
    return cachedSnapshot;
  } catch {
    return EMPTY_SNAPSHOT;
  }
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export type DetectLocationResult =
  | { ok: true; pincode: string; locality: string | null }
  | { ok: false; error: string };

/** The viewer's pincode & optional coordinates, kept in this browser and shared across all components. */
export function usePincode() {
  const snapshot = useSyncExternalStore(subscribe, readSnapshot, () => EMPTY_SNAPSHOT);

  const setPincode = useCallback((value: string, meta?: LocationMeta | null) => {
    try {
      const cleaned = value.trim();
      if (cleaned && PINCODE_PATTERN.test(cleaned)) {
        window.localStorage.setItem(STORAGE_KEY, cleaned);
        if (meta && (meta.locality || (meta.lat != null && meta.lon != null))) {
          window.localStorage.setItem(META_STORAGE_KEY, JSON.stringify(meta));
        } else {
          window.localStorage.removeItem(META_STORAGE_KEY);
        }
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
        window.localStorage.removeItem(META_STORAGE_KEY);
      }
    } catch {
      // Storage blocked (private mode): the pincode just won't persist.
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  const clearPincode = useCallback(() => {
    setPincode("");
  }, [setPincode]);

  const detectLocation = useCallback((): Promise<DetectLocationResult> => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      return Promise.resolve({
        ok: false,
        error: "Location detection isn't supported in this browser. Enter your pincode manually.",
      });
    }

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const { latitude, longitude } = pos.coords;
          try {
            const res = await fetch(
              `/api/location/reverse?lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`
            );
            const data = (await res.json()) as { pincode?: string; locality?: string | null; error?: string };
            if (!res.ok || !data.pincode || !PINCODE_PATTERN.test(data.pincode)) {
              resolve({
                ok: false,
                error: data.error || "Couldn't find your 6-digit pincode. Please type it in.",
              });
              return;
            }
            const locality = data.locality ?? null;
            setPincode(data.pincode, { lat: latitude, lon: longitude, locality });
            resolve({ ok: true, pincode: data.pincode, locality });
          } catch {
            resolve({
              ok: false,
              error: "Couldn't reach location service. Please enter your 6-digit pincode.",
            });
          }
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            resolve({
              ok: false,
              error: "Location permission denied. Type your 6-digit pincode instead.",
            });
          } else {
            resolve({
              ok: false,
              error: "Couldn't read GPS position. Type your 6-digit pincode instead.",
            });
          }
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
      );
    });
  }, [setPincode]);

  return {
    pincode: snapshot.pincode,
    locality: snapshot.locality,
    coords:
      snapshot.lat != null && snapshot.lon != null
        ? { lat: snapshot.lat, lon: snapshot.lon }
        : null,
    setPincode,
    clearPincode,
    detectLocation,
  };
}
