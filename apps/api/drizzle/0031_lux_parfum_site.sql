INSERT INTO "sites" ("slug", "title") VALUES ('lux-parfum', 'Lux-Parfum') ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_products" ("site_id", "product_id", "is_published", "price")
SELECT "lux"."id", "site_products"."product_id", false, "site_products"."price"
FROM "site_products"
JOIN "sites" "source" ON "source"."id" = "site_products"."site_id" AND "source"."slug" = 'best-parfum'
CROSS JOIN "sites" "lux"
WHERE "lux"."slug" = 'lux-parfum'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT "own"."key", "lux"."id", "own"."value"::jsonb
FROM (VALUES
	('cart.setPrice', '126'),
	('description.oils', '35'),
	('description.longevity', '20'),
	('home.visitors', '{"min": 432, "max": 487}'),
	('home.checkouts', '{"min": 53, "max": 100}'),
	('card.leftTop', '{"min": 4, "max": 8}'),
	('card.leftRegular', '{"min": 6, "max": 13}'),
	('card.orderedTop', '{"min": 5000, "max": 8000}'),
	('card.orderedRegular', '{"min": 3500, "max": 4500}'),
	('contacts.addresses', '[{"name": "Склад Одеса", "line": "вул. Академічна, 18"}, {"name": "Склад Львів", "line": "вул. Миколи Вороного, 2"}, {"name": "Склад Київ", "line": "вул. Євгена Коновальця, 36-Е"}, {"name": "Склад Полтава", "line": "вул. Шевченка, 11"}, {"name": "Склад Харків", "line": "провулок Подільський, 7"}, {"name": "Склад Дніпро", "line": "вул. Барикадна, 17"}]'),
	('contacts.hours', '"Час роботи 10:00–20:00"')
) AS "own" ("key", "value")
CROSS JOIN "sites" "lux"
WHERE "lux"."slug" = 'lux-parfum'
ON CONFLICT DO NOTHING;
