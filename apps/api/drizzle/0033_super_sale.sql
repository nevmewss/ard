CREATE TABLE "super_sale_products" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "super_sale_products_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"site_id" integer NOT NULL,
	"product_id" integer NOT NULL,
	"sale_price" integer NOT NULL,
	CONSTRAINT "super_sale_products_site_id_product_id_unique" UNIQUE("site_id","product_id")
);
--> statement-breakpoint
ALTER TABLE "order_lines" ADD COLUMN "sale" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "super_sale_products" ADD CONSTRAINT "super_sale_products_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "super_sale_products" ADD CONSTRAINT "super_sale_products_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT 'sale.timerMinutes', "id", '5'::jsonb FROM "sites" WHERE "slug" = 'lux-parfum'
ON CONFLICT DO NOTHING;
