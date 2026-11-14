INSERT INTO "sites" ("slug", "title") VALUES ('one-parfum', 'One-Parfum') ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_products" ("site_id", "product_id", "is_published", "price")
SELECT "one"."id", "site_products"."product_id", false, "site_products"."price"
FROM "site_products"
JOIN "sites" "source" ON "source"."id" = "site_products"."site_id" AND "source"."slug" = 'best-parfum'
CROSS JOIN "sites" "one"
WHERE "one"."slug" = 'one-parfum'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT "own"."key", "one"."id", "own"."value"::jsonb
FROM (VALUES
	('cart.setPrice', '129'),
	('description.oils', '35'),
	('description.longevity', '28'),
	('home.visitors', '{"min": 925, "max": 1100}'),
	('home.checkouts', '{"min": 115, "max": 135}'),
	('card.leftTop', '{"min": 4, "max": 8}'),
	('card.leftRegular', '{"min": 6, "max": 13}'),
	('card.orderedTop', '{"min": 70000, "max": 85000}'),
	('card.orderedRegular', '{"min": 30000, "max": 40000}'),
	('card.watchingTop', '{"min": 20, "max": 30}'),
	('card.watchingRegular', '{"min": 5, "max": 10}'),
	('contacts.addresses', '[{"name": "Головний офіс", "line": "м. Київ БЦ Гулівер оф. 546"}, {"name": "Склад Харків", "line": "Провулок Подільський 7"}, {"name": "Склад Одеса", "line": "Проспект Лесі Українки 11"}, {"name": "Склад Дніпро", "line": "Вул. Барикадна 15А"}]')
) AS "own" ("key", "value")
CROSS JOIN "sites" "one"
WHERE "one"."slug" = 'one-parfum'
ON CONFLICT DO NOTHING;
