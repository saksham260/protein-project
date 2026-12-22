"""Correct brand-store links and prices one pack at a time, with a backup and a dry run.

    python scripts/apply_price_fixes.py data/price_fixes/2026-12-22-brand-links.json                 # dry run
    python scripts/apply_price_fixes.py data/price_fixes/2026-12-22-brand-links.json --apply-live    # live database
    python scripts/apply_price_fixes.py data/price_fixes/2026-12-22-brand-links.json --apply-source  # local source files

A correction has to be made in both places. The live step fixes the site now. The source step stops a later
re-seed from putting the old link and price back; run scripts/build_demo_catalog.py after it.

Each entry names a variant slug, the values expected now ("expect") and the new ones ("set").
Everything is checked first: if any row no longer holds the expected values, nothing is written.
An entry whose "source" has a "shared_link" reason keeps its store_snapshot.json link, because other packs use it too.
An entry with a "hold" reason is listed but never applied; remove "hold" once it is confirmed.
"""

from __future__ import annotations
import argparse
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path
from dotenv import load_dotenv

ETL = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ETL))
from src.engine.metrics import calculate_cost_per_g_protein, calculate_protein_per_pack  # noqa: E402
from src.pricing.poller import recompute_best_prices, write_price  # noqa: E402

CATALOG = ETL / "data" / "demo_catalog"
BACKUP_DIR = ETL / "data" / "price_fixes" / "backups"


def load_live_rows(db, entries: list[dict]) -> tuple[list[dict], list[str]]:
    """The live variant and D2C link of each entry, plus every difference from what the entry expects."""
    rows, problems = [], []
    for e in entries:
        slug, expect = e["variant_slug"], e["expect"]
        variants = db.table("product_variants").select("*").eq("slug", slug).execute().data
        links = (
            db.table("redirect_links").select("*").eq("variant_id", variants[0]["id"]).eq("platform", "d2c").execute().data
            if variants else []
        )
        if len(variants) != 1 or len(links) != 1:
            problems.append(f"{slug}: {len(variants)} variant(s) and {len(links)} brand-store link(s), expected 1 of each")
            continue
        now = {"url": links[0]["url"], "price": links[0]["platform_price_inr"], "mrp": variants[0]["mrp_inr"]}
        problems += [f"{slug}: {k} is {now[k]}, expected {expect[k]}" for k in now if now[k] != expect[k]]
        rows.append({"variant": variants[0], "d2c_link": links[0]})
    return rows, problems


def apply_live(db, entries: list[dict], rows: list[dict]) -> None:
    """Write each correction the way the price poller does, then recompute the best price."""
    for e, row in zip(entries, rows):
        new, variant = e["set"], row["variant"]
        write_price(
            db, row["d2c_link"], "d2c", new["price"], new["in_stock"], e["read_at"],
            extra={"url": new["url"], "external_id": new["external_id"]},
        )
        per_pack = calculate_protein_per_pack(variant["protein_g"], variant["net_weight_g"], variant["serving_size_g"])
        db.table("product_variants").update(
            {"mrp_inr": new["mrp"], "cost_per_g_protein": calculate_cost_per_g_protein(new["mrp"], per_pack)}
        ).eq("id", variant["id"]).execute()
    recompute_best_prices(db, [row["variant"]["id"] for row in rows])


def edit_source(entries: list[dict]) -> tuple[dict[Path, str], list[str]]:
    """New text for each source file, and a line per change. Raises if a record is not as expected."""
    paths = {name: CATALOG / name for name in ("manual_entries.jsonl", "readings.jsonl", "store_snapshot.json")}
    texts = {name: path.read_bytes().decode("utf-8") for name, path in paths.items()}
    changes: list[str] = []

    def replace_once(name: str, old: str, new: str, what: str) -> None:
        if texts[name].count(old) != 1:
            raise SystemExit(f"{name}: {what} found {texts[name].count(old)} times, expected once. Nothing written.")
        if old != new:
            texts[name] = texts[name].replace(old, new)
            changes.append(f"{name}: {what}")

    def edit_line(name: str, key: str, value, edit, what: str) -> None:
        for line in texts[name].splitlines():
            if not line.strip() or line.startswith("#") or json.loads(line).get(key) != value:
                continue
            record = json.loads(line)
            separators = next(
                (s for s in ((", ", ": "), (",", ":")) if json.dumps(record, ensure_ascii=False, separators=s) == line), None
            )
            if separators is None:
                raise SystemExit(f"{name}: {what} is formatted in a way this script cannot keep. Nothing written.")
            edit(record)
            return replace_once(name, line, json.dumps(record, ensure_ascii=False, separators=separators), what)
        raise SystemExit(f"{name}: {what} not found. Nothing written.")

    snapshot_urls: dict[str, str] = {}
    for e in entries:
        source, expect, new = e["source"], e["expect"], e["set"]
        if "manual_handle" in source:
            def edit(record: dict) -> None:
                variant = record["variants"][source.get("variant_index", 0)]
                if (record["url"], variant["price"], variant["mrp"]) != (expect["url"], expect["price"], expect["mrp"]):
                    raise SystemExit(f"manual_entries.jsonl: {source['manual_handle']} is not as expected. Nothing written.")
                record["url"] = new["url"]
                variant.update(price=new["price"], mrp=new["mrp"], compare_at_price=new["mrp"])
            edit_line("manual_entries.jsonl", "handle", source["manual_handle"], edit, source["manual_handle"])
        else:
            def edit(record: dict) -> None:
                before = source.get("expect_price", expect["price"]), source.get("expect_mrp", expect["mrp"])
                if (record["price"], record["mrp"]) != before:
                    raise SystemExit(f"readings.jsonl: reading {source['reading']} is not as expected. Nothing written.")
                record.update(price=new["price"], mrp=new["mrp"])
                if "variant_index" in source:
                    record["v"] = source["variant_index"]
            edit_line("readings.jsonl", "i", source["reading"], edit, f"reading {source['reading']} price and MRP")
            if source.get("shared_link"):
                changes.append(f"store_snapshot.json: link NOT changed for {e['variant_slug']}: {source['shared_link']}")
            elif new["url"] != expect["url"]:
                snapshot_urls[expect["url"]] = new["url"]  # one link per product page, shared by its packs
    for old, new_url in snapshot_urls.items():
        replace_once("store_snapshot.json", f'"url": "{old}"', f'"url": "{new_url}"', f"link {old}")
    return {paths[name]: text for name, text in texts.items()}, changes


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("list_file", type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--apply-live", action="store_true", help="Write to the live database (default is a dry run)")
    mode.add_argument("--apply-source", action="store_true", help="Write to the local source files (default is a dry run)")
    parser.add_argument("--backup-dir", type=Path, default=BACKUP_DIR, help="Where --apply-live saves the old rows")
    args = parser.parse_args()

    everything = json.loads(args.list_file.read_text(encoding="utf-8"))
    entries = [e for e in everything if not e.get("hold")]
    for e in everything:
        old, new = e["expect"], e["set"]
        print(f"{'HOLD ' if e.get('hold') else 'FIX  '} {e['variant_slug']}\n        price {old['price']} -> {new['price']}, "
              f"MRP {old['mrp']} -> {new['mrp']}, in stock: {new['in_stock']}, read {e['read_at']}")
        if old["url"] != new["url"]:
            print(f"        link {old['url']}\n          -> {new['url']}")
        if e.get("hold"):
            print(f"        on hold: {e['hold']}")

    texts, changes = edit_source(entries)
    if args.apply_source:
        for path, text in texts.items():
            path.write_bytes(text.encode("utf-8"))
        print(f"\nSource files changed ({len(changes)} edits). Now run scripts/build_demo_catalog.py.")
        return

    load_dotenv(ETL / ".env")
    from supabase import create_client  # imported late so the source step works offline

    db = create_client(os.environ["SUPABASE_URL"].strip(), os.environ["SUPABASE_SERVICE_KEY"].strip())
    rows, problems = load_live_rows(db, entries)
    if problems:
        raise SystemExit("The live database is not as expected. Nothing written:\n  " + "\n  ".join(problems))
    if not args.apply_live:
        print(f"\nDry run: {len(rows)} packs would change live, {len(everything) - len(entries)} on hold. Nothing written.")
        print("Source edits that --apply-source would make:\n  " + "\n  ".join(changes))
        return

    args.backup_dir.mkdir(parents=True, exist_ok=True)
    backup = args.backup_dir / f"{datetime.now(timezone.utc):%Y%m%dT%H%M%SZ}-{args.list_file.stem}.json"
    backup.write_text(json.dumps(rows, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\nBackup written: {backup}")
    apply_live(db, entries, rows)
    print(f"Changed {len(rows)} packs. To undo, write the backup's rows back.")


if __name__ == "__main__":
    if sys.platform == "win32":
        sys.stdout.reconfigure(encoding="utf-8")
    main()
