-- ==============================================================================
-- 019_flipkart_minutes_platform.sql: Allow Flipkart Minutes as a dark store
--   Adds 'flipkart_minutes' to the allowed platform values of the tables the live
--   price feature writes for a dark store:
--     * location_prices      (pincode-level price per store)
--     * price_history        (price changes)
--     * availability_reports (shopper "was it available?" answers)
--     * outbound_clicks      (store button clicks)
--     * user_activity        (signed-in purchase clicks)
--   redirect_links is not changed: Flipkart Minutes has no saved store links.
--   Only CHECK constraints change: no rows are added, changed or deleted.
--   Until this runs, /api/prices/live skips Flipkart Minutes without spending credit.
--   A table that does not exist in this database (e.g. outbound_clicks when 014 was
--   not applied) is skipped. Everything runs in one DO block, so it applies fully or not at all.
-- Safe to run more than once; compatible with supabase/apply_migration.sh.
-- ==============================================================================

-- PREVIEW: the platform CHECK constraints this migration replaces
-- SELECT conrelid::regclass AS table_name, conname, pg_get_constraintdef(oid)
--   FROM pg_constraint
--  WHERE contype = 'c'
--    AND conrelid::regclass::text IN ('location_prices', 'price_history', 'availability_reports',
--                                     'outbound_clicks', 'user_activity')
--    AND pg_get_constraintdef(oid) ILIKE '%platform%';

-- Drop the existing platform CHECK constraints (whatever they are named), then add them
-- back with flipkart_minutes allowed. Tables missing from this database are skipped.
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT conrelid::regclass AS table_name, conname
          FROM pg_constraint
         WHERE contype = 'c'
           AND conrelid::regclass::text IN ('location_prices', 'price_history', 'availability_reports',
                                            'outbound_clicks', 'user_activity')
           AND pg_get_constraintdef(oid) ILIKE '%platform%'
    LOOP
        EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.table_name, r.conname);
    END LOOP;

    IF to_regclass('public.location_prices') IS NOT NULL THEN
        ALTER TABLE location_prices
            ADD CONSTRAINT location_prices_platform_check
            CHECK (platform IN ('blinkit', 'zepto', 'instamart', 'flipkart_minutes'));
    END IF;

    IF to_regclass('public.price_history') IS NOT NULL THEN
        ALTER TABLE price_history
            ADD CONSTRAINT price_history_platform_check
            CHECK (platform IN ('amazon', 'blinkit', 'zepto', 'instamart', 'flipkart_minutes', 'd2c'));
    END IF;

    IF to_regclass('public.availability_reports') IS NOT NULL THEN
        ALTER TABLE availability_reports
            ADD CONSTRAINT availability_reports_platform_check
            CHECK (platform IN ('blinkit', 'zepto', 'instamart', 'flipkart_minutes'));
    END IF;

    IF to_regclass('public.outbound_clicks') IS NOT NULL THEN
        ALTER TABLE outbound_clicks
            ADD CONSTRAINT outbound_clicks_platform_check
            CHECK (platform IN ('amazon', 'blinkit', 'zepto', 'instamart', 'flipkart_minutes', 'd2c'));
    END IF;

    -- user_activity.platform is nullable (non-purchase events have no store)
    IF to_regclass('public.user_activity') IS NOT NULL THEN
        ALTER TABLE user_activity
            ADD CONSTRAINT user_activity_platform_check
            CHECK (platform IS NULL OR platform IN ('amazon', 'blinkit', 'zepto', 'instamart', 'flipkart_minutes', 'd2c'));
    END IF;
END $$;

-- VERIFY (run after): every table above should list one constraint that includes flipkart_minutes
-- SELECT conrelid::regclass AS table_name, conname, pg_get_constraintdef(oid)
--   FROM pg_constraint
--  WHERE contype = 'c' AND pg_get_constraintdef(oid) ILIKE '%platform%'
--  ORDER BY 1;
