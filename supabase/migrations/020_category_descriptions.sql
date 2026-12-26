-- ==============================================================================
-- 020_category_descriptions.sql: category text that no longer promises high protein
-- Synchronized with protein-web/src/lib/constants.ts (the text the website shows).
-- Changes descriptions only: names, slugs, icons and order stay as they are.
-- NOT RUN YET (written 26 Dec 2026). Run only after the owner approves it. Safe to re-run.
-- ==============================================================================

UPDATE public.categories AS c
SET description = t.description
FROM (
    VALUES
        ('rtd-drinks', 'Protein shakes and lassi, zero-sugar sodas, hydration and energy drinks, and plant-based milks.'),
        ('savory-snacks', 'Protein chips, namkeen, popcorn, roasted makhana, and other savory snacks.'),
        ('breakfast-cereals', 'Protein oats and muesli, plain oats, breakfast cereals, and granola.'),
        ('dairy', 'Paneer, curd, yogurt, skyr, and everyday dairy staples.')
) AS t (slug, description)
WHERE c.slug = t.slug;
