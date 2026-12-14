"""Retire products from the live site safely: by slug, reversibly, with a backup.

Replaces the old batch scripts that hard-deleted products from lists that were never committed.

    python scripts/retire_products.py data/retirements/2026-11-xx-duplicates.json            # dry run
    python scripts/retire_products.py data/retirements/2026-11-xx-duplicates.json --apply    # live

The list file is a JSON array of {"slug": ..., "reason": ..., "kept_instead": optional slug}.
To hide only some variants of a product that stays live (e.g. variants left behind after a merge or
the 12-variant cap), add "variant_slugs": [...]: those product_variants rows are hidden and the
product itself is left as it is.
Commit it with the change so every removal can be traced.

What --apply does:
  1. Saves the full product, variant, red-flag and link rows to data/retirements/backups/.
  2. Sets is_active = false on the product and its variants (or only on the listed variant_slugs).
     Nothing is deleted, so a product can be brought back with:
     update products set is_active = true where slug = '...';
     and a variant with:  update product_variants set is_active = true where slug = '...';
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
BACKUP_DIR = ETL / "data" / "retirements" / "backups"
REASON_MIN_LEN = 10


def load_retirements(path: Path) -> list[dict]:
    """Read and validate the retirement list. Every entry needs a slug and a real reason."""
    entries = json.loads(path.read_text(encoding="utf-8"))
    problems = []
    seen = set()
    for i, e in enumerate(entries):
        slug, reason = e.get("slug"), (e.get("reason") or "").strip()
        if not slug:
            problems.append(f"entry {i}: no slug")
        elif slug in seen:
            problems.append(f"{slug}: listed twice")
        seen.add(slug)
        if len(reason) < REASON_MIN_LEN:
            problems.append(f"{slug}: give a reason (duplicate of X / product does not exist / ...)")
        if e.get("kept_instead") == slug:
            problems.append(f"{slug}: kept_instead points at itself")
        variant_slugs = e.get("variant_slugs")
        if variant_slugs is not None:
            if not isinstance(variant_slugs, list) or not variant_slugs or not all(isinstance(v, str) and v for v in variant_slugs):
                problems.append(f"{slug}: variant_slugs must be a non-empty list of variant slugs")
            elif e.get("kept_instead"):
                problems.append(f"{slug}: kept_instead is for whole products, not variant_slugs")
    if problems:
        raise SystemExit("Retirement list rejected:\n  " + "\n  ".join(problems))
    return entries


def snapshot(client, slug: str) -> dict | None:
    rows = client.table("products").select("*").eq("slug", slug).execute().data
    if not rows:
        return None
    product = rows[0]
    variants = client.table("product_variants").select("*").eq("product_id", product["id"]).execute().data
    ids = [v["id"] for v in variants]
    links = client.table("redirect_links").select("*").in_("variant_id", ids).execute().data if ids else []
    flags = client.table("variant_red_flags").select("*").in_("variant_id", ids).execute().data if ids else []
    return {"product": product, "variants": variants, "redirect_links": links, "variant_red_flags": flags}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("list_file", type=Path)
    parser.add_argument("--apply", action="store_true", help="Write to live Supabase (default is a dry run)")
    args = parser.parse_args()

    entries = load_retirements(args.list_file)
    kept = {e["kept_instead"] for e in entries if e.get("kept_instead")}
    retiring = {e["slug"] for e in entries if not e.get("variant_slugs")}
    if kept & retiring:
        raise SystemExit(f"These are both retired and named as the product kept instead: {sorted(kept & retiring)}")

    load_dotenv(ETL / ".env")
    from supabase import create_client  # imported late so the validation above works offline

    client = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_KEY"])

    for slug in sorted(kept):
        alive = client.table("products").select("id").eq("slug", slug).eq("is_active", True).execute().data
        if not alive:
            raise SystemExit(f"'{slug}' is named as the product kept instead, but it is not live. Stopping.")

    snapshots = {}
    variant_ids: dict[str, list[str]] = {}
    for e in entries:
        snap = snapshot(client, e["slug"])
        wanted = e.get("variant_slugs")
        if not wanted:
            print(f"{'RETIRE' if snap else 'NOT LIVE'}  {e['slug']}  ({e['reason']})")
            if snap:
                snapshots[e["slug"]] = snap
            continue
        if not snap:
            raise SystemExit(f"'{e['slug']}' is not live, so its variants cannot be hidden. Stopping.")
        by_slug = {v["slug"]: v for v in snap["variants"]}
        missing = [v for v in wanted if v not in by_slug]
        if missing:
            raise SystemExit(f"'{e['slug']}' has no variants {missing}. Stopping.")
        if all(v in wanted or not by_slug[v]["is_active"] for v in by_slug):
            raise SystemExit(f"'{e['slug']}': this would hide every active variant; retire the product instead. Stopping.")
        for v in wanted:
            print(f"HIDE VARIANT  {v}  of {e['slug']}  ({e['reason']})")
        snapshots[e["slug"]] = snap
        variant_ids[e["slug"]] = [by_slug[v]["id"] for v in wanted]

    if not args.apply:
        print(f"\nDry run: {len(snapshots) - len(variant_ids)} live products and "
              f"{sum(len(v) for v in variant_ids.values())} variants would be hidden. Re-run with --apply.")
        return

    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    backup = BACKUP_DIR / f"{stamp}-{args.list_file.stem}.json"
    backup.write_text(json.dumps({"list": entries, "rows": snapshots}, indent=2, default=str), encoding="utf-8")
    print(f"Backup written: {backup}")

    for slug, snap in snapshots.items():
        if slug in variant_ids:
            client.table("product_variants").update({"is_active": False}).in_("id", variant_ids[slug]).execute()
            continue
        client.table("product_variants").update({"is_active": False}).eq("product_id", snap["product"]["id"]).execute()
        client.table("products").update({"is_active": False}).eq("id", snap["product"]["id"]).execute()
    print(f"Hidden {len(snapshots) - len(variant_ids)} products and {sum(len(v) for v in variant_ids.values())} variants. "
          f"Commit {args.list_file} and the backup with this change.")


if __name__ == "__main__":
    if sys.platform == "win32":
        sys.stdout.reconfigure(encoding="utf-8")
    main()
