CREATE TABLE "admin_journal" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "admin_journal_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"account_id" integer NOT NULL,
	"login" text NOT NULL,
	"name" text NOT NULL,
	"action" text NOT NULL,
	"scope" text NOT NULL,
	"site_id" integer,
	"products" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "admin_journal_scope_known" CHECK ("admin_journal"."scope" in ('none', 'common', 'site')),
	CONSTRAINT "admin_journal_site_matches_scope" CHECK (("admin_journal"."scope" = 'site') = ("admin_journal"."site_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "admin_journal" ADD CONSTRAINT "admin_journal_account_id_admin_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."admin_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_journal" ADD CONSTRAINT "admin_journal_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_journal_created_at_idx" ON "admin_journal" USING btree ("created_at");