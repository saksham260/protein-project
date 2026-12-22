/**
 * Wording for how old a store price is ("Checked 3 hours ago"). Kept free of React and of the
 * clock (the caller passes the time) so it can be unit tested.
 */

/** Shown for a saved price that no price check has ever confirmed. Never replaced by a guess. */
export const NOT_CHECKED_YET = "Not checked yet";

const MINUTE_MS = 60_000;
const HOUR_MIN = 60;
const DAY_MIN = 24 * HOUR_MIN;
/** A check time slightly ahead of the visitor's clock is a clock difference, not an error. */
const CLOCK_SKEW_MS = 5 * MINUTE_MS;

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? "" : "s"} ago`;
}

function parseTime(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime();
  return Number.isNaN(ms) ? null : ms;
}

/**
 * What to show beside a store price.
 *
 * - No check time (or an unreadable one): "Not checked yet".
 * - `nowMs` null (server render and hydration, where the visitor's time isn't known): null.
 * - A time well ahead of the visitor's clock: null, because any age would be wrong.
 * - `subject` "stock": the store said "out of stock" and may not have shown a price, so only the
 *   stock is described as checked.
 */
export function priceCheckLabel(
  iso: string | null | undefined,
  nowMs: number | null,
  subject: "price" | "stock" = "price"
): string | null {
  const checkedAt = parseTime(iso);
  if (checkedAt === null) return NOT_CHECKED_YET;
  if (nowMs === null || checkedAt - nowMs > CLOCK_SKEW_MS) return null;

  // Whole units only, rounded down: "1 hour ago" until two full hours have passed.
  const minutes = Math.max(0, Math.floor((nowMs - checkedAt) / MINUTE_MS));
  const age =
    minutes < 1
      ? "just now"
      : minutes < HOUR_MIN
      ? plural(minutes, "minute")
      : minutes < DAY_MIN
      ? plural(Math.floor(minutes / HOUR_MIN), "hour")
      : plural(Math.floor(minutes / DAY_MIN), "day");
  return `${subject === "stock" ? "Stock checked" : "Checked"} ${age}`;
}
