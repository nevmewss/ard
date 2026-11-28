INSERT INTO "site_settings" ("key", "site_id", "value") VALUES
	('labels.custom', NULL, '""'::jsonb),
	('labels.customSections', NULL, '[]'::jsonb),
	('labels.volume', NULL, '"{число} мл"'::jsonb),
	('labels.volumeSections', NULL, '[]'::jsonb),
	('labels.longevity', NULL, '"Стійкість {число} год"'::jsonb),
	('labels.longevitySections', NULL, '[]'::jsonb),
	('labels.oils', NULL, '"{число}% масел"'::jsonb),
	('labels.oilsSections', NULL, '[]'::jsonb)
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT "own"."key", "sites"."id", "own"."value"::jsonb
FROM "sites"
JOIN (VALUES
	('labels.longevity', '"Стійкість {число} годин"'),
	('labels.oils', '"{число}% масла"')
) AS "own" ("key", "value") ON TRUE
WHERE "sites"."slug" = 'lux-parfum'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT "tile"."key", "sites"."id", "tile"."value"::jsonb
FROM "sites"
JOIN (VALUES
	('aromateka', 'labels.menuWomen', '"Від 139 грн"'),
	('aromateka', 'labels.menuMen', '"Від 136 грн"'),
	('aromateka', 'labels.menuUnisex', '"Від 137 грн"'),
	('aromateka', 'labels.menuMini', '"Від 29 грн"'),
	('aromateka', 'labels.menuMini10', '"Від 45 грн"'),
	('frensis', 'labels.menuWomen', '"Від 137 грн"'),
	('frensis', 'labels.menuMen', '"Від 133 грн"'),
	('frensis', 'labels.menuUnisex', '"Від 138 грн"'),
	('frensis', 'labels.menuMini', '"Від 29 грн"'),
	('frensis', 'labels.menuMini10', '"Від 45 грн"'),
	('stella', 'labels.menuWomen', '"Від 137 грн"'),
	('stella', 'labels.menuMen', '"Від 133 грн"'),
	('stella', 'labels.menuUnisex', '"Від 138 грн"'),
	('stella', 'labels.menuMini', '"Від 29 грн"'),
	('stella', 'labels.menuMini10', '"Від 46 грн"')
) AS "tile" ("slug", "key", "value") ON "tile"."slug" = "sites"."slug"
ON CONFLICT DO NOTHING;
