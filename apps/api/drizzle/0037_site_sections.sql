ALTER TABLE "site_products" DROP COLUMN "is_published";--> statement-breakpoint
INSERT INTO "sections" ("slug", "title") VALUES ('oils35', 'Парфуми 35 мл'), ('sets', 'Парфумовані набори') ON CONFLICT ("slug") DO NOTHING;
