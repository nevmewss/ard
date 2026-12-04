-- 04.12.2026: EVELIN, a copy of stella for shower gels made the way EMILORA (parfumer-gel) was made from parfumer.
-- The client asked for "the same changes as EMILORA", so the site takes the state EMILORA has by now: its settings
-- (labels, short description, counters, premium set, addresses) and sections, the gel prices of EMILORA and the
-- perfume prices of stella. The pixels are left out: the client puts EVELIN's own in the admin. The photos of the gels
-- are files of EMILORA's own and are copied on the server with the files, not here.
INSERT INTO "sites" ("slug", "title") VALUES ('stella-gel', 'EVELIN') ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_products" ("site_id", "product_id", "price", "in_ticker")
SELECT "copy"."id", "site_products"."product_id", "site_products"."price", "site_products"."in_ticker"
FROM "site_products"
JOIN "sites" "source" ON "source"."id" = "site_products"."site_id"
JOIN "products" ON "products"."id" = "site_products"."product_id"
JOIN "sections" ON "sections"."id" = "products"."section_id"
CROSS JOIN "sites" "copy"
WHERE "copy"."slug" = 'stella-gel'
	AND "source"."slug" = CASE WHEN "sections"."slug" IN ('gel250', 'gel30') THEN 'parfumer-gel' ELSE 'stella' END
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT "site_settings"."key", "copy"."id", "site_settings"."value"
FROM "site_settings"
JOIN "sites" "source" ON "source"."id" = "site_settings"."site_id" AND "source"."slug" = 'parfumer-gel'
CROSS JOIN "sites" "copy"
WHERE "copy"."slug" = 'stella-gel' AND "site_settings"."key" NOT LIKE 'pixels.%'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_sections" ("site_id", "section_id", "enabled", "position", "menu_title", "menu_volume", "menu_note", "page_title")
SELECT "copy"."id", "site_sections"."section_id", "site_sections"."enabled", "site_sections"."position",
	"site_sections"."menu_title", "site_sections"."menu_volume", "site_sections"."menu_note", "site_sections"."page_title"
FROM "site_sections"
JOIN "sites" "source" ON "source"."id" = "site_sections"."site_id" AND "source"."slug" = 'parfumer-gel'
CROSS JOIN "sites" "copy"
WHERE "copy"."slug" = 'stella-gel'
ON CONFLICT DO NOTHING;
