ALTER TABLE "products" DROP CONSTRAINT "products_old_price_above_price";--> statement-breakpoint
ALTER TABLE "site_products" DROP CONSTRAINT "site_products_old_price_above_price";--> statement-breakpoint
INSERT INTO "site_products" ("site_id", "product_id", "is_published", "price")
SELECT "sites"."id", "products"."id", false, "products"."price"
FROM "products"
CROSS JOIN "sites"
WHERE NOT EXISTS (
	SELECT 1 FROM "site_products"
	WHERE "site_products"."site_id" = "sites"."id" AND "site_products"."product_id" = "products"."id"
);--> statement-breakpoint
UPDATE "site_products" SET "price" = "products"."price"
FROM "products"
WHERE "site_products"."product_id" = "products"."id" AND "site_products"."price" IS NULL;--> statement-breakpoint
UPDATE "site_products" SET "is_published" = false
FROM "products"
WHERE "site_products"."product_id" = "products"."id" AND NOT "products"."is_published";--> statement-breakpoint
DELETE FROM "hit_positions" WHERE "site_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "hit_positions" DROP CONSTRAINT "hit_positions_site_id_product_id_unique";--> statement-breakpoint
ALTER TABLE "hit_positions" DROP CONSTRAINT "hit_positions_site_id_sites_id_fk";
--> statement-breakpoint
ALTER TABLE "site_products" ALTER COLUMN "price" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "hit_positions" DROP COLUMN "site_id";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "price";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "old_price";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "is_published";--> statement-breakpoint
ALTER TABLE "site_products" DROP COLUMN "title";--> statement-breakpoint
ALTER TABLE "site_products" DROP COLUMN "description_html";--> statement-breakpoint
ALTER TABLE "site_products" DROP COLUMN "old_price";--> statement-breakpoint
ALTER TABLE "site_products" DROP COLUMN "is_top";--> statement-breakpoint
ALTER TABLE "hit_positions" ADD CONSTRAINT "hit_positions_product_id_unique" UNIQUE("product_id");
