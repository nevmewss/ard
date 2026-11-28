INSERT INTO "sites" ("slug", "title") VALUES ('gandella', 'Gandella') ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_products" ("site_id", "product_id", "is_published")
SELECT "gandella"."id", "site_products"."product_id", "site_products"."is_published"
FROM "site_products"
JOIN "sites" "beauty" ON "beauty"."id" = "site_products"."site_id" AND "beauty"."slug" = 'beauty'
CROSS JOIN "sites" "gandella"
WHERE "gandella"."slug" = 'gandella'
ON CONFLICT DO NOTHING;
