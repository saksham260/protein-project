-- ==============================================================================
-- 017_location_prices.sql: Hyperlocal quick-commerce prices keyed by 6-digit pincode
--   * location_prices stores live dark-store prices + stock for Blinkit, Zepto & Instamart
--     scoped to the viewer's exact 6-digit pincode.
--   * refresh_locked_until prevents concurrent page opens from firing duplicate paid API calls
--     for the same (variant_id, platform, pincode).
-- Safe to run more than once; compatible with supabase/apply_migration.sh.
-- ==============================================================================

-- PREVIEW 1: check whether location_prices already exists
-- SELECT to_regclass('public.location_prices') AS existing_location_prices_table;

CREATE TABLE IF NOT EXISTS location_prices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
    platform TEXT NOT NULL CHECK (platform IN ('blinkit', 'zepto', 'instamart')),
    pincode TEXT NOT NULL CHECK (pincode ~ '^[1-9][0-9]{5}$'),
    price_inr NUMERIC(10, 2) CHECK (price_inr IS NULL OR price_inr > 0),
    mrp_inr NUMERIC(10, 2) CHECK (mrp_inr IS NULL OR mrp_inr > 0),
    in_stock BOOLEAN,
    delivery_eta TEXT,
    deep_link_url TEXT,
    external_id TEXT,
    source TEXT NOT NULL DEFAULT 'apify',
    price_last_checked TIMESTAMPTZ,
    refresh_locked_until TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_location_prices_variant_platform_pincode UNIQUE (variant_id, platform, pincode)
);

CREATE INDEX IF NOT EXISTS idx_location_prices_pincode_variant
    ON location_prices (pincode, variant_id);

CREATE INDEX IF NOT EXISTS idx_location_prices_variant_pincode
    ON location_prices (variant_id, pincode);

DROP TRIGGER IF EXISTS update_location_prices_updated_at ON location_prices;
CREATE TRIGGER update_location_prices_updated_at
BEFORE UPDATE ON location_prices
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE location_prices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read on location_prices" ON location_prices;
CREATE POLICY "Allow public read on location_prices"
    ON location_prices FOR SELECT
    USING (true);

DROP POLICY IF EXISTS "Allow service_role full access on location_prices" ON location_prices;
CREATE POLICY "Allow service_role full access on location_prices"
    ON location_prices FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

GRANT SELECT ON location_prices TO anon, authenticated;
GRANT ALL ON location_prices TO service_role;
