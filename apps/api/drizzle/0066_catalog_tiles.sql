CREATE TABLE "catalog_tiles" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "catalog_tiles_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"site_id" integer NOT NULL,
	"key" text NOT NULL,
	"image" text,
	"price_text" text DEFAULT '' NOT NULL,
	CONSTRAINT "catalog_tiles_site_id_key_unique" UNIQUE("site_id","key")
);
--> statement-breakpoint
ALTER TABLE "catalog_tiles" ADD CONSTRAINT "catalog_tiles_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;