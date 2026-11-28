-- 28.11.2026: copy of parfumer for shower gels. Sections of the site are switched in the admin (site_sections),
-- gels G<number> 250 ml and G0<number> 30 ml are made from the 100 ml bottles and 5 ml samples of the catalog
INSERT INTO "sections" ("slug", "title") VALUES
	('gel250', 'Гель для душу 250 мл'),
	('gel30', 'Гель для душу 30 мл')
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "sites" ("slug", "title") VALUES ('parfumer-gel', 'PARFUMER GEL') ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_products" ("site_id", "product_id", "price")
SELECT "copy"."id", "site_products"."product_id", "site_products"."price"
FROM "site_products"
JOIN "sites" "source" ON "source"."id" = "site_products"."site_id" AND "source"."slug" = 'parfumer'
CROSS JOIN "sites" "copy"
WHERE "copy"."slug" = 'parfumer-gel'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT "site_settings"."key", "copy"."id", "site_settings"."value"
FROM "site_settings"
JOIN "sites" "source" ON "source"."id" = "site_settings"."site_id" AND "source"."slug" = 'parfumer'
CROSS JOIN "sites" "copy"
WHERE "copy"."slug" = 'parfumer-gel'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT "own"."key", "sites"."id", "own"."value"::jsonb
FROM "sites"
JOIN (VALUES
	('labels.longevityAlt', '"Стійкість 3 год"'),
	('labels.longevityAltSections', '["gel250", "gel30"]'),
	('labels.oilsAlt', '"Схожість з оригіналом 95%"'),
	('labels.oilsAltSections', '["gel250", "gel30"]'),
	('description.shortSections', '["gel250", "gel30"]'),
	('description.composition', '""'),
	('stock.staticSections', '["gel250", "gel30"]')
) AS "own" ("key", "value") ON TRUE
WHERE "sites"."slug" = 'parfumer-gel'
ON CONFLICT DO NOTHING;--> statement-breakpoint
-- the gel of each active 100 ml bottle and 5 ml sample, "Парфуми"/"Пробник" becomes "Гель для душу", the volume follows the SKU
INSERT INTO "products" ("sku", "section_id", "title", "brand_id", "description_html", "is_top", "is_active")
SELECT
	'G' || "source"."sku",
	"gel"."id",
	CASE
		WHEN "source"."sku" ~ '^[1-9][0-9]*$' THEN
			regexp_replace(
				regexp_replace("source"."title", '^(Парфуми|Парфум|Пробник)', 'Гель для душу'),
				'(^|\s)100\s*мл', '\1250 мл'
			)
		ELSE
			regexp_replace(
				regexp_replace("source"."title", '^(Парфуми|Парфум|Пробник)', 'Гель для душу'),
				'(^|\s)5\s*мл', '\130 мл'
			)
	END,
	"source"."brand_id",
	"source"."description_html",
	false,
	true
FROM "products" "source"
JOIN "sections" "gel" ON "gel"."slug" = CASE WHEN "source"."sku" ~ '^[1-9][0-9]*$' THEN 'gel250' ELSE 'gel30' END
WHERE "source"."is_active"
	AND ("source"."sku" ~ '^[1-9][0-9]*$' OR "source"."sku" ~ '^0[1-9][0-9]*$')
	AND NOT EXISTS (
		SELECT 1 FROM "products" "taken" WHERE "taken"."is_active" AND "taken"."sku" = 'G' || "source"."sku"
	);--> statement-breakpoint
-- a gel whose title has no volume of its perfume still says its own
UPDATE "products" SET "title" = "title" || CASE WHEN "sku" ~ '^G0' THEN ' 30 мл' ELSE ' 250 мл' END
WHERE "is_active" AND "sku" ~ '^G0?[1-9][0-9]*$' AND "title" !~ '(250|30) мл';--> statement-breakpoint
INSERT INTO "product_aroma_groups" ("product_id", "aroma_group_id")
SELECT "gel"."id", "product_aroma_groups"."aroma_group_id"
FROM "products" "gel"
JOIN "products" "source" ON "source"."is_active" AND 'G' || "source"."sku" = "gel"."sku"
JOIN "product_aroma_groups" ON "product_aroma_groups"."product_id" = "source"."id"
WHERE "gel"."is_active" AND "gel"."sku" ~ '^G0?[1-9][0-9]*$'
ON CONFLICT DO NOTHING;--> statement-breakpoint
-- every site has a price row for every product (CAT-21), a gel starts with the price of its perfume on that site
INSERT INTO "site_products" ("site_id", "product_id", "price")
SELECT "site_products"."site_id", "gel"."id", "site_products"."price"
FROM "products" "gel"
JOIN "products" "source" ON "source"."is_active" AND 'G' || "source"."sku" = "gel"."sku"
JOIN "site_products" ON "site_products"."product_id" = "source"."id"
WHERE "gel"."is_active" AND "gel"."sku" ~ '^G0?[1-9][0-9]*$'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_sections" ("site_id", "section_id", "enabled", "position", "menu_title", "menu_volume", "menu_note", "page_title")
SELECT "sites"."id", "sections"."id", true, "menu"."position", "menu"."title", "menu"."volume",
	COALESCE((
		SELECT "site_settings"."value" #>> '{}'
		FROM "site_settings"
		WHERE "site_settings"."site_id" = "sites"."id" AND "site_settings"."key" = "menu"."note_key"
	), ''),
	"menu"."page_title"
FROM "sites"
JOIN (VALUES
	('gel250', 0, 'Гель для душу', '250 мл', NULL, 'ГЕЛІ ДЛЯ ДУШУ 250 МЛ'),
	('gel30', 1, 'Гель для душу', '30 мл', NULL, 'ГЕЛІ ДЛЯ ДУШУ 30 МЛ'),
	('women', 2, 'Жіночі', '100 мл', 'labels.menuWomen', 'ЖІНОЧІ ПАРФУМИ 100 МЛ'),
	('men', 3, 'Чоловічі', '100 мл', 'labels.menuMen', 'ЧОЛОВІЧІ ПАРФУМИ 100 МЛ'),
	('unisex', 4, 'Унісекс', '100 мл', 'labels.menuUnisex', 'УНІСЕКС ПАРФУМИ 100 МЛ'),
	('mini', 5, 'Парфуми', '5 мл', 'labels.menuMini', 'ПАРФУМИ 5 МЛ'),
	('mini10', 6, 'Парфуми', '10 мл', 'labels.menuMini10', 'ПАРФУМИ 10 МЛ')
) AS "menu" ("slug", "position", "title", "volume", "note_key", "page_title") ON TRUE
JOIN "sections" ON "sections"."slug" = "menu"."slug"
WHERE "sites"."slug" = 'parfumer-gel'
ON CONFLICT DO NOTHING;
