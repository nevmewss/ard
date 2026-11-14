INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT 'pixels.gtm', "sites"."id", '["GTM-WQQ4734Z"]'::jsonb
FROM "sites"
ON CONFLICT DO NOTHING;
