-- ==============================================================================
-- setup_all.sql: The Complete Protein Discovery Engine Database Setup
-- Combines migrations 001 through 019 in exact dependency order.
--
-- Instructions for Supabase SQL Editor:
-- 1. Open your Supabase Dashboard -> SQL Editor -> New query.
-- 2. Paste the ENTIRE contents of this file.
-- 3. Click "Run" (or Ctrl + Enter).
-- 4. If prompted with a warning about destructive operations (due to cleanup deletes/drops),
--    click "Run this query".
-- ==============================================================================

-- ##############################################################################
-- SECTION 1: 001_schema.sql (Core Database Schema)
-- ##############################################################################

-- Enable UUID extension if not already available
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Function to handle automated updated_at timestamp refreshes
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ------------------------------------------------------------------------------
-- 1.1 BRANDS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS brands (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    logo_url TEXT,
    website_url TEXT,
    description TEXT,
    is_verified BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 1.2 CATEGORIES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    description TEXT,
    icon TEXT,
    display_order INT NOT NULL DEFAULT 0
);

-- ------------------------------------------------------------------------------
-- 1.3 PRODUCTS (Parent Products)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    brand_id UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
    category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    description TEXT,
    image_url TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE TRIGGER update_products_updated_at
BEFORE UPDATE ON products
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- ------------------------------------------------------------------------------
-- 1.4 PRODUCT_VARIANTS (Atomic Unit of Truth)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS product_variants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    variant_name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    sku TEXT,
    barcode_ean TEXT,
    mrp_inr NUMERIC(10, 2) NOT NULL,
    net_weight_g NUMERIC(10, 2) NOT NULL,
    serving_size_g NUMERIC(10, 2) NOT NULL,
    servings_per_pack INT NOT NULL DEFAULT 1,
    serving_size_label TEXT,
    calories_kcal NUMERIC(10, 2) NOT NULL,
    protein_g NUMERIC(10, 2) NOT NULL,
    total_fat_g NUMERIC(10, 2) NOT NULL,
    saturated_fat_g NUMERIC(10, 2) NOT NULL DEFAULT 0,
    trans_fat_g NUMERIC(10, 2) NOT NULL DEFAULT 0,
    cholesterol_mg NUMERIC(10, 2) NOT NULL DEFAULT 0,
    total_carbs_g NUMERIC(10, 2) NOT NULL,
    dietary_fiber_g NUMERIC(10, 2) NOT NULL DEFAULT 0,
    total_sugars_g NUMERIC(10, 2) NOT NULL DEFAULT 0,
    added_sugars_g NUMERIC(10, 2) NOT NULL DEFAULT 0,
    sodium_mg NUMERIC(10, 2) NOT NULL DEFAULT 0,
    additional_nutrients JSONB NOT NULL DEFAULT '{}'::jsonb,
    ingredient_list TEXT[] NOT NULL DEFAULT '{}',
    ingredient_deck_raw JSONB NOT NULL DEFAULT '[]'::jsonb,
    allergens TEXT[] NOT NULL DEFAULT '{}',
    dietary_tags TEXT[] NOT NULL DEFAULT '{}',
    primary_protein_source TEXT,
    protein_tier TEXT,
    has_added_free_form_aminos BOOLEAN NOT NULL DEFAULT false,
    cost_per_g_protein NUMERIC(10, 2),
    protein_density_pct NUMERIC(5, 2),
    true_net_carbs_g NUMERIC(10, 2),
    image_url TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    last_verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE TRIGGER update_product_variants_updated_at
BEFORE UPDATE ON product_variants
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- ------------------------------------------------------------------------------
-- 1.5 VARIANT_RED_FLAGS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS variant_red_flags (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
    flag_type TEXT NOT NULL,
    flag_severity TEXT NOT NULL CHECK (flag_severity IN ('high', 'amber', 'info')),
    flag_label TEXT NOT NULL,
    flag_description TEXT NOT NULL,
    matched_ingredient TEXT,
    ins_number TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 1.6 REDIRECT_LINKS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS redirect_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
    platform TEXT NOT NULL CHECK (platform IN ('amazon', 'blinkit', 'zepto', 'instamart', 'd2c')),
    url TEXT NOT NULL,
    platform_price_inr NUMERIC(10, 2),
    price_last_checked TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 1.7 USERS (Mirrors Supabase Auth auth.users)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT,
    display_name TEXT,
    avatar_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 1.8 USER_PREFERENCES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    daily_protein_target_g NUMERIC(10, 2),
    body_weight_kg NUMERIC(10, 2),
    dietary_restrictions TEXT[] NOT NULL DEFAULT '{}',
    allergens TEXT[] NOT NULL DEFAULT '{}',
    avoided_ingredients TEXT[] NOT NULL DEFAULT '{}',
    preferred_protein_tier TEXT,
    max_budget_per_g NUMERIC(10, 2),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE TRIGGER update_user_preferences_updated_at
BEFORE UPDATE ON user_preferences
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- ------------------------------------------------------------------------------
-- 1.9 USER_FAVORITES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_favorites (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, variant_id)
);


-- ##############################################################################
-- SECTION 2: 002_rls.sql (Row-Level Security Policies & Auth Sync)
-- ##############################################################################

ALTER TABLE brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE variant_red_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE redirect_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_favorites ENABLE ROW LEVEL SECURITY;

-- 2.1 CATALOG TABLES: Public Read (Anon + Authenticated), Write via Service Role
DROP POLICY IF EXISTS "Allow public read on brands" ON brands;
CREATE POLICY "Allow public read on brands"
    ON brands FOR SELECT
    USING (true);

DROP POLICY IF EXISTS "Allow service_role full access on brands" ON brands;
CREATE POLICY "Allow service_role full access on brands"
    ON brands FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public read on categories" ON categories;
CREATE POLICY "Allow public read on categories"
    ON categories FOR SELECT
    USING (true);

DROP POLICY IF EXISTS "Allow service_role full access on categories" ON categories;
CREATE POLICY "Allow service_role full access on categories"
    ON categories FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public read on active products" ON products;
CREATE POLICY "Allow public read on active products"
    ON products FOR SELECT
    USING (is_active = true);

DROP POLICY IF EXISTS "Allow service_role full access on products" ON products;
CREATE POLICY "Allow service_role full access on products"
    ON products FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public read on active product_variants" ON product_variants;
CREATE POLICY "Allow public read on active product_variants"
    ON product_variants FOR SELECT
    USING (is_active = true);

DROP POLICY IF EXISTS "Allow service_role full access on product_variants" ON product_variants;
CREATE POLICY "Allow service_role full access on product_variants"
    ON product_variants FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public read on variant_red_flags" ON variant_red_flags;
CREATE POLICY "Allow public read on variant_red_flags"
    ON variant_red_flags FOR SELECT
    USING (true);

DROP POLICY IF EXISTS "Allow service_role full access on variant_red_flags" ON variant_red_flags;
CREATE POLICY "Allow service_role full access on variant_red_flags"
    ON variant_red_flags FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public read on redirect_links" ON redirect_links;
CREATE POLICY "Allow public read on redirect_links"
    ON redirect_links FOR SELECT
    USING (true);

DROP POLICY IF EXISTS "Allow service_role full access on redirect_links" ON redirect_links;
CREATE POLICY "Allow service_role full access on redirect_links"
    ON redirect_links FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- 2.2 USER TABLES: User-Scoped CRUD via auth.uid()
DROP POLICY IF EXISTS "Users can read their own profile" ON users;
CREATE POLICY "Users can read their own profile"
    ON users FOR SELECT
    USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update their own profile" ON users;
CREATE POLICY "Users can update their own profile"
    ON users FOR UPDATE
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Allow service_role full access on users" ON users;
CREATE POLICY "Allow service_role full access on users"
    ON users FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Users can read own preferences" ON user_preferences;
CREATE POLICY "Users can read own preferences"
    ON user_preferences FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own preferences" ON user_preferences;
CREATE POLICY "Users can insert own preferences"
    ON user_preferences FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own preferences" ON user_preferences;
CREATE POLICY "Users can update own preferences"
    ON user_preferences FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own preferences" ON user_preferences;
CREATE POLICY "Users can delete own preferences"
    ON user_preferences FOR DELETE
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Allow service_role full access on user_preferences" ON user_preferences;
CREATE POLICY "Allow service_role full access on user_preferences"
    ON user_preferences FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Users can read own favorites" ON user_favorites;
CREATE POLICY "Users can read own favorites"
    ON user_favorites FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can add own favorites" ON user_favorites;
CREATE POLICY "Users can add own favorites"
    ON user_favorites FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can remove own favorites" ON user_favorites;
CREATE POLICY "Users can remove own favorites"
    ON user_favorites FOR DELETE
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Allow service_role full access on user_favorites" ON user_favorites;
CREATE POLICY "Allow service_role full access on user_favorites"
    ON user_favorites FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- 2.3 AUTOMATED USER PROFILE SYNCHRONIZATION TRIGGER
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.users (id, email, display_name, avatar_url)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
        NEW.raw_user_meta_data->>'avatar_url'
    )
    ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        display_name = COALESCE(EXCLUDED.display_name, public.users.display_name),
        avatar_url = COALESCE(EXCLUDED.avatar_url, public.users.avatar_url);

    -- Also initialize an empty default preferences row
    INSERT INTO public.user_preferences (user_id)
    VALUES (NEW.id)
    ON CONFLICT (user_id) DO NOTHING;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- ##############################################################################
-- SECTION 3: 003_indexes.sql (Performance, GIN & Fuzzy Search Indexes)
-- ##############################################################################

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Metric sorting indexes
CREATE INDEX IF NOT EXISTS idx_variants_cost_per_g 
    ON product_variants (cost_per_g_protein) 
    WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_variants_protein_density 
    ON product_variants (protein_density_pct DESC) 
    WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_variants_protein_tier 
    ON product_variants (protein_tier) 
    WHERE is_active = true;

-- Relational foreign key lookup indexes
CREATE INDEX IF NOT EXISTS idx_variants_product_id 
    ON product_variants (product_id);

CREATE INDEX IF NOT EXISTS idx_products_category 
    ON products (category_id) 
    WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_products_brand 
    ON products (brand_id) 
    WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_red_flags_variant 
    ON variant_red_flags (variant_id);

CREATE INDEX IF NOT EXISTS idx_red_flags_type 
    ON variant_red_flags (flag_type);

-- GIN indexes for array containment & overlap
CREATE INDEX IF NOT EXISTS idx_variants_allergens 
    ON product_variants USING gin (allergens);

CREATE INDEX IF NOT EXISTS idx_variants_dietary_tags 
    ON product_variants USING gin (dietary_tags);

-- Trigram GIN indexes for typo-tolerant fuzzy search
CREATE INDEX IF NOT EXISTS idx_products_name_trgm 
    ON products USING gin (name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_variants_name_trgm 
    ON product_variants USING gin (variant_name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_brands_name_trgm 
    ON brands USING gin (name gin_trgm_ops);


-- ##############################################################################
-- SECTION 4: 004_phase1_fixes.sql (Best-Price Metrics, Unique Links, Trigger Optimization)
-- ##############################################################################

ALTER TABLE product_variants
    ADD COLUMN IF NOT EXISTS non_glycemic_polyols_g NUMERIC(10, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS best_price_inr NUMERIC(10, 2),
    ADD COLUMN IF NOT EXISTS best_cost_per_g_protein NUMERIC(10, 2);

CREATE INDEX IF NOT EXISTS idx_variants_best_cost_per_g
    ON product_variants (best_cost_per_g_protein)
    WHERE is_active = true;

-- Ensure one redirect link per (variant, platform)
DELETE FROM redirect_links r
USING (
    SELECT id,
           ROW_NUMBER() OVER (PARTITION BY variant_id, platform ORDER BY created_at DESC, id) AS rn
    FROM redirect_links
) ranked
WHERE r.id = ranked.id
  AND ranked.rn > 1;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'redirect_links_variant_platform_key'
    ) THEN
        ALTER TABLE redirect_links
            ADD CONSTRAINT redirect_links_variant_platform_key UNIQUE (variant_id, platform);
    END IF;
END $$;

DROP INDEX IF EXISTS idx_redirect_platform;

-- Trigger optimization: only fire on actual profile or email changes
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT OR UPDATE OF email, raw_user_meta_data ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();


-- ##############################################################################
-- SECTION 5: 005_prices_availability.sql (Price History & Availability)
-- ##############################################################################

ALTER TABLE redirect_links
    ADD COLUMN IF NOT EXISTS external_id TEXT,
    ADD COLUMN IF NOT EXISTS in_stock BOOLEAN;

-- Price history table
CREATE TABLE IF NOT EXISTS price_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
    platform TEXT NOT NULL CHECK (platform IN ('amazon', 'blinkit', 'zepto', 'instamart', 'd2c')),
    price_inr NUMERIC(10, 2),
    in_stock BOOLEAN,
    source TEXT NOT NULL DEFAULT 'poller',
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_price_history_variant_platform_time
    ON price_history (variant_id, platform, recorded_at DESC);

ALTER TABLE price_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read on price_history" ON price_history;
CREATE POLICY "Allow public read on price_history"
    ON price_history FOR SELECT
    USING (true);

DROP POLICY IF EXISTS "Allow service_role full access on price_history" ON price_history;
CREATE POLICY "Allow service_role full access on price_history"
    ON price_history FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- Crowd-sourced availability reports
CREATE TABLE IF NOT EXISTS availability_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
    platform TEXT NOT NULL CHECK (platform IN ('blinkit', 'zepto', 'instamart')),
    pincode TEXT NOT NULL CHECK (pincode ~ '^[1-9][0-9]{5}$'),
    is_available BOOLEAN NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_availability_reports_lookup
    ON availability_reports (variant_id, platform, created_at DESC);

ALTER TABLE availability_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read on availability_reports" ON availability_reports;
CREATE POLICY "Allow public read on availability_reports"
    ON availability_reports FOR SELECT
    USING (true);

DROP POLICY IF EXISTS "Allow public insert on availability_reports" ON availability_reports;
CREATE POLICY "Allow public insert on availability_reports"
    ON availability_reports FOR INSERT
    WITH CHECK (created_at >= NOW() - INTERVAL '1 minute');

DROP POLICY IF EXISTS "Allow service_role full access on availability_reports" ON availability_reports;
CREATE POLICY "Allow service_role full access on availability_reports"
    ON availability_reports FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- Availability summary view (last 30 days per 3-digit pincode area)
CREATE OR REPLACE VIEW availability_summary
WITH (security_invoker = true) AS
SELECT
    variant_id,
    platform,
    LEFT(pincode, 3) AS area_code,
    COUNT(*) FILTER (WHERE is_available) AS yes_count,
    COUNT(*) FILTER (WHERE NOT is_available) AS no_count,
    MAX(created_at) AS last_reported_at
FROM availability_reports
WHERE created_at >= NOW() - INTERVAL '30 days'
GROUP BY variant_id, platform, LEFT(pincode, 3);


-- ##############################################################################
-- SECTION 6: 006_api_grants.sql (Data API Permissions)
-- ##############################################################################

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT ON public.brands TO anon, authenticated;
GRANT ALL ON public.brands TO service_role;

GRANT SELECT ON public.categories TO anon, authenticated;
GRANT ALL ON public.categories TO service_role;

GRANT SELECT ON public.products TO anon, authenticated;
GRANT ALL ON public.products TO service_role;

GRANT SELECT ON public.product_variants TO anon, authenticated;
GRANT ALL ON public.product_variants TO service_role;

GRANT SELECT ON public.variant_red_flags TO anon, authenticated;
GRANT ALL ON public.variant_red_flags TO service_role;

GRANT SELECT ON public.redirect_links TO anon, authenticated;
GRANT ALL ON public.redirect_links TO service_role;

GRANT SELECT ON public.price_history TO anon, authenticated;
GRANT ALL ON public.price_history TO service_role;

GRANT SELECT, INSERT ON public.availability_reports TO anon, authenticated;
GRANT ALL ON public.availability_reports TO service_role;

GRANT SELECT, UPDATE ON public.users TO authenticated;
GRANT ALL ON public.users TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_preferences TO authenticated;
GRANT ALL ON public.user_preferences TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_favorites TO authenticated;
GRANT ALL ON public.user_favorites TO service_role;

GRANT SELECT ON public.availability_summary TO anon, authenticated, service_role;


-- ##############################################################################
-- SECTION 7: 007_seed_categories.sql (Initial Category Population)
-- ##############################################################################

INSERT INTO public.categories (name, slug, description, icon, display_order)
VALUES
    (
        'Protein Powders',
        'protein-powders',
        'Whey isolates, concentrates, plant protein blends, and casein powders.',
        '🥛',
        1
    ),
    (
        'Protein Bars',
        'protein-bars',
        'On-the-go snack bars analyzed for hidden sugars, maltitol, and protein density.',
        '🍫',
        2
    ),
    (
        'RTD Drinks',
        'rtd-drinks',
        'Ready-to-drink high protein milkshakes, lassi, buttermilk, and greek yogurt.',
        '🥤',
        3
    ),
    (
        'Savory Snacks',
        'savory-snacks',
        'Protein chips, namkeen mixtures, crisps, and roasted savory protein bites.',
        '🥨',
        4
    ),
    (
        'Peanut Butter & Spreads',
        'protein-spreads',
        'High-protein peanut butters and nut spreads checked for added sugar, palm oil, and protein per spoon.',
        '🥜',
        5
    )
ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    icon = EXCLUDED.icon,
    display_order = EXCLUDED.display_order;

-- ##############################################################################
-- SECTION 8: 008_variant_flags_breakfast.sql (Variant Flags & Breakfast Cereals)
-- ##############################################################################

ALTER TABLE public.product_variants 
ADD COLUMN IF NOT EXISTS is_combo boolean DEFAULT false,
ADD COLUMN IF NOT EXISTS is_available boolean DEFAULT true;

INSERT INTO public.categories (name, slug, description, icon, display_order)
VALUES
    (
        'Breakfast & Cereals',
        'breakfast-cereals',
        'High-protein muesli, breakfast cereals, protein oats, and morning granola bowls.',
        '🥣',
        6
    )
ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    icon = EXCLUDED.icon,
    display_order = EXCLUDED.display_order;

-- ##############################################################################
-- SECTION 9: 009_dairy_category.sql (Dairy Category Addition)
-- ##############################################################################

INSERT INTO public.categories (name, slug, description, icon, display_order)
VALUES
    (
        'Dairy',
        'dairy',
        'High-protein paneer, Greek yogurt, fresh curd, and everyday dairy staples.',
        '🧀',
        7
    )
ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    icon = EXCLUDED.icon,
    display_order = EXCLUDED.display_order;

-- ##############################################################################
-- SECTION 10: 010_vegan_cookies.sql (Vegan Flag & Cookies & Baked Category)
-- ##############################################################################

ALTER TABLE public.products 
ADD COLUMN IF NOT EXISTS is_vegan boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_products_is_vegan ON public.products (is_vegan);

INSERT INTO public.categories (name, slug, description, icon, display_order)
VALUES
    (
        'Cookies & Baked',
        'cookies-baked',
        'High-protein cookies, brownies, baked snacks, and confectionery.',
        '🍪',
        8
    )
ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    icon = EXCLUDED.icon,
    display_order = EXCLUDED.display_order;


-- ##############################################################################
-- SECTION 11: 011_user_activity.sql (Per-user activity for "Suggested for You")
-- ##############################################################################

-- ==============================================================================
-- 011_user_activity.sql: Per-user activity (product views + clicks to a purchase page)
--   Powers the "Suggested for You" section on the home page (only shown when logged in).
--   Each person can only see, add and delete their own rows.
-- Safe to run more than once.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS user_activity (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    variant_id UUID REFERENCES product_variants(id) ON DELETE SET NULL,
    event_type TEXT NOT NULL CHECK (event_type IN ('view', 'purchase_click')),
    platform TEXT CHECK (platform IN ('amazon', 'blinkit', 'zepto', 'instamart', 'd2c')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_activity_user_time
    ON user_activity (user_id, created_at DESC);

ALTER TABLE user_activity ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own activity" ON user_activity;
CREATE POLICY "Users can read own activity"
    ON user_activity FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can add own activity" ON user_activity;
CREATE POLICY "Users can add own activity"
    ON user_activity FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own activity" ON user_activity;
CREATE POLICY "Users can delete own activity"
    ON user_activity FOR DELETE
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Allow service_role full access on user_activity" ON user_activity;
CREATE POLICY "Allow service_role full access on user_activity"
    ON user_activity FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- Data API permissions (see 006_api_grants.sql); RLS above limits rows to the owner.
GRANT SELECT, INSERT, DELETE ON public.user_activity TO authenticated;
GRANT ALL ON public.user_activity TO service_role;


-- ##############################################################################
-- SECTION 12: 012_user_searches.sql (Per-user search history)
-- ##############################################################################

-- ==============================================================================
-- 012_user_searches.sql: Per-user search history ("Recent searches" in the search bar)
--   One row per person per distinct search; searching the same thing again just
--   refreshes its time. Each person can only see and change their own rows.
-- Safe to run more than once.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS user_searches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    query TEXT NOT NULL CHECK (char_length(query) BETWEEN 2 AND 80),
    query_key TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, query_key)
);

CREATE INDEX IF NOT EXISTS idx_user_searches_user_time
    ON user_searches (user_id, created_at DESC);

ALTER TABLE user_searches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own searches" ON user_searches;
CREATE POLICY "Users can read own searches"
    ON user_searches FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can add own searches" ON user_searches;
CREATE POLICY "Users can add own searches"
    ON user_searches FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can refresh own searches" ON user_searches;
CREATE POLICY "Users can refresh own searches"
    ON user_searches FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own searches" ON user_searches;
CREATE POLICY "Users can delete own searches"
    ON user_searches FOR DELETE
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Allow service_role full access on user_searches" ON user_searches;
CREATE POLICY "Allow service_role full access on user_searches"
    ON user_searches FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- Data API permissions (see 006_api_grants.sql); RLS above limits rows to the owner.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_searches TO authenticated;
GRANT ALL ON public.user_searches TO service_role;

-- ==============================================================================
-- SECTION 13: 013_new_categories.sql (New Categories)
-- ==============================================================================
-- ==============================================================================
-- 013_new_categories.sql: Mass Gainers, Adult Nutrition, and Staples Categories
-- Safe to re-run.
-- ==============================================================================

INSERT INTO public.categories (name, slug, description, icon, display_order)
VALUES
    (
        'Mass & Weight Gainers',
        'mass-gainers',
        'High-calorie, high-protein formulations designed for bulking and hardgainers.',
        '🏋️',
        9
    ),
    (
        'Adult & Medical Nutrition',
        'adult-nutrition',
        'Clinical, senior, diabetic-care, and recovery nutrition formulas.',
        '🩺',
        10
    ),
    (
        'High-Protein Staples',
        'staples',
        'High-protein atta, pasta, soya chunks, flour blends, and everyday kitchen essentials.',
        '🌾',
        11
    )
ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    icon = EXCLUDED.icon,
    display_order = EXCLUDED.display_order;

-- ==============================================================================
-- SECTION 14: 014_audit_fixes.sql (Audit Fixes)
-- ==============================================================================
-- ==============================================================================
-- 014_audit_fixes.sql: Fixes from the 2026-11-01 audit
--   * availability reports: raw rows (full pincodes) become private, one area can't be flooded
--   * outbound_clicks: anonymous count of clicks through to stores
--   * delete_my_account: lets a signed-in person delete their own account
--   * handle_new_user: fixed search_path, because it runs with raised privileges
-- Safe to run more than once.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. AVAILABILITY: only the district-level summary stays public
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "Allow public read on availability_reports" ON availability_reports;
REVOKE SELECT ON public.availability_reports FROM anon, authenticated;

-- The view must now run as its owner, or visitors could no longer read the summary.
-- It exposes only counts per postal district, never a pincode.
ALTER VIEW public.availability_summary SET (security_invoker = false);
GRANT SELECT ON public.availability_summary TO anon, authenticated;

-- Without accounts there's no per-person limit, so cap reports per product, platform and district.
CREATE OR REPLACE FUNCTION public.limit_availability_reports()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    recent_reports INTEGER;
BEGIN
    SELECT COUNT(*) INTO recent_reports
    FROM public.availability_reports
    WHERE variant_id = NEW.variant_id
      AND platform = NEW.platform
      AND LEFT(pincode, 3) = LEFT(NEW.pincode, 3)
      AND created_at >= NOW() - INTERVAL '1 hour';

    IF recent_reports >= 20 THEN
        RAISE EXCEPTION 'Too many availability reports for this product and area';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_availability_report ON public.availability_reports;
CREATE TRIGGER on_availability_report
    BEFORE INSERT ON public.availability_reports
    FOR EACH ROW
    EXECUTE FUNCTION public.limit_availability_reports();

-- ------------------------------------------------------------------------------
-- 2. OUTBOUND_CLICKS: which products and stores people click through to
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS outbound_clicks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    variant_id UUID REFERENCES product_variants(id) ON DELETE SET NULL,
    platform TEXT NOT NULL CHECK (platform IN ('amazon', 'blinkit', 'zepto', 'instamart', 'd2c')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_outbound_clicks_product_time
    ON outbound_clicks (product_id, created_at DESC);

ALTER TABLE outbound_clicks ENABLE ROW LEVEL SECURITY;

-- Anyone may add a click, but only with a server-side timestamp. Nobody but the service role can read them.
DROP POLICY IF EXISTS "Allow public insert on outbound_clicks" ON outbound_clicks;
CREATE POLICY "Allow public insert on outbound_clicks"
    ON outbound_clicks FOR INSERT
    WITH CHECK (created_at >= NOW() - INTERVAL '1 minute');

DROP POLICY IF EXISTS "Allow service_role full access on outbound_clicks" ON outbound_clicks;
CREATE POLICY "Allow service_role full access on outbound_clicks"
    ON outbound_clicks FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

GRANT INSERT ON public.outbound_clicks TO anon, authenticated;
GRANT ALL ON public.outbound_clicks TO service_role;

-- ------------------------------------------------------------------------------
-- 3. DELETE_MY_ACCOUNT: removes the auth user; their rows cascade from there
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Not signed in';
    END IF;

    DELETE FROM auth.users WHERE id = auth.uid();
END;
$$;

REVOKE ALL ON FUNCTION public.delete_my_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;

-- ------------------------------------------------------------------------------
-- 4. HANDLE_NEW_USER: every table it touches is already schema-qualified
-- ------------------------------------------------------------------------------
ALTER FUNCTION public.handle_new_user() SET search_path = '';

-- ==============================================================================
-- SECTION 15: 015_test_reports.sql (Lab Reports)
-- ==============================================================================
-- ==============================================================================
-- 015_test_reports.sql: Published lab reports linked from product pages
--   Rows are added by hand (Supabase table editor or service role). Each one must link
--   to the original report, and applies only to the batch tested.
-- Safe to run more than once.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS test_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    -- Empty when the report covers the product rather than one pack size or flavour.
    variant_id UUID REFERENCES product_variants(id) ON DELETE CASCADE,
    source_type TEXT NOT NULL CHECK (source_type IN ('independent', 'brand')),
    source_name TEXT NOT NULL,
    lab_name TEXT,
    batch_number TEXT,
    tested_on DATE NOT NULL,
    result TEXT NOT NULL CHECK (result IN ('pass', 'partial', 'fail')),
    tested_protein_g_per_100g NUMERIC(6, 2) CHECK (tested_protein_g_per_100g BETWEEN 0 AND 100),
    report_url TEXT NOT NULL CHECK (report_url LIKE 'https://%'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_test_reports_product_time
    ON test_reports (product_id, tested_on DESC);

ALTER TABLE test_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read on test_reports" ON test_reports;
CREATE POLICY "Allow public read on test_reports"
    ON test_reports FOR SELECT
    USING (true);

DROP POLICY IF EXISTS "Allow service_role full access on test_reports" ON test_reports;
CREATE POLICY "Allow service_role full access on test_reports"
    ON test_reports FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

GRANT SELECT ON public.test_reports TO anon, authenticated;
GRANT ALL ON public.test_reports TO service_role;


-- ==============================================================================
-- SECTION 16: 016_data_incident_repair.sql (Nullable price check times + data repair)
-- ==============================================================================
-- ==============================================================================
-- 016_data_incident_repair.sql: repair data written by the batch/wave upload scripts
-- (2026-11-02 / 2026-11-03). See documentation/data-quality/2026-11-09-data-incident.md.
--
--   1. Fake "price checked" times. The upload scripts stamped every link "checked now" at
--      upload time, even links with no price. They wrote the same timestamp to the
--      variant's last_verified_at, which the price pollers never touch, so an exact match
--      identifies an upload stamp. Those are cleared (unknown age). The next poller run
--      sets real times on the prices it can confirm.
--   2. Hand-labelled "Tier 1" on products whose protein source is not an isolate or
--      hydrolysate (milk, paneer, cheese, concentrates, blends).
--
-- Run the two PREVIEW queries first and check the counts. Safe to run more than once.
-- Applied to production on 2026-11-22 (2,801 stamped check times, 2,220 without a price;
-- 7 Humpy Farms dairy variants moved from Tier 1 to Tier 2).
-- Restoring the deleted products is NOT done here: see the incident note.
-- ==============================================================================

-- PREVIEW 1: upload-stamped check times (expect ~2,800, most of them with no price)
-- SELECT COUNT(*) AS stamped, COUNT(*) FILTER (WHERE rl.platform_price_inr IS NULL) AS stamped_without_price
-- FROM redirect_links rl JOIN product_variants pv ON pv.id = rl.variant_id
-- WHERE rl.price_last_checked IS NOT NULL
--   AND (rl.platform_price_inr IS NULL OR rl.price_last_checked = pv.last_verified_at);

-- PREVIEW 2: Tier 1 labels the protein source does not support
-- SELECT pv.slug, pv.primary_protein_source, pv.protein_tier
-- FROM product_variants pv
-- WHERE pv.protein_tier LIKE 'Tier 1%'
--   AND COALESCE(pv.primary_protein_source, '') !~* '(isolate|hydroly)';

BEGIN;

-- 0. 001_schema.sql defined price_last_checked as NOT NULL DEFAULT NOW(): every insert without
--    a check time was stamped "checked now", and a missing check time could not be stored.
--    Allow NULL (unknown age) and drop the default; only the price pollers set it.
ALTER TABLE redirect_links ALTER COLUMN price_last_checked DROP NOT NULL;
ALTER TABLE redirect_links ALTER COLUMN price_last_checked DROP DEFAULT;

-- 1. A check time on a link with no price means nothing.
UPDATE redirect_links
SET price_last_checked = NULL
WHERE platform_price_inr IS NULL
  AND price_last_checked IS NOT NULL;

-- 1b. Priced links stamped by an upload rather than a poller.
UPDATE redirect_links rl
SET price_last_checked = NULL
FROM product_variants pv
WHERE pv.id = rl.variant_id
  AND rl.price_last_checked IS NOT NULL
  AND rl.price_last_checked = pv.last_verified_at;

-- 2. Tier 1 without an isolate/hydrolysate source: plant blends fall to Tier 3
--    (weakest link), everything else (milk, paneer, cheese, curd, concentrates, casein) to Tier 2.
UPDATE product_variants
SET protein_tier = CASE
        WHEN primary_protein_source ~* '(soy|soya|pea|rice|plant|peanut)'
            THEN 'Tier 3 – Plant & Yeast (Pea/Rice/Soy/Yeast/Peanut)'
        ELSE 'Tier 2 – Concentrate/Casein/Milk/Egg'
    END
WHERE protein_tier LIKE 'Tier 1%'
  AND COALESCE(primary_protein_source, '') !~* '(isolate|hydroly)';

COMMIT;


-- ==============================================================================
-- SECTION 17: 017_location_prices.sql (Pincode-level store prices)
-- ==============================================================================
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


-- ==============================================================================
-- SECTION 18: 018_location_prices_match_status.sql (Store lookup outcome per pincode)
-- ==============================================================================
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


-- ==============================================================================
-- SECTION 19: 019_flipkart_minutes_platform.sql (Flipkart Minutes as a dark store)
-- ==============================================================================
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
