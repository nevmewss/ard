INSERT INTO "sites" ("slug", "title") VALUES ('limans', 'LIMANS') ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_products" ("site_id", "product_id", "price")
SELECT "copy"."id", "site_products"."product_id", "site_products"."price"
FROM "site_products"
JOIN "sites" "source" ON "source"."id" = "site_products"."site_id" AND "source"."slug" = 'frensis'
CROSS JOIN "sites" "copy"
WHERE "copy"."slug" = 'limans'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT "site_settings"."key", "copy"."id", "site_settings"."value"
FROM "site_settings"
JOIN "sites" "source" ON "source"."id" = "site_settings"."site_id" AND "source"."slug" = 'frensis'
CROSS JOIN "sites" "copy"
WHERE "copy"."slug" = 'limans'
ON CONFLICT DO NOTHING;
