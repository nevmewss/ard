CREATE TABLE "novelty_products" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "novelty_products_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"site_id" integer NOT NULL,
	"product_id" integer NOT NULL,
	CONSTRAINT "novelty_products_site_id_product_id_unique" UNIQUE("site_id","product_id")
);
--> statement-breakpoint
ALTER TABLE "sites" ADD COLUMN "novelty_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "novelty_products" ADD CONSTRAINT "novelty_products_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "novelty_products" ADD CONSTRAINT "novelty_products_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;