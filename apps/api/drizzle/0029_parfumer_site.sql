INSERT INTO "sites" ("slug", "title") VALUES ('parfumer', 'Parfumer') ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_products" ("site_id", "product_id", "is_published", "price")
SELECT "parfumer"."id", "site_products"."product_id", false, "site_products"."price"
FROM "site_products"
JOIN "sites" "source" ON "source"."id" = "site_products"."site_id" AND "source"."slug" = 'best-parfum'
CROSS JOIN "sites" "parfumer"
WHERE "parfumer"."slug" = 'parfumer'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT "own"."key", "parfumer"."id", "own"."value"::jsonb
FROM (VALUES
	('cart.setPrice', '128'),
	('description.oils', '40'),
	('description.longevity', '24'),
	('home.visitors', '{"min": 730, "max": 765}'),
	('home.checkouts', '{"min": 53, "max": 100}'),
	('card.leftTop', '{"min": 6, "max": 10}'),
	('card.leftRegular', '{"min": 10, "max": 15}'),
	('card.orderedTop', '{"min": 5000, "max": 8000}'),
	('card.orderedRegular', '{"min": 3500, "max": 4500}'),
	('contacts.addresses', '[{"name": "Головний офіс", "line": "м. Київ БЦ Гулівер оф. 546"}, {"name": "Склад Харків", "line": "Провулок Подільський 7"}, {"name": "Склад Одеса", "line": "Проспект Лесі Українки 11"}, {"name": "Склад Дніпро", "line": "Вул. Барикадна 15А"}]')
) AS "own" ("key", "value")
CROSS JOIN "sites" "parfumer"
WHERE "parfumer"."slug" = 'parfumer'
ON CONFLICT DO NOTHING;
