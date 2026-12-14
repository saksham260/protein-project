import { describe, it, expect } from "vitest";
import { clientIpFromHeaders, LiveLookupRateLimiter } from "./liveRateLimit";

const NOW = Date.parse("2026-12-15T12:00:00Z");
const MIN = 60_000;

describe("LiveLookupRateLimiter: variants per hour", () => {
  it("allows 20 lookups an hour per IP, then refuses until the oldest is an hour old", () => {
    const limiter = new LiveLookupRateLimiter({ variantsPerHour: 20, pincodesPerDay: 3 });
    for (let i = 0; i < 20; i++) expect(limiter.tryConsumeVariant("1.1.1.1", NOW + i * MIN)).toBe(true);
    expect(limiter.tryConsumeVariant("1.1.1.1", NOW + 21 * MIN)).toBe(false);
    expect(limiter.tryConsumeVariant("1.1.1.1", NOW + 60 * MIN + 1)).toBe(true);
  });

  it("keeps each IP's allowance separate", () => {
    const limiter = new LiveLookupRateLimiter({ variantsPerHour: 1, pincodesPerDay: 3 });
    expect(limiter.tryConsumeVariant("1.1.1.1", NOW)).toBe(true);
    expect(limiter.tryConsumeVariant("1.1.1.1", NOW)).toBe(false);
    expect(limiter.tryConsumeVariant("2.2.2.2", NOW)).toBe(true);
  });
});

describe("LiveLookupRateLimiter: pincodes per day", () => {
  it("allows 3 different pincodes a day, any number of repeats, and resets the next day", () => {
    const limiter = new LiveLookupRateLimiter({ variantsPerHour: 20, pincodesPerDay: 3 });
    expect(limiter.allowPincode("1.1.1.1", "122017", NOW)).toBe(true);
    expect(limiter.allowPincode("1.1.1.1", "110001", NOW)).toBe(true);
    expect(limiter.allowPincode("1.1.1.1", "560102", NOW)).toBe(true);
    expect(limiter.allowPincode("1.1.1.1", "400001", NOW)).toBe(false);
    expect(limiter.allowPincode("1.1.1.1", "122017", NOW)).toBe(true);
    expect(limiter.allowPincode("1.1.1.1", "400001", NOW + 24 * 60 * MIN)).toBe(true);
  });
});

describe("clientIpFromHeaders", () => {
  it("uses the first x-forwarded-for address", () => {
    expect(clientIpFromHeaders(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
  });

  it("falls back to x-real-ip, then 'unknown'", () => {
    expect(clientIpFromHeaders(new Headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIpFromHeaders(new Headers())).toBe("unknown");
  });
});
