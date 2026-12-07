import { NextRequest } from "next/server";

const PIN_EXTRACT = /\b([1-9][0-9]{5})\b/;

function extractPincode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/\s+/g, "");
  if (/^[1-9][0-9]{5}$/.test(cleaned)) return cleaned;
  const match = raw.match(PIN_EXTRACT);
  return match ? match[1] : null;
}

/**
 * Resolves browser GPS coordinates (lat, lon) within India into a 6-digit Indian pincode
 * so shoppers can set their exact delivery location in one tap without paid geocoding keys.
 */
export async function GET(request: NextRequest) {
  const latRaw = request.nextUrl.searchParams.get("lat");
  const lonRaw = request.nextUrl.searchParams.get("lon");
  const lat = latRaw ? Number(latRaw) : NaN;
  const lon = lonRaw ? Number(lonRaw) : NaN;

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return Response.json({ error: "Invalid coordinates" }, { status: 400 });
  }

  // Rough bounding box covering India (including islands)
  if (lat < 6 || lat > 38 || lon < 68 || lon > 98) {
    return Response.json(
      { error: "Location appears outside India. Enter a 6-digit Indian pincode manually." },
      { status: 422 }
    );
  }

  // 1. Primary lookup: OpenStreetMap Nominatim (server-side with compliant User-Agent)
  try {
    const nominatimUrl = new URL("https://nominatim.openstreetmap.org/reverse");
    nominatimUrl.searchParams.set("format", "jsonv2");
    nominatimUrl.searchParams.set("lat", lat.toFixed(6));
    nominatimUrl.searchParams.set("lon", lon.toFixed(6));
    nominatimUrl.searchParams.set("zoom", "18");
    nominatimUrl.searchParams.set("addressdetails", "1");

    const res = await fetch(nominatimUrl.toString(), {
      headers: {
        "User-Agent": "KnowYourProtein/1.0 (https://know-your-protein.onrender.com)",
        "Accept-Language": "en",
      },
      next: { revalidate: 86400 },
    });

    if (res.ok) {
      const body = (await res.json()) as {
        display_name?: string;
        address?: Record<string, string | undefined>;
      };
      const addr = body.address ?? {};
      const pincode = extractPincode(addr.postcode) ?? extractPincode(body.display_name);
      const locality =
        addr.suburb ||
        addr.neighbourhood ||
        addr.city_district ||
        addr.city ||
        addr.town ||
        addr.village ||
        addr.state_district ||
        null;

      if (pincode) {
        return Response.json({ pincode, locality });
      }
    }
  } catch {
    // Fall through to secondary lookup
  }

  // 2. Fallback lookup: BigDataCloud free reverse geocoder
  try {
    const bdcUrl = new URL("https://api.bigdatacloud.net/data/reverse-geocode-client");
    bdcUrl.searchParams.set("latitude", lat.toFixed(6));
    bdcUrl.searchParams.set("longitude", lon.toFixed(6));
    bdcUrl.searchParams.set("localityLanguage", "en");

    const res = await fetch(bdcUrl.toString(), { next: { revalidate: 86400 } });
    if (res.ok) {
      const body = (await res.json()) as {
        postcode?: string;
        locality?: string;
        city?: string;
      };
      const pincode = extractPincode(body.postcode);
      const locality = body.locality || body.city || null;
      if (pincode) {
        return Response.json({ pincode, locality });
      }
    }
  } catch {
    // Both reverse geocoders unreachable
  }

  return Response.json(
    { error: "Could not detect your 6-digit pincode automatically. Please type it in." },
    { status: 404 }
  );
}
