-- ==============================================================================
-- 018_location_prices_match_status.sql: Remember what a live price lookup found
--   * match_status says how the last lookup for (variant, store, pincode) ended:
--       'matched'  : the store listed this exact variant (price_inr / in_stock were updated)
--       'not_sold' : the store answered, but none of its listings is this variant
--       'error'    : the store did not answer (provider outage); nothing else was changed
--     NULL means the row was written before this migration.
--   * last_matched_at is when the store last listed this exact variant.
--   A miss or an error no longer erases the last known price; /api/prices/live uses
--   match_status + updated_at to decide when to retry.
-- Adds two nullable columns only: no existing data is changed.
-- Safe to run more than once; compatible with supabase/apply_migration.sh.
-- ==============================================================================

-- PREVIEW 1: check whether the columns already exist
-- SELECT column_name FROM information_schema.columns
--  WHERE table_name = 'location_prices' AND column_name IN ('match_status', 'last_matched_at');

ALTER TABLE location_prices
    ADD COLUMN IF NOT EXISTS match_status TEXT,
    ADD COLUMN IF NOT EXISTS last_matched_at TIMESTAMPTZ;

ALTER TABLE location_prices
    DROP CONSTRAINT IF EXISTS location_prices_match_status_check;
ALTER TABLE location_prices
    ADD CONSTRAINT location_prices_match_status_check
    CHECK (match_status IS NULL OR match_status IN ('matched', 'not_sold', 'error'));
