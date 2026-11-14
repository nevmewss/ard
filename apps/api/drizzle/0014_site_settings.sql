CREATE TABLE "site_settings" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "site_settings_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"key" text NOT NULL,
	"site_id" integer,
	"value" jsonb NOT NULL,
	CONSTRAINT "site_settings_key_site_id_unique" UNIQUE NULLS NOT DISTINCT("key","site_id")
);
--> statement-breakpoint
ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value") VALUES
	('home.visitors', NULL, '{"min":925,"max":1100}'::jsonb),
	('home.checkouts', NULL, '{"min":115,"max":135}'::jsonb),
	('card.leftTop', NULL, '{"min":4,"max":8}'::jsonb),
	('card.leftRegular', NULL, '{"min":6,"max":13}'::jsonb),
	('card.orderedTop', NULL, '{"min":70000,"max":85000}'::jsonb),
	('card.orderedRegular', NULL, '{"min":30000,"max":40000}'::jsonb),
	('card.watchingOn', NULL, 'true'::jsonb),
	('card.watchingTop', NULL, '{"min":20,"max":30}'::jsonb),
	('card.watchingRegular', NULL, '{"min":5,"max":10}'::jsonb);
--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT "seed"."key", "sites"."id", "seed"."value"
FROM "sites"
CROSS JOIN (VALUES
	('home.visitors', '{"min":803,"max":842}'::jsonb),
	('home.checkouts', '{"min":58,"max":110}'::jsonb),
	('card.leftTop', '{"min":7,"max":11}'::jsonb),
	('card.leftRegular', '{"min":11,"max":17}'::jsonb),
	('card.orderedTop', '{"min":5500,"max":8800}'::jsonb),
	('card.orderedRegular', '{"min":3850,"max":4950}'::jsonb),
	('card.watchingOn', 'false'::jsonb)
) AS "seed" ("key", "value")
WHERE "sites"."slug" = 'best-parfum';
