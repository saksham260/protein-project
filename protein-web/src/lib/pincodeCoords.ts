import "server-only";
import { PINCODE_PATTERN } from "@/lib/availability";

export interface GeoCoords {
  lat: number;
  lon: number;
}

const memCache = new Map<string, GeoCoords>();

export function isValidIndiaCoords(lat: unknown, lon: unknown): boolean {
  return (
    typeof lat === "number" &&
    typeof lon === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= 6 &&
    lat <= 38 &&
    lon >= 68 &&
    lon <= 98
  );
}

/**
 * Resolves any 6-digit Indian pincode into (lat, lon) coordinates so the Apify
 * `quickcommerceapi~quickcommerce-prices` actor targets the exact dark store serving that pincode.
 */
export async function resolvePincodeToCoords(
  pincode: string,
  hint?: { lat?: number | null; lon?: number | null }
): Promise<GeoCoords | null> {
  if (hint && isValidIndiaCoords(hint.lat, hint.lon)) {
    return { lat: Number(hint.lat!.toFixed(5)), lon: Number(hint.lon!.toFixed(5)) };
  }

  if (!PINCODE_PATTERN.test(pincode)) return null;
  const cached = memCache.get(pincode);
  if (cached) return cached;

  const headers = {
    "User-Agent": "KnowYourProtein/1.0 (https://know-your-protein.onrender.com)",
    "Accept-Language": "en",
  };

  // 1. Direct postalcode lookup via OpenStreetMap Nominatim
  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("postalcode", pincode);
    url.searchParams.set("country", "India");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("limit", "1");

    const res = await fetch(url.toString(), {
      headers,
      next: { revalidate: 2592000 }, // 30 days
    });
    if (res.ok) {
      const items = (await res.json()) as Array<{ lat?: string; lon?: string }>;
      if (items.length > 0) {
        const lat = Number(items[0].lat);
        const lon = Number(items[0].lon);
        if (isValidIndiaCoords(lat, lon)) {
          const coords = { lat: Number(lat.toFixed(5)), lon: Number(lon.toFixed(5)) };
          memCache.set(pincode, coords);
          return coords;
        }
      }
    }
  } catch {
    // Fall through to India Post district fallback
  }

  // 2. Fallback: India Post directory -> Locality + District + State -> Nominatim
  try {
    const pinRes = await fetch(`https://api.postalpincode.in/pincode/${pincode}`, {
      next: { revalidate: 2592000 },
    });
    if (pinRes.ok) {
      const pinJson = (await pinRes.json()) as Array<{
        Status?: string;
        PostOffice?: Array<{ Name?: string; District?: string; State?: string }>;
      }>;
      const office = pinJson?.[0]?.PostOffice?.[0];
      if (office?.District && office?.State) {
        const q = [office.Name, office.District, office.State, "India"]
          .filter(Boolean)
          .join(", ");
        const nomUrl = new URL("https://nominatim.openstreetmap.org/search");
        nomUrl.searchParams.set("q", q);
        nomUrl.searchParams.set("format", "jsonv2");
        nomUrl.searchParams.set("limit", "1");

        const geoRes = await fetch(nomUrl.toString(), {
          headers,
          next: { revalidate: 2592000 },
        });
        if (geoRes.ok) {
          const items = (await geoRes.json()) as Array<{ lat?: string; lon?: string }>;
          if (items.length > 0) {
            const lat = Number(items[0].lat);
            const lon = Number(items[0].lon);
            if (isValidIndiaCoords(lat, lon)) {
              const coords = { lat: Number(lat.toFixed(5)), lon: Number(lon.toFixed(5)) };
              memCache.set(pincode, coords);
              return coords;
            }
          }
        }
      }
    }
  } catch {
    // Both geocoders unreachable
  }

  return null;
}
