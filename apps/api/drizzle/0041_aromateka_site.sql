INSERT INTO "sites" ("slug", "title") VALUES ('aromateka', 'AROMATEKA') ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_products" ("site_id", "product_id", "price")
SELECT "copy"."id", "site_products"."product_id", "site_products"."price"
FROM "site_products"
JOIN "sites" "source" ON "source"."id" = "site_products"."site_id" AND "source"."slug" = 'aroma-parfum'
CROSS JOIN "sites" "copy"
WHERE "copy"."slug" = 'aromateka'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT "site_settings"."key", "copy"."id", "site_settings"."value"
FROM "site_settings"
JOIN "sites" "source" ON "source"."id" = "site_settings"."site_id" AND "source"."slug" = 'aroma-parfum'
CROSS JOIN "sites" "copy"
WHERE "copy"."slug" = 'aromateka'
	AND "site_settings"."key" <> 'contacts.addresses'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT 'contacts.addresses', "copy"."id", '[{"name": "Головний офіс - Київ", "line": "вул. Велика Васильківська, 100"}, {"name": "Склад - Харків", "line": "вул. Біологічна, 10"}, {"name": "Склад - Одеса", "line": "Київське шосе, 9"}, {"name": "Склад - Дніпро", "line": "вул. Чорних Запоріжців, 24"}, {"name": "Львів", "line": "пл. Ринок, 1"}, {"name": "Тернопіль", "line": "вул. Листопадова, 5"}, {"name": "Полтава", "line": "вул. Соборності, 36"}, {"name": "Івано-Франківськ", "line": "вул. Грушевського, 21"}, {"name": "США (Нью-Йорк)", "line": "476 Fifth Avenue, New York, NY 10018, USA"}, {"name": "Польща (Варшава)", "line": "Plac Defilad 1, Warszawa, Polska"}]'::jsonb
FROM "sites" "copy"
WHERE "copy"."slug" = 'aromateka'
ON CONFLICT DO NOTHING;