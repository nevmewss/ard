CREATE TABLE "pwa_installs" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "pwa_installs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"site_id" integer NOT NULL,
	"browser_id" uuid NOT NULL,
	"platform" text NOT NULL,
	"pressed_at" timestamp with time zone,
	"inapp_hint_at" timestamp with time zone,
	"prompt_result" text,
	"prompt_at" timestamp with time zone,
	"installed_at" timestamp with time zone,
	"first_open_at" timestamp with time zone,
	"registered_at" timestamp with time zone,
	"name" text,
	"phone" text,
	"push_state" text,
	"push_state_at" timestamp with time zone,
	"granted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pwa_installs_site_id_browser_id_unique" UNIQUE("site_id","browser_id"),
	CONSTRAINT "pwa_installs_platform_known" CHECK ("pwa_installs"."platform" in ('android', 'ios', 'other')),
	CONSTRAINT "pwa_installs_prompt_result_known" CHECK ("pwa_installs"."prompt_result" in ('accepted', 'dismissed')),
	CONSTRAINT "pwa_installs_push_state_known" CHECK ("pwa_installs"."push_state" in ('granted', 'denied', 'default'))
);
--> statement-breakpoint
CREATE TABLE "pwa_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"name_field" boolean DEFAULT true NOT NULL,
	"phone_field" boolean DEFAULT false NOT NULL,
	"install_place" text DEFAULT 'top' NOT NULL,
	CONSTRAINT "pwa_settings_single_row" CHECK ("pwa_settings"."id" = 1),
	CONSTRAINT "pwa_settings_install_place_known" CHECK ("pwa_settings"."install_place" in ('top', 'bottom'))
);
--> statement-breakpoint
ALTER TABLE "pwa_installs" ADD CONSTRAINT "pwa_installs_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
INSERT INTO "pwa_settings" ("id") VALUES (1);
