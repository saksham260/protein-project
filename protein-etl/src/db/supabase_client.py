"""Supabase uploader with offline dry-run support for The Protein Discovery Engine."""

from __future__ import annotations
import json
import os
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from dotenv import load_dotenv
from rich.console import Console

try:
    from src.engine.metrics import compute_all_metrics
    from src.pricing.poller import PRICED_PLATFORMS
    from src.engine.protein_tier import (
        UNKNOWN_TIER, checked_manual_tier, classify_protein_profile, tier_key_for_label,
    )
    from src.engine.red_flags import drop_taurine_flag_without_protein_claim, scan_ingredients_for_red_flags
    from src.models import ProductCreate, slugify
except (ImportError, ModuleNotFoundError):
    from engine.metrics import compute_all_metrics
    from pricing.poller import PRICED_PLATFORMS
    from engine.protein_tier import (
        UNKNOWN_TIER, checked_manual_tier, classify_protein_profile, tier_key_for_label,
    )
    from engine.red_flags import drop_taurine_flag_without_protein_claim, scan_ingredients_for_red_flags
    from models import ProductCreate, slugify

# Load .env if present
load_dotenv(Path(__file__).resolve().parents[2] / "protein-etl" / ".env")
load_dotenv(Path(__file__).resolve().parents[2] / ".env")

console = Console()
EXPORTS_DIR = Path(__file__).resolve().parent.parent.parent / "data" / "dry_run_exports"


class SupabaseUploader:
    """Handles product upload to Supabase or offline local export."""

    def __init__(self, dry_run: bool = False):
        self.supabase_url = os.getenv("SUPABASE_URL", "").strip()
        self.supabase_key = os.getenv("SUPABASE_SERVICE_KEY", "").strip()

        # If credentials are missing or dry_run is requested, fallback to offline dry-run
        if dry_run or not self.supabase_url or not self.supabase_key:
            self.dry_run = True
            self.client = None
        else:
            self.dry_run = False
            from supabase import create_client
            self.client = create_client(self.supabase_url, self.supabase_key)
            self._require_migrations()

    def _require_migrations(self) -> None:
        """Stop before writing anything if the database is behind. Dropping fields silently loses data."""
        required = (
            ("product_variants", "is_combo,is_available", "008_variant_flags_breakfast.sql"),
            ("products", "is_vegan", "010_vegan_cookies.sql"),
        )
        for table, columns, migration in required:
            try:
                self.client.table(table).select(columns).limit(1).execute()
            except Exception as exc:
                raise RuntimeError(
                    f"Database is missing {table}.{columns}. Run supabase/migrations/{migration} first."
                ) from exc

    def process_and_enrich_product(self, product: ProductCreate) -> ProductCreate:
        """Enrich all product variants with computed metrics, red flags, and protein tiers."""
        for variant in product.variants:
            # 1. Computed Metrics
            variant.computed_metrics = compute_all_metrics(
                mrp_inr=variant.mrp_inr,
                nutrition=variant.nutrition,
                net_weight_g=variant.net_weight_g,
                serving_size_g=variant.serving_size_g,
                platform_prices=[
                    link.platform_price_inr for link in variant.redirect_links if link.platform in PRICED_PLATFORMS
                ],
                ingredients=variant.ingredient_list,
            )

            # 2. Red-Flag Scanning
            variant.red_flags = drop_taurine_flag_without_protein_claim(
                scan_ingredients_for_red_flags(variant.ingredient_list),
                product.category_slug,
                variant.nutrition.protein_g,
            )

            # 3. Protein Tier Profile
            computed_profile = classify_protein_profile(
                ingredients=variant.ingredient_list,
                red_flags=variant.red_flags,
            )
            if (
                not variant.ingredient_list
                and variant.protein_profile is not None
                and variant.protein_profile.protein_tier
                not in (None, "", UNKNOWN_TIER)
            ):
                # No ingredient deck: keep the hand-entered tier, but only as far as its source supports it.
                profile = variant.protein_profile
                checked = checked_manual_tier(
                    tier_key_for_label(profile.protein_tier), profile.primary_protein_source
                )
                profile.protein_tier = checked or UNKNOWN_TIER
            else:
                variant.protein_profile = computed_profile

        return product

    def upsert_product(self, product: ProductCreate) -> dict[str, Any]:
        """Upload product or export locally in dry-run mode."""
        # Ensure all metrics and flags are computed
        product = self.process_and_enrich_product(product)

        if self.dry_run:
            return self._dry_run_export(product)
        else:
            return self._live_upsert(product)

    def upsert_product_variant(self, product: ProductCreate) -> dict[str, Any]:
        """Alias for upsert_product to match spec."""
        return self.upsert_product(product)

    def _dry_run_export(self, product: ProductCreate) -> dict[str, Any]:
        """Validate and write enriched product payload to disk without live database."""
        EXPORTS_DIR.mkdir(parents=True, exist_ok=True)
        export_file = EXPORTS_DIR / f"{product.slug}.json"

        payload = product.model_dump(mode="json")
        with open(export_file, "w", encoding="utf-8") as f:
            json.dump(payload, f, indent=2)

        mock_product_id = str(uuid.uuid4())
        mock_variant_ids = [str(uuid.uuid4()) for _ in product.variants]

        return {
            "mode": "dry-run",
            "export_file": str(export_file),
            "brand_slug": slugify(product.brand_name),
            "product_id": mock_product_id,
            "variant_ids": mock_variant_ids,
            "variants_count": len(product.variants),
            "status": "success",
        }

    def _live_upsert(self, product: ProductCreate) -> dict[str, Any]:
        """Upsert product and variants to live Supabase PostgreSQL."""
        if not self.client:
            raise RuntimeError("Supabase client is not initialized.")

        brand_slug = slugify(product.brand_name)

        # 1. Upsert Brand
        brand_res = self.client.table("brands").upsert(
            {
                "name": product.brand_name,
                "slug": brand_slug,
            },
            on_conflict="slug",
        ).execute()
        brand_id = brand_res.data[0]["id"]

        # 2. Get Category ID
        cat_res = self.client.table("categories").select("id").eq(
            "slug", product.category_slug
        ).execute()
        if not cat_res.data:
            # Create category if not existing
            cat_insert = self.client.table("categories").insert({
                "name": product.category_slug.replace("-", " ").title(),
                "slug": product.category_slug,
            }).execute()
            category_id = cat_insert.data[0]["id"]
        else:
            category_id = cat_res.data[0]["id"]

        # 3. Upsert Product
        prod_payload = {
            "brand_id": brand_id,
            "category_id": category_id,
            "name": product.name,
            "slug": product.slug,
            "description": product.description,
            "image_url": product.image_url,
            "is_active": True,
            "is_vegan": getattr(product, "is_vegan", False),
        }

        prod_res = self.client.table("products").upsert(
            prod_payload,
            on_conflict="slug",
        ).execute()
        product_id = prod_res.data[0]["id"]

        uploaded_variant_ids = []
        now_iso = datetime.now(timezone.utc).isoformat()

        # 4. Upsert Variants
        for variant in product.variants:
            v_metrics = variant.computed_metrics
            v_profile = variant.protein_profile

            v_slug = (
                variant.slug
                if variant.slug and variant.slug.startswith(f"{product.slug}-")
                else f"{product.slug}-{variant.slug}"
            )
            var_payload = {
                "product_id": product_id,
                "variant_name": variant.variant_name,
                "slug": v_slug,
                "sku": variant.sku,
                "barcode_ean": variant.barcode_ean,
                "mrp_inr": variant.mrp_inr,
                "net_weight_g": variant.net_weight_g,
                "serving_size_g": variant.serving_size_g,
                "servings_per_pack": variant.servings_per_pack,
                "serving_size_label": variant.serving_size_label,
                "calories_kcal": variant.nutrition.calories_kcal,
                "protein_g": variant.nutrition.protein_g,
                "total_fat_g": variant.nutrition.total_fat_g,
                "saturated_fat_g": variant.nutrition.saturated_fat_g,
                "trans_fat_g": variant.nutrition.trans_fat_g,
                "cholesterol_mg": variant.nutrition.cholesterol_mg,
                "total_carbs_g": variant.nutrition.total_carbs_g,
                "dietary_fiber_g": variant.nutrition.dietary_fiber_g,
                "total_sugars_g": variant.nutrition.total_sugars_g,
                "added_sugars_g": variant.nutrition.added_sugars_g,
                "sodium_mg": variant.nutrition.sodium_mg,
                "non_glycemic_polyols_g": variant.nutrition.non_glycemic_polyols_g,
                "additional_nutrients": variant.nutrition.additional_nutrients,
                "ingredient_list": variant.ingredient_list,
                "ingredient_deck_raw": variant.ingredient_deck_raw,
                "allergens": variant.allergens,
                "dietary_tags": variant.dietary_tags,
                "primary_protein_source": v_profile.primary_protein_source if v_profile else None,
                "protein_tier": v_profile.protein_tier if v_profile else None,
                "has_added_free_form_aminos": v_profile.has_added_free_form_aminos if v_profile else False,
                "cost_per_g_protein": v_metrics.cost_per_g_protein if v_metrics else None,
                "best_price_inr": v_metrics.best_price_inr if v_metrics else None,
                "best_cost_per_g_protein": v_metrics.best_cost_per_g_protein if v_metrics else None,
                "protein_density_pct": v_metrics.protein_density_pct if v_metrics else None,
                "true_net_carbs_g": v_metrics.true_net_carbs_g if v_metrics else None,
                "image_url": variant.image_url,
                "is_active": True,
                "last_verified_at": now_iso,
                "is_combo": variant.is_combo,
                "is_available": variant.is_available,
            }

            var_res = self.client.table("product_variants").upsert(
                var_payload,
                on_conflict="slug",
            ).execute()
            variant_id = var_res.data[0]["id"]
            uploaded_variant_ids.append(variant_id)

            # 5. Insert Red Flags
            self.client.table("variant_red_flags").delete().eq("variant_id", variant_id).execute()
            if variant.red_flags:
                flag_rows = [
                    {
                        "variant_id": variant_id,
                        "flag_type": f.flag_type,
                        "flag_severity": f.flag_severity,
                        "flag_label": f.flag_label,
                        "flag_description": f.flag_description,
                        "matched_ingredient": f.matched_ingredient,
                        "ins_number": f.ins_number,
                    }
                    for f in variant.red_flags
                ]
                self.client.table("variant_red_flags").insert(flag_rows).execute()

            # 6. Upsert Redirect Links (one per platform), then drop platforms no longer listed
            links_table = self.client.table("redirect_links")
            platforms = [link.platform for link in variant.redirect_links]
            if variant.redirect_links:
                links_table.upsert(
                    [
                        {
                            "variant_id": variant_id,
                            "platform": link.platform,
                            "url": link.url,
                            "platform_price_inr": link.platform_price_inr,
                            # Only the pollers know when a price was really checked. An upload
                            # re-sends old scraped prices, so it must not stamp them "checked now".
                            "price_last_checked": (
                                link.price_checked_at if link.platform_price_inr is not None else None
                            ),
                        }
                        for link in variant.redirect_links
                    ],
                    on_conflict="variant_id,platform",
                ).execute()
                links_table.delete().eq("variant_id", variant_id).not_.in_("platform", platforms).execute()
            else:
                links_table.delete().eq("variant_id", variant_id).execute()

        return {
            "mode": "live",
            "product_id": product_id,
            "variant_ids": uploaded_variant_ids,
            "variants_count": len(uploaded_variant_ids),
            "status": "success",
        }
