CREATE TABLE "site_sections" (
	"site_id" integer NOT NULL,
	"section_id" integer NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"position" integer NOT NULL,
	"menu_title" text NOT NULL,
	"menu_volume" text NOT NULL,
	"menu_note" text DEFAULT '' NOT NULL,
	"page_title" text NOT NULL,
	CONSTRAINT "site_sections_site_id_section_id_pk" PRIMARY KEY("site_id","section_id")
);
--> statement-breakpoint
ALTER TABLE "site_sections" ADD CONSTRAINT "site_sections_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_sections" ADD CONSTRAINT "site_sections_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE no action ON UPDATE no action;