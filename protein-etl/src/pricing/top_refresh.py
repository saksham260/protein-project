"""Daily top-product refresh: ask the live site to re-check a few popular products at one pincode.

This job never calls a store or starts an Apify run itself. For each product it sends the same request
a visitor's product page sends (POST /api/prices/live), so the site's own matching, per-run charge cap,
row locks and saving are reused as they are. What this module adds is choosing the products and stopping
in time: it must never use the half of the free Apify credit that is kept for visitors.

The pincode is private. It comes from the environment, is only ever sent to the site, and must not appear
in output, errors or database URLs (the repo and its Action logs are public).
"""

from __future__ import annotations
import math
import re
import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Optional, Protocol
from urllib.parse import urlparse
import httpx

try:
    from src.pricing.d2c import USER_AGENT
except (ImportError, ModuleNotFoundError):
    from pricing.d2c import USER_AGENT

DAILY_LIMIT = 8  # products; 50 products are then covered in about 6 days
RECENT_HOURS = 20  # a check newer than this counts towards today and is not repeated (daily runs drift a little)
FREE_CREDIT_USD = 5.0
JOB_SHARE = 0.5  # the job stops when the whole account has used this share of the free credit
# Most one product can cost at the actor's prices ($0.00199 per item, $0.00099 per search row, 5 rows):
# per store an item lookup, a 5-row search and one repeated item lookup, for 4 stores = $0.036.
WORST_CASE_USD_PER_PRODUCT = 0.04
PAUSE_S = 5.0
PAGE_SIZE = 1000
SLUG_CHUNK = 25

PINCODE = re.compile(r"[1-9][0-9]{5}")
APIFY_API = "https://api.apify.com/v2"
ACTOR = "quickcommerceapi~quickcommerce-prices"
STORE_NAMES = {
    "blinkit": "Blinkit",
    "zepto": "Zepto",
    "instamart": "Instamart",
    "flipkart_minutes": "Flipkart Minutes",
}


class RefreshStopped(Exception):
    """Something is wrong or unknown: end the run now. Nothing is retried."""


@dataclass(frozen=True)
class Target:
    variant_id: str
    product_id: str
    label: str


@dataclass(frozen=True)
class Budget:
    used_usd: float
    stop_line_usd: float


class Account(Protocol):
    def budget(self) -> Budget: ...
    def newest_run_id(self) -> Optional[str]: ...


class Site(Protocol):
    def wake(self) -> None: ...
    def check(self, variant_id: str, pincode: str) -> dict: ...


@dataclass
class RefreshSummary:
    listed: int = 0
    not_used: list[str] = field(default_factory=list)  # list entries that can't be checked, and why
    recent: int = 0  # list products already checked in the last RECENT_HOURS, by anyone
    planned: list[str] = field(default_factory=list)
    checked: list[str] = field(default_factory=list)
    budget: Optional[Budget] = None
    stopped: Optional[str] = None  # a normal stop: daily limit or budget
    failed: Optional[str] = None  # a stop that needs a person to look


# ---- the editable list ----


def parse_product_list(text: str) -> list[str]:
    """Variant slugs from the list file: one per line, '#' starts a comment. Order is kept."""
    slugs: list[str] = []
    for line in text.splitlines():
        slug = line.split("#", 1)[0].strip()
        if slug and slug not in slugs:
            slugs.append(slug)
    return slugs


# ---- Apify account (read-only) ----


def _amount(value: Any, name: str) -> float:
    """A money amount from Apify, or stop: an amount that can't be trusted is never treated as zero."""
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or value < 0:
        raise RefreshStopped(f"Apify usage can't be read ({name} missing or not a number)")
    return float(value)


def budget_from_account(plan: Any, limits: Any) -> Budget:
    """Month-to-date use of the whole account, and the line at which this job stops.

    Apify doesn't say which runs were the job's and which were visitors'. So the job stops on the
    account's TOTAL: whatever visitors have used comes out of the job's half, never out of theirs.
    """
    plan = plan if isinstance(plan, dict) else {}
    limits = limits if isinstance(limits, dict) else {}
    if plan.get("id") != "FREE":
        # Paid plans bill for use beyond their credit. Think again before running this there.
        raise RefreshStopped("the Apify account is not on the Free plan, or its plan can't be read")
    credit = _amount(plan.get("monthlyUsageCreditsUsd"), "monthly credit")
    cap = _amount((limits.get("limits") or {}).get("maxMonthlyUsageUsd"), "account limit")
    used = _amount((limits.get("current") or {}).get("monthlyUsageUsd"), "month-to-date use")
    return Budget(used, JOB_SHARE * min(credit, cap, FREE_CREDIT_USD))


class ApifyAccount:
    """Reads plan, usage and the newest run. It has no method that starts anything."""

    def __init__(self, token: str, client: Optional[httpx.Client] = None):
        self._client = client or httpx.Client(timeout=30.0)
        self._headers = {"Authorization": f"Bearer {token}"}

    def _get(self, path: str, **params: Any) -> Any:
        try:
            response = self._client.get(f"{APIFY_API}{path}", headers=self._headers, params=params)
            payload = response.json() if response.status_code == 200 else None
        except (httpx.HTTPError, ValueError) as exc:
            raise RefreshStopped(f"Apify usage can't be read ({exc.__class__.__name__})") from None
        if not isinstance(payload, dict) or not isinstance(payload.get("data"), dict):
            raise RefreshStopped(f"Apify usage can't be read (HTTP {response.status_code})")
        return payload["data"]

    def budget(self) -> Budget:
        return budget_from_account(self._get("/users/me").get("plan"), self._get("/users/me/limits"))

    def newest_run_id(self) -> Optional[str]:
        items = self._get(f"/acts/{ACTOR}/runs", limit=1, desc=1).get("items")
        return items[0].get("id") if isinstance(items, list) and items else None


# ---- the live site ----


def site_origin(url: str) -> str:
    """'https://site' from any address on it (REVALIDATE_URL is reused, so no extra setting is needed)."""
    parsed = urlparse(url or "")
    if parsed.scheme != "https" or not parsed.netloc:
        raise RefreshStopped("the site address must be a full https:// address")
    return f"https://{parsed.netloc}"


class LiveSite:
    """Sends the request a product page sends. A refusal (403, 429, a bot check) ends the run."""

    def __init__(self, origin: str, client: Optional[httpx.Client] = None):
        self._origin = origin
        self._client = client or httpx.Client(headers={"User-Agent": USER_AGENT}, follow_redirects=False)

    def _send(self, method: str, path: str, timeout: float, **kwargs: Any) -> httpx.Response:
        try:
            response = self._client.request(method, f"{self._origin}{path}", timeout=timeout, **kwargs)
        except httpx.HTTPError as exc:
            raise RefreshStopped(f"the site did not answer ({exc.__class__.__name__})") from None
        if response.status_code != 200:
            raise RefreshStopped(f"the site refused or failed (HTTP {response.status_code})")
        return response

    def wake(self) -> None:
        """One small page first: on the free host the site may be asleep, and a price check has a time limit."""
        self._send("GET", "/robots.txt", timeout=90.0)

    def check(self, variant_id: str, pincode: str) -> dict:
        body = {"variantIds": [variant_id], "pincode": pincode}
        response = self._send("POST", "/api/prices/live", timeout=150.0, json=body)
        try:
            payload = response.json()
        except ValueError:
            payload = None
        if not isinstance(payload, dict) or payload.get("status") != "ok":
            raise RefreshStopped("the site did not run the price check (not set up, or an unexpected answer)")
        if payload.get("rateLimited"):
            raise RefreshStopped("the site's own visitor limit was reached")
        return payload


# ---- database (read-only) ----


def _one(value: Any) -> dict:
    """An embedded row comes back as a dict or a one-item list."""
    if isinstance(value, list):
        value = value[0] if value else None
    return value if isinstance(value, dict) else {}


def load_targets(db: Any, slugs: list[str]) -> tuple[list[Target], list[str]]:
    """The listed packs that can be checked, in list order, and a note for each one that can't."""
    rows: dict[str, dict] = {}
    for start in range(0, len(slugs), SLUG_CHUNK):
        page = (
            db.table("product_variants")
            .select("id, slug, product_id, variant_name, is_active, products(name, is_active)")
            .in_("slug", slugs[start : start + SLUG_CHUNK])
            .execute()
            .data
        )
        rows.update({row["slug"]: row for row in page})

    targets: list[Target] = []
    not_used: list[str] = []
    seen_products: set[str] = set()
    for slug in slugs:
        row = rows.get(slug)
        product = _one((row or {}).get("products"))
        if row is None:
            not_used.append(f"{slug}: no such pack")
        elif row.get("is_active") is False or product.get("is_active") is False:
            not_used.append(f"{slug}: retired")
        elif row["product_id"] in seen_products:
            not_used.append(f"{slug}: another pack of this product is already listed")
        else:
            seen_products.add(row["product_id"])
            name = product.get("name") or slug
            targets.append(Target(row["id"], row["product_id"], f"{name} ({row.get('variant_name')})"))
    return targets, not_used


def load_last_checks(db: Any, targets: list[Target], pincode: str) -> dict[str, datetime]:
    """When each product was last looked up at our pincode, by a visitor or by this job, found or not.

    Uses updated_at, which moves on every attempt. price_last_checked only moves when a store lists the
    product, so ordering by it would pick the never-found products again every day.
    The rows of all pincodes are read and filtered here, so the pincode never goes into a URL.
    """
    last: dict[str, datetime] = {}
    if not targets:
        return last
    after: Optional[str] = None
    while True:
        query = (
            db.table("location_prices")
            .select("id, variant_id, pincode, updated_at")
            .in_("variant_id", [t.variant_id for t in targets])
        )
        if after is not None:
            query = query.gt("id", after)
        page = query.order("id").limit(PAGE_SIZE).execute().data
        if not page:
            return last
        after = page[-1]["id"]
        for row in page:
            if row["pincode"] != pincode:
                continue
            checked = datetime.fromisoformat(row["updated_at"])
            if row["variant_id"] not in last or checked > last[row["variant_id"]]:
                last[row["variant_id"]] = checked


# ---- choosing and running ----


def due_targets(targets: list[Target], last_checks: dict[str, datetime], now: datetime) -> list[Target]:
    """Products not checked in the last RECENT_HOURS: never checked first, then oldest first."""
    cutoff = now - timedelta(hours=RECENT_HOURS)
    never = datetime.min.replace(tzinfo=timezone.utc)
    due = [t for t in targets if last_checks.get(t.variant_id, never) <= cutoff]
    return sorted(due, key=lambda t: last_checks.get(t.variant_id, never))  # stable: ties keep list order


def describe_result(payload: dict, variant_id: str) -> str:
    """'Blinkit ₹349, Zepto not sold' from the site's answer. Never includes the pincode."""
    rows = [r for r in payload.get("locationPrices") or [] if isinstance(r, dict) and r.get("variant_id") == variant_id]
    by_store = {r.get("platform"): r for r in rows}
    parts = []
    for platform, name in STORE_NAMES.items():
        row = by_store.get(platform)
        status = (row or {}).get("match_status")
        if status == "matched" and row.get("in_stock") is False:
            parts.append(f"{name} out of stock")
        elif status == "matched" and row.get("price_inr") is not None:
            parts.append(f"{name} ₹{float(row['price_inr']):g}")
        else:
            parts.append(f"{name} {({'not_sold': 'not found', 'error': 'no answer'}).get(status, 'no result')}")
    return ", ".join(parts)


def refresh_top_products(
    db: Any,
    account: Account,
    site: Site,
    slugs: list[str],
    pincode: str,
    live: bool = False,
    limit: int = DAILY_LIMIT,
    now: Callable[[], datetime] = lambda: datetime.now(timezone.utc),
    sleep: Callable[[float], None] = time.sleep,
    progress: Optional[Callable[[str], None]] = None,
) -> RefreshSummary:
    """Check up to `limit` products (never more than DAILY_LIMIT a day), one at a time.

    With live=False it only reads: the plan is reported and the site is not contacted.
    Everything that decides whether to go on (check times, usage) is read again before each product.
    The first problem of any kind ends the run; no product is tried twice.
    """
    summary = RefreshSummary(listed=len(slugs))
    limit = max(0, min(limit, DAILY_LIMIT))
    done: set[str] = set()
    try:
        if not PINCODE.fullmatch(pincode or ""):
            raise RefreshStopped("the pincode setting is missing or not a 6-digit pincode")

        targets, summary.not_used = load_targets(db, slugs)
        first_budget = summary.budget = account.budget()

        while True:
            moment = now()
            last_checks = load_last_checks(db, targets, pincode)
            due = [t for t in due_targets(targets, last_checks, moment) if t.variant_id not in done]
            due_ids = {t.variant_id for t in due}
            used_today = sum(t.variant_id not in due_ids for t in targets)  # recent checks and this run's own
            if not done:
                summary.recent = used_today
                summary.planned = [t.label for t in due[: max(0, limit - used_today)]]

            if done:
                summary.budget = account.budget()
            # Apify's figure may lag behind runs that just finished: never assume less than the worst case.
            assumed = max(summary.budget.used_usd, first_budget.used_usd + len(done) * WORST_CASE_USD_PER_PRODUCT)
            if assumed + WORST_CASE_USD_PER_PRODUCT > summary.budget.stop_line_usd:
                summary.stopped = "the account has used the job's half of the monthly credit; the rest is kept for visitors"
                if not done:
                    summary.planned = []
                return summary
            if used_today >= limit:
                summary.stopped = f"daily limit of {limit} products reached"
                return summary
            if not due:
                summary.stopped = "every listed product was checked recently"
                return summary
            if not live:
                return summary

            target = due[0]
            if not done:
                site.wake()
            else:
                sleep(PAUSE_S)
            run_before = account.newest_run_id()
            done.add(target.variant_id)
            payload = site.check(target.variant_id, pincode)
            line = f"{target.label}: {describe_result(payload, target.variant_id)}"
            summary.checked.append(line)
            if progress is not None:
                progress(line)
            if account.newest_run_id() == run_before:
                # Either the site looked nothing up, or it uses another Apify account than the one being
                # watched. In the second case the usage figure protects nothing, so don't go on.
                raise RefreshStopped("no new run appeared in the Apify account being watched")
    except RefreshStopped as exc:
        summary.failed = str(exc)
        return summary
