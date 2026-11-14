INSERT INTO "sites" ("slug", "title") VALUES ('stella', 'STELLA') ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_products" ("site_id", "product_id", "price")
SELECT "copy"."id", "site_products"."product_id",
	CASE WHEN "sections"."slug" = 'mini10' OR "products"."sku" ~ '^00[1-9][0-9]*$' THEN CEIL("site_products"."price" * 1.01)::integer ELSE "site_products"."price" END
FROM "site_products"
JOIN "sites" "source" ON "source"."id" = "site_products"."site_id" AND "source"."slug" = 'frensis'
JOIN "products" ON "products"."id" = "site_products"."product_id"
JOIN "sections" ON "sections"."id" = "products"."section_id"
CROSS JOIN "sites" "copy"
WHERE "copy"."slug" = 'stella'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT "site_settings"."key", "copy"."id", "site_settings"."value"
FROM "site_settings"
JOIN "sites" "source" ON "source"."id" = "site_settings"."site_id" AND "source"."slug" = 'frensis'
CROSS JOIN "sites" "copy"
WHERE "copy"."slug" = 'stella'
	AND "site_settings"."key" NOT IN ('contacts.addresses', 'home.visitors', 'home.checkouts')
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT 'home.visitors', "copy"."id", '{"min": 3750, "max": 4100}'::jsonb
FROM "sites" "copy"
WHERE "copy"."slug" = 'stella'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT 'home.checkouts', "copy"."id", '{"min": 235, "max": 285}'::jsonb
FROM "sites" "copy"
WHERE "copy"."slug" = 'stella'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT 'contacts.addresses', "copy"."id", '[{"name": "Головний офіс - Київ", "line": "вул. Мечникова, 2"}, {"name": "Склад - Одеса", "line": "вул. Базова, 16"}, {"name": "Кропивницький", "line": "вул. Братів Ельворті, 7"}, {"name": "Івано-Франківськ", "line": "вул. Надрічна, 2"}, {"name": "Склад - Дніпро", "line": "Запорізьке шосе, 37"}, {"name": "Львів", "line": "вул. Наукова, 7Д"}, {"name": "Ужгород", "line": "наб. Незалежності, 9"}, {"name": "Житомир", "line": "вул. Київська, 40"}, {"name": "Склад - Харків", "line": "вул. Морозова, 13"}, {"name": "Полтава", "line": "вул. Котляревського, 3"}, {"name": "Тернопіль", "line": "вул. 15 Квітня, 2М"}, {"name": "Вінниця", "line": "вул. Київська, 16"}]'::jsonb
FROM "sites" "copy"
WHERE "copy"."slug" = 'stella'
ON CONFLICT DO NOTHING;
