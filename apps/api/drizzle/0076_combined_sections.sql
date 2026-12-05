-- 05.12.2026, owner: EVELIN gets a section "Парфуми 100 мл" that takes the women, men and unisex 100 ml perfumes
-- by itself and has its own tile in the bottom menu; the three sections stay and are switched one by one as before.
-- A combined section has no products of its own, `parts` lists the sections whose products it shows.
ALTER TABLE "sections" ADD COLUMN "parts" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
INSERT INTO "sections" ("slug", "title", "parts") VALUES ('perfume100', 'Парфуми 100 мл', ARRAY['women', 'men', 'unisex'])
ON CONFLICT ("slug") DO NOTHING;--> statement-breakpoint
-- on EVELIN it stands after the three 100 ml sections, switched off until the owner switches it on in the admin
UPDATE "site_sections" SET "position" = "position" + 1
WHERE "site_id" = (SELECT "id" FROM "sites" WHERE "slug" = 'stella')
	AND "position" > (
		SELECT max("site_sections"."position") FROM "site_sections"
		JOIN "sections" ON "sections"."id" = "site_sections"."section_id"
		WHERE "site_sections"."site_id" = (SELECT "id" FROM "sites" WHERE "slug" = 'stella')
			AND "sections"."slug" IN ('women', 'men', 'unisex')
	);--> statement-breakpoint
INSERT INTO "site_sections" ("site_id", "section_id", "enabled", "position", "menu_title", "menu_volume", "menu_note", "page_title")
SELECT "sites"."id", "sections"."id", false,
	coalesce((
		SELECT max("site_sections"."position") + 1 FROM "site_sections"
		JOIN "sections" "part" ON "part"."id" = "site_sections"."section_id"
		WHERE "site_sections"."site_id" = "sites"."id" AND "part"."slug" IN ('women', 'men', 'unisex')
	), 0),
	'Парфуми', '100 мл', '', 'ПАРФУМИ 100 МЛ'
FROM "sites" CROSS JOIN "sections"
WHERE "sites"."slug" = 'stella' AND "sections"."slug" = 'perfume100'
ON CONFLICT DO NOTHING;
