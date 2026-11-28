INSERT INTO "sites" ("slug", "title") VALUES ('aroma-parfum', 'Aroma-Parfum') ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_products" ("site_id", "product_id", "is_published", "price")
SELECT "copy"."id", "site_products"."product_id", "site_products"."is_published", "site_products"."price"
FROM "site_products"
JOIN "sites" "source" ON "source"."id" = "site_products"."site_id" AND "source"."slug" = 'best-parfum'
CROSS JOIN "sites" "copy"
WHERE "copy"."slug" = 'aroma-parfum'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT "site_settings"."key", "copy"."id", "site_settings"."value"
FROM "site_settings"
JOIN "sites" "source" ON "source"."id" = "site_settings"."site_id" AND "source"."slug" = 'best-parfum'
CROSS JOIN "sites" "copy"
WHERE "copy"."slug" = 'aroma-parfum'
	AND "site_settings"."key" IN (
		'home.visitors',
		'home.checkouts',
		'card.leftTop',
		'card.leftRegular',
		'card.orderedTop',
		'card.orderedRegular',
		'description.oils',
		'description.longevity',
		'cart.setPrice',
		'contacts.hours'
	)
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT 'contacts.addresses', "copy"."id", '[{"name": "Головний офіс - Київ", "line": "Спортивна площа, 1-А, Київ"}, {"name": "Склад - Харків", "line": "просп. Аерокосмічний, 183А, Харків"}, {"name": "Склад - Одеса", "line": "Київське шосе, 8/1, Одеса"}, {"name": "Склад - Дніпро", "line": "вул. Тернова, 3Б, Дніпро"}]'::jsonb
FROM "sites" "copy"
WHERE "copy"."slug" = 'aroma-parfum'
ON CONFLICT DO NOTHING;
