-- 04.12.2026: the client moved EVELIN onto stella-parfum.shop. The site stella now is EVELIN (perfumes and shower gels,
-- gels sold the EMILORA way: not in OpenCart, stock.staticSections), and the temporary site stella-gel is removed.
-- Stella keeps what belongs to its domain and its history: the pixels, the addresses and the counters of visitors,
-- checkouts and orders. Everything else (labels, short description, gel prices, sections) comes from stella-gel,
-- which is what the user approved. stella-gel has no orders, leads or journal rows, only a few visits.
UPDATE "sites" SET "title" = 'EVELIN' WHERE "slug" = 'stella';--> statement-breakpoint
INSERT INTO "site_products" ("site_id", "product_id", "price", "in_ticker")
SELECT "target"."id", "site_products"."product_id", "site_products"."price", "site_products"."in_ticker"
FROM "site_products"
JOIN "sites" "source" ON "source"."id" = "site_products"."site_id" AND "source"."slug" = 'stella-gel'
JOIN "products" ON "products"."id" = "site_products"."product_id"
JOIN "sections" ON "sections"."id" = "products"."section_id" AND "sections"."slug" IN ('gel250', 'gel30')
CROSS JOIN "sites" "target"
WHERE "target"."slug" = 'stella'
ON CONFLICT ("site_id", "product_id") DO UPDATE SET "price" = EXCLUDED."price", "in_ticker" = EXCLUDED."in_ticker";--> statement-breakpoint
INSERT INTO "site_sections" ("site_id", "section_id", "enabled", "position", "menu_title", "menu_volume", "menu_note", "page_title")
SELECT "target"."id", "site_sections"."section_id", "site_sections"."enabled", "site_sections"."position",
	"site_sections"."menu_title", "site_sections"."menu_volume", "site_sections"."menu_note", "site_sections"."page_title"
FROM "site_sections"
JOIN "sites" "source" ON "source"."id" = "site_sections"."site_id" AND "source"."slug" = 'stella-gel'
CROSS JOIN "sites" "target"
WHERE "target"."slug" = 'stella'
ON CONFLICT ("site_id", "section_id") DO UPDATE SET "enabled" = EXCLUDED."enabled", "position" = EXCLUDED."position",
	"menu_title" = EXCLUDED."menu_title", "menu_volume" = EXCLUDED."menu_volume", "menu_note" = EXCLUDED."menu_note",
	"page_title" = EXCLUDED."page_title";--> statement-breakpoint
DELETE FROM "site_settings"
WHERE "site_id" = (SELECT "id" FROM "sites" WHERE "slug" = 'stella')
	AND EXISTS (SELECT 1 FROM "sites" WHERE "slug" = 'stella-gel')
	AND "key" NOT LIKE 'pixels.%'
	AND "key" NOT IN ('contacts.addresses', 'home.visitors', 'home.checkouts', 'card.orderedRegular', 'card.orderedTop');--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT "site_settings"."key", "target"."id", "site_settings"."value"
FROM "site_settings"
JOIN "sites" "source" ON "source"."id" = "site_settings"."site_id" AND "source"."slug" = 'stella-gel'
CROSS JOIN "sites" "target"
WHERE "target"."slug" = 'stella'
	AND "site_settings"."key" NOT LIKE 'pixels.%'
	AND "site_settings"."key" NOT IN ('contacts.addresses', 'home.visitors', 'home.checkouts', 'card.orderedRegular', 'card.orderedTop')
ON CONFLICT ("key", "site_id") DO UPDATE SET "value" = EXCLUDED."value";--> statement-breakpoint
DELETE FROM "visits" WHERE "site_id" = (SELECT "id" FROM "sites" WHERE "slug" = 'stella-gel');--> statement-breakpoint
DELETE FROM "sites" WHERE "slug" = 'stella-gel';
