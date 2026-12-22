import { describe, it, expect } from "vitest";
import { NOT_CHECKED_YET, priceCheckLabel } from "./priceAge";

const NOW = Date.parse("2026-12-22T12:00:00Z");
const minutesAgo = (m: number) => new Date(NOW - m * 60_000).toISOString();

describe("priceCheckLabel", () => {
  it("says how long ago the price was read, in whole units rounded down", () => {
    expect(priceCheckLabel(minutesAgo(0), NOW)).toBe("Checked just now");
    expect(priceCheckLabel(minutesAgo(1), NOW)).toBe("Checked 1 minute ago");
    expect(priceCheckLabel(minutesAgo(59), NOW)).toBe("Checked 59 minutes ago");
    expect(priceCheckLabel(minutesAgo(60), NOW)).toBe("Checked 1 hour ago");
    expect(priceCheckLabel(minutesAgo(119), NOW)).toBe("Checked 1 hour ago");
    expect(priceCheckLabel(minutesAgo(3 * 60), NOW)).toBe("Checked 3 hours ago");
    expect(priceCheckLabel(minutesAgo(24 * 60), NOW)).toBe("Checked 1 day ago");
    expect(priceCheckLabel(minutesAgo(9 * 24 * 60), NOW)).toBe("Checked 9 days ago");
  });

  it("never makes up an age for a price that was never confirmed", () => {
    expect(priceCheckLabel(null, NOW)).toBe(NOT_CHECKED_YET);
    expect(priceCheckLabel(undefined, NOW)).toBe(NOT_CHECKED_YET);
    expect(priceCheckLabel("", NOW)).toBe(NOT_CHECKED_YET);
    expect(priceCheckLabel("not a date", NOW)).toBe(NOT_CHECKED_YET);
  });

  it("shows no age on the server, where the visitor's time is unknown", () => {
    expect(priceCheckLabel(minutesAgo(30), null)).toBeNull();
    // This wording has no age in it, so the cached page can already carry it.
    expect(priceCheckLabel(null, null)).toBe(NOT_CHECKED_YET);
  });

  it("allows a small clock difference but shows no age for a time in the future", () => {
    expect(priceCheckLabel(minutesAgo(-2), NOW)).toBe("Checked just now");
    expect(priceCheckLabel(minutesAgo(-60), NOW)).toBeNull();
  });

  it("speaks of the stock only when just the stock was confirmed", () => {
    expect(priceCheckLabel(minutesAgo(120), NOW, "stock")).toBe("Stock checked 2 hours ago");
    expect(priceCheckLabel(null, NOW, "stock")).toBe(NOT_CHECKED_YET);
  });
});
