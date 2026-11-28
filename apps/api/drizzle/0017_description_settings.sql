INSERT INTO "site_settings" ("key", "site_id", "value") VALUES
	('description.oils', NULL, '35'::jsonb),
	('description.longevity', NULL, '28'::jsonb);
--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT "seed"."key", "sites"."id", "seed"."value"
FROM "sites"
CROSS JOIN (VALUES
	('description.oils', '40'::jsonb),
	('description.longevity', '24'::jsonb)
) AS "seed" ("key", "value")
WHERE "sites"."slug" = 'best-parfum';
