CREATE TABLE "leads" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "leads_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"site_id" integer NOT NULL,
	"attempt_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"status" text DEFAULT 'new' NOT NULL,
	"name" text,
	"phone" text NOT NULL,
	"message" text NOT NULL,
	"page_url" text NOT NULL,
	"gateway_body" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leads_site_id_attempt_id_unique" UNIQUE("site_id","attempt_id"),
	CONSTRAINT "leads_kind_known" CHECK ("leads"."kind" in ('footer', 'chat')),
	CONSTRAINT "leads_status_known" CHECK ("leads"."status" in ('new', 'forwarded', 'failed'))
);
--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE no action ON UPDATE no action;