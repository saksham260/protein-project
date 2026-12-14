/**
 * In-memory limits on paid live price lookups per visitor IP, so a script looping through
 * pincodes or products cannot drain the monthly Apify credit. Kept in process memory, which
 * is enough on a single Render instance (decision Q6/Q7, 2026-12-15); limits reset on restart.
 */

export const LIVE_LOOKUP_LIMITS = {
  /** Variant lookups that actually call Apify, per IP per rolling hour. */
  variantsPerHour: 20,
  /** Different pincodes a single IP may look up per UTC day. */
  pincodesPerDay: 3,
} as const;

const HOUR_MS = 60 * 60 * 1000;
const MAX_TRACKED_IPS = 5000;

export class LiveLookupRateLimiter {
  private variantHits = new Map<string, number[]>();
  private pincodesByIp = new Map<string, { day: string; pincodes: Set<string> }>();

  constructor(private readonly limits: { variantsPerHour: number; pincodesPerDay: number } = LIVE_LOOKUP_LIMITS) {}

  /**
   * Whether this IP may look up prices for this pincode today. A pincode it already used today
   * is always allowed; a new one is allowed until the daily limit is reached (then remembered).
   */
  allowPincode(ip: string, pincode: string, nowMs: number): boolean {
    const day = new Date(nowMs).toISOString().slice(0, 10);
    let entry = this.pincodesByIp.get(ip);
    if (!entry || entry.day !== day) {
      entry = { day, pincodes: new Set() };
      this.pincodesByIp.set(ip, entry);
      this.trim(this.pincodesByIp);
    }
    if (entry.pincodes.has(pincode)) return true;
    if (entry.pincodes.size >= this.limits.pincodesPerDay) return false;
    entry.pincodes.add(pincode);
    return true;
  }

  /** Takes one variant lookup from this IP's hourly allowance; false when it is used up. */
  tryConsumeVariant(ip: string, nowMs: number): boolean {
    const recent = (this.variantHits.get(ip) ?? []).filter((t) => nowMs - t < HOUR_MS);
    if (recent.length >= this.limits.variantsPerHour) {
      this.variantHits.set(ip, recent);
      return false;
    }
    recent.push(nowMs);
    this.variantHits.set(ip, recent);
    this.trim(this.variantHits);
    return true;
  }

  /** Drops the oldest IPs once too many are tracked, so memory stays bounded. */
  private trim<V>(map: Map<string, V>): void {
    while (map.size > MAX_TRACKED_IPS) {
      const oldest = map.keys().next().value;
      if (oldest === undefined) break;
      map.delete(oldest);
    }
  }
}

/** The visitor's IP as seen behind Render's proxy (first x-forwarded-for entry). */
export function clientIpFromHeaders(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}
