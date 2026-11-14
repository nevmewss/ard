CREATE TABLE "hit_positions" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "hit_positions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"site_id" integer,
	"product_id" integer NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "hit_positions_site_id_product_id_unique" UNIQUE NULLS NOT DISTINCT("site_id","product_id")
);
--> statement-breakpoint
ALTER TABLE "hit_positions" ADD CONSTRAINT "hit_positions_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hit_positions" ADD CONSTRAINT "hit_positions_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
INSERT INTO "hit_positions" ("site_id", "product_id", "position")
SELECT NULL, "products"."id", row_number() OVER (
	ORDER BY array_position("hits"."skus", "products"."sku"),
		CASE WHEN "products"."sku" ~ '^[0-9]+$' THEN "products"."sku"::numeric END,
		"products"."sku",
		"products"."id"
) - 1
FROM "products"
CROSS JOIN (VALUES (ARRAY['144', '54', '210', '201', '48', '50', '150', '378', '2', '4', '6', '32', '33', '61', '79', '95', '123', '124', '125', '186', '187', '204', '206', '211', '213', '216', '217', '222', '225', '227', '300', '400', '504']::text[])) AS "hits" ("skus")
WHERE "products"."is_active" AND ("products"."is_top" OR "products"."sku" = ANY ("hits"."skus"));
--> statement-breakpoint
-- the home page so far ignored site_products.is_top and took its 100 ml block from the app.config list
WITH "wanted" AS (
	SELECT "products"."id", "products"."is_top" AS "common",
		CASE
			WHEN "sections"."slug" IN ('women', 'men', 'unisex') THEN "products"."sku" = ANY (ARRAY['144', '54', '210', '201', '48', '50', '150', '378', '2', '4', '6', '32', '33', '61', '79', '95', '123', '124', '125', '186', '187', '204', '206', '211', '213', '216', '217', '222', '225', '227', '300', '400', '504']::text[])
			ELSE "products"."is_top"
		END AS "top"
	FROM "products"
	JOIN "sections" ON "sections"."id" = "products"."section_id"
	WHERE "products"."is_active"
)
UPDATE "site_products"
SET "is_top" = CASE WHEN "wanted"."top" = "wanted"."common" THEN NULL ELSE "wanted"."top" END
FROM "wanted"
WHERE "site_products"."product_id" = "wanted"."id"
	AND coalesce("site_products"."is_top", "wanted"."common") IS DISTINCT FROM "wanted"."top";
