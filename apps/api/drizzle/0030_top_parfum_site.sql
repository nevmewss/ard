INSERT INTO "sites" ("slug", "title") VALUES ('top-parfum', 'Top-Parfum') ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_products" ("site_id", "product_id", "is_published", "price")
SELECT "top"."id", "site_products"."product_id", false, "site_products"."price"
FROM "site_products"
JOIN "sites" "source" ON "source"."id" = "site_products"."site_id" AND "source"."slug" = 'best-parfum'
CROSS JOIN "sites" "top"
WHERE "top"."slug" = 'top-parfum'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT "own"."key", "top"."id", "own"."value"::jsonb
FROM (VALUES
	('cart.setPrice', '127'),
	('description.oils', '40'),
	('description.longevity', '24'),
	('home.visitors', '{"min": 1100, "max": 1200}'),
	('card.leftTop', '{"min": 6, "max": 10}'),
	('card.leftRegular', '{"min": 10, "max": 15}'),
	('card.orderedTop', '{"min": 40000, "max": 50000}'),
	('card.orderedRegular', '{"min": 20000, "max": 30000}')
) AS "own" ("key", "value")
CROSS JOIN "sites" "top"
WHERE "top"."slug" = 'top-parfum'
ON CONFLICT DO NOTHING;
