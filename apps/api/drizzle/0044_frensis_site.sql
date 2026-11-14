INSERT INTO "sites" ("slug", "title") VALUES ('frensis', 'FRENSIS') ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_products" ("site_id", "product_id", "price")
SELECT "copy"."id", "site_products"."product_id", "site_products"."price"
FROM "site_products"
JOIN "sites" "source" ON "source"."id" = "site_products"."site_id" AND "source"."slug" = 'aroma-parfum'
CROSS JOIN "sites" "copy"
WHERE "copy"."slug" = 'frensis'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT "site_settings"."key", "copy"."id", "site_settings"."value"
FROM "site_settings"
JOIN "sites" "source" ON "source"."id" = "site_settings"."site_id" AND "source"."slug" = 'aroma-parfum'
CROSS JOIN "sites" "copy"
WHERE "copy"."slug" = 'frensis'
	AND "site_settings"."key" NOT IN ('contacts.addresses', 'home.visitors', 'home.checkouts', 'card.orderedTop', 'card.orderedRegular')
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT 'contacts.addresses', "copy"."id", '[{"name": "Склад - Київ", "line": "вул. Ярославська, 58"}, {"name": "Склад - Одеса", "line": "просп. Небесної Сотні, 101"}, {"name": "Кропивницький", "line": "вул. Велика Перспективна, 41"}, {"name": "Івано-Франківськ", "line": "вул. Незалежності, 46"}, {"name": "Склад - Дніпро", "line": "вул. Стартова, 7"}, {"name": "Львів", "line": "вул. Городоцька, 120"}, {"name": "Ужгород", "line": "вул. Собранецька, 60"}, {"name": "Житомир", "line": "вул. Київська, 77"}, {"name": "Склад - Харків", "line": "Ващенківський в’їзд, 4"}, {"name": "Полтава", "line": "вул. Європейська, 64"}, {"name": "Тернопіль", "line": "вул. Руська, 12"}, {"name": "Вінниця", "line": "вул. Соборна, 70"}]'::jsonb
FROM "sites" "copy"
WHERE "copy"."slug" = 'frensis'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT 'home.visitors', "copy"."id", '{"min": 5000, "max": 5700}'::jsonb
FROM "sites" "copy"
WHERE "copy"."slug" = 'frensis'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT 'home.checkouts', "copy"."id", '{"min": 400, "max": 500}'::jsonb
FROM "sites" "copy"
WHERE "copy"."slug" = 'frensis'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT 'card.orderedTop', "copy"."id", '{"min": 200000, "max": 235000}'::jsonb
FROM "sites" "copy"
WHERE "copy"."slug" = 'frensis'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT 'card.orderedRegular', "copy"."id", '{"min": 150000, "max": 170000}'::jsonb
FROM "sites" "copy"
WHERE "copy"."slug" = 'frensis'
ON CONFLICT DO NOTHING;
