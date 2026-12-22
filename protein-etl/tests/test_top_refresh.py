"""Unit tests for the daily top-product refresh. Fake database, account and site: nothing is contacted."""

from datetime import datetime, timedelta, timezone
from pathlib import Path
import httpx
import pytest
import src.cli as cli
from src.pricing.top_refresh import (
    DAILY_LIMIT,
    WORST_CASE_USD_PER_PRODUCT,
    ApifyAccount,
    Budget,
    LiveSite,
    RefreshStopped,
    budget_from_account,
    parse_product_list,
    refresh_top_products,
    site_origin,
)
from tests.test_pricing import FakeDb

NOW = datetime(2026, 12, 22, 1, 30, tzinfo=timezone.utc)
PIN = "999999"  # made up: the real one is a secret


def hours_ago(hours):
    return (NOW - timedelta(hours=hours)).isoformat()


def make_db(count=3, checks=()):
    """`count` products p1..pN; `checks` are (product number, pincode, hours since the last look-up)."""
    return FakeDb(
        {
            "product_variants": [
                {
                    "id": f"v{n}",
                    "slug": f"pack-{n}",
                    "product_id": f"p{n}",
                    "variant_name": "1kg",
                    "is_active": True,
                    "products": {"name": f"Product {n}", "is_active": True},
                }
                for n in range(1, count + 1)
            ],
            "location_prices": [
                {"id": f"r{i:03}", "variant_id": f"v{n}", "pincode": pin, "updated_at": hours_ago(h)}
                for i, (n, pin, h) in enumerate(checks)
            ],
        }
    )


def slugs(count=3):
    return [f"pack-{n}" for n in range(1, count + 1)]


class FakeAccount:
    def __init__(self, used=0.5, stop_line=2.5, new_runs=True):
        self.used, self.stop_line, self.new_runs, self.runs = used, stop_line, new_runs, 0

    def budget(self):
        if isinstance(self.used, Exception):
            raise self.used
        return Budget(self.used, self.stop_line)

    def newest_run_id(self):
        return f"run-{self.runs}"


class FakeSite:
    """Records what was checked and, like the real site, moves updated_at on the product's row."""

    def __init__(self, db, account, error=None):
        self.db, self.account, self.error, self.woken, self.checked = db, account, error, 0, []

    def wake(self):
        self.woken += 1

    def check(self, variant_id, pincode):
        self.checked.append(variant_id)
        if self.error:
            raise self.error
        self.account.runs += self.account.new_runs
        self.db.rows["location_prices"].append(
            {"id": f"s{len(self.checked):03}", "variant_id": variant_id, "pincode": pincode, "updated_at": NOW.isoformat()}
        )
        return {
            "status": "ok",
            "locationPrices": [
                {"variant_id": variant_id, "platform": "blinkit", "match_status": "matched", "price_inr": 349.0, "in_stock": True, "pincode": pincode},
                {"variant_id": variant_id, "platform": "zepto", "match_status": "error", "price_inr": None, "pincode": pincode},
            ],
        }


def run(db, account=None, site=None, count=3, **kwargs):
    account = account or FakeAccount()
    site = site or FakeSite(db, account)
    options = {"live": True, "now": lambda: NOW, "sleep": lambda _s: None, **kwargs}
    return refresh_top_products(db, account, site, slugs(count), PIN, **options), site


# ---- choosing products ----

def test_never_checked_first_then_oldest_and_recent_ones_are_skipped():
    db = make_db(4, checks=[(1, PIN, 50), (2, PIN, 2), (3, PIN, 90)])
    summary, site = run(db, count=4)
    assert site.checked == ["v4", "v3", "v1"]  # v2 was checked 2 hours ago, e.g. by a visitor
    assert summary.failed is None


def test_a_check_at_another_pincode_does_not_count():
    summary, site = run(make_db(1, checks=[(1, "888888", 1)]), count=1)
    assert site.checked == ["v1"]


def test_list_entries_that_cannot_be_checked_are_reported():
    db = make_db(3)
    db.rows["product_variants"][1]["products"]["is_active"] = False
    db.rows["product_variants"][2]["product_id"] = "p1"
    account = FakeAccount()
    site = FakeSite(db, account)
    summary = refresh_top_products(db, account, site, slugs(3) + ["gone"], PIN, live=True, now=lambda: NOW, sleep=lambda _s: None)
    assert site.checked == ["v1"]
    assert [note.split(": ")[1] for note in summary.not_used] == [
        "retired",
        "another pack of this product is already listed",
        "no such pack",
    ]


def test_parse_product_list_ignores_comments_blanks_and_repeats():
    assert parse_product_list("# note\n\npack-1  # Brand\npack-2\npack-1\n") == ["pack-1", "pack-2"]


def test_the_committed_list_is_50_packs():
    text = (Path(__file__).resolve().parents[1] / "data" / "top_refresh_products.txt").read_text(encoding="utf-8")
    assert len(parse_product_list(text)) == 50


# ---- stopping ----

def test_dry_run_only_reads():
    db = make_db(3)
    summary, site = run(db, live=False)
    assert site.woken == 0 and site.checked == []
    assert summary.planned == ["Product 1 (1kg)", "Product 2 (1kg)", "Product 3 (1kg)"]


def test_never_more_than_the_daily_limit_even_when_asked():
    summary, site = run(make_db(20), count=20, limit=50)
    assert len(site.checked) == DAILY_LIMIT
    assert "daily limit" in summary.stopped


def test_a_second_run_the_same_day_adds_nothing():
    db = make_db(20)
    run(db, count=20)
    _, second = run(db, count=20)
    assert second.checked == []


def test_stops_before_using_the_visitors_half():
    # Room for exactly two worst-case products, even though Apify's own figure never moves here.
    account = FakeAccount(used=2.5 - 2.5 * WORST_CASE_USD_PER_PRODUCT)
    summary, site = run(make_db(5), account=account, count=5)
    assert len(site.checked) == 2
    assert "visitors" in summary.stopped and summary.failed is None


def test_unreadable_usage_means_no_run():
    db = make_db(3)
    summary, site = run(db, account=FakeAccount(used=RefreshStopped("Apify usage can't be read")))
    assert site.woken == 0 and site.checked == []
    assert "can't be read" in summary.failed


def test_a_failed_check_ends_the_run_without_a_retry():
    db, account = make_db(3), FakeAccount()
    site = FakeSite(db, account, error=RefreshStopped("the site refused or failed (HTTP 429)"))
    summary, _ = run(db, account=account, site=site)
    assert site.checked == ["v1"]
    assert "429" in summary.failed


def test_stops_when_the_watched_account_shows_no_new_run():
    summary, site = run(make_db(3), account=FakeAccount(new_runs=False))
    assert len(site.checked) == 1
    assert "no new run" in summary.failed


@pytest.mark.parametrize("pincode", ["", "12345", "1234567", "012345", "abcdef"])
def test_bad_pincode_setting_stops_and_is_not_repeated(pincode):
    db, account = make_db(1), FakeAccount()
    site = FakeSite(db, account)
    summary = refresh_top_products(db, account, site, slugs(1), pincode, live=True)
    assert site.checked == [] and summary.failed
    assert not pincode or pincode not in summary.failed


def test_the_pincode_never_reaches_the_output():
    lines = []
    summary, _ = run(make_db(3), progress=lines.append)
    assert "Blinkit ₹349, Zepto no answer" in lines[0]
    assert PIN not in repr(summary) and PIN not in "".join(lines)


# ---- budget ----

def limits(used=0.61, cap=5):
    return {"limits": {"maxMonthlyUsageUsd": cap}, "current": {"monthlyUsageUsd": used}}


def test_budget_is_half_the_free_credit_or_less():
    free = {"id": "FREE", "monthlyUsageCreditsUsd": 5}
    assert budget_from_account(free, limits()) == Budget(0.61, 2.5)
    assert budget_from_account(free, limits(cap=3)).stop_line_usd == 1.5
    assert budget_from_account({**free, "monthlyUsageCreditsUsd": 50}, limits(cap=50)).stop_line_usd == 2.5


@pytest.mark.parametrize(
    "plan, account_limits",
    [
        ({"id": "STARTER", "monthlyUsageCreditsUsd": 5}, limits()),
        (None, limits()),
        ({"id": "FREE"}, limits()),
        ({"id": "FREE", "monthlyUsageCreditsUsd": 5}, None),
        ({"id": "FREE", "monthlyUsageCreditsUsd": 5}, limits(used=None)),
        ({"id": "FREE", "monthlyUsageCreditsUsd": 5}, limits(used=float("nan"))),
        ({"id": "FREE", "monthlyUsageCreditsUsd": 5}, limits(used=-1)),
    ],
)
def test_budget_refuses_unknown_plans_and_figures(plan, account_limits):
    with pytest.raises(RefreshStopped):
        budget_from_account(plan, account_limits)


def test_apify_account_only_reads_and_hides_the_token():
    seen = []

    def handler(request):
        seen.append(request.method)
        return httpx.Response(500)

    account = ApifyAccount("secret-token", client=httpx.Client(transport=httpx.MockTransport(handler)))
    with pytest.raises(RefreshStopped) as stopped:
        account.budget()
    assert seen == ["GET"]
    assert "secret-token" not in str(stopped.value)


# ---- the site ----

@pytest.mark.parametrize(
    "response",
    [
        httpx.Response(429),
        httpx.Response(403),
        httpx.Response(302, headers={"Location": "https://elsewhere.example/"}),
        httpx.Response(200, text="<html>Verify you are human</html>"),
        httpx.Response(200, json={"status": "unconfigured"}),
        httpx.Response(200, json={"status": "ok", "rateLimited": True}),
    ],
)
def test_site_refusals_and_odd_answers_stop_after_one_request(response):
    calls = []

    def handler(request):
        calls.append(request.url.path)
        return response

    site = LiveSite("https://site.example", client=httpx.Client(transport=httpx.MockTransport(handler)))
    with pytest.raises(RefreshStopped) as stopped:
        site.check("v1", PIN)
    assert calls == ["/api/prices/live"]
    assert PIN not in str(stopped.value)


def test_site_origin_needs_https():
    assert site_origin("https://site.example/api/revalidate") == "https://site.example"
    for bad in ("", "http://localhost:3000/api/revalidate", "site.example"):
        with pytest.raises(RefreshStopped):
            site_origin(bad)


# ---- the command ----

def test_live_without_the_switch_does_nothing(monkeypatch, capsys):
    monkeypatch.delenv("TOP_REFRESH_ENABLED", raising=False)
    monkeypatch.setattr(cli, "refresh_top_products", lambda *a, **k: pytest.fail("must not run"))
    assert cli.run_refresh_top_prices("unused.txt", live=True) == 0
    assert "switched off" in capsys.readouterr().out


def test_the_workflow_never_overlaps_and_starts_switched_off():
    text = (Path(__file__).resolve().parents[2] / ".github" / "workflows" / "refresh-top-prices.yml").read_text(encoding="utf-8")
    active = [line.split(" #")[0].rstrip() for line in text.splitlines() if not line.lstrip().startswith("#")]
    at = active.index("concurrency:")
    assert active[at + 1 : at + 3] == ["  group: refresh-top-prices", "  cancel-in-progress: false"]
    assert "        default: false" in active  # a manual run only reads unless "live" is ticked
    # Both the group and the switch must be there; the schedule stays commented out until it is approved.
    assert not any("schedule:" in line or "cron:" in line for line in active)
    assert "          TOP_REFRESH_ENABLED: ${{ vars.TOP_REFRESH_ENABLED }}" in active


def test_missing_settings_are_named_not_shown(monkeypatch, capsys):
    for name in ("SUPABASE_URL", "SUPABASE_SERVICE_KEY", "REVALIDATE_URL", "APIFY_API_TOKEN"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("TOP_REFRESH_PINCODE", PIN)
    assert cli.run_refresh_top_prices("unused.txt") == 1
    out = capsys.readouterr().out
    assert "APIFY_API_TOKEN" in out and PIN not in out
