CREATE TABLE "cabinet_sessions" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "cabinet_sessions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"token_hash" text NOT NULL,
	"site_id" integer NOT NULL,
	"phone9" text NOT NULL,
	"opencart_token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cabinet_sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "cabinet_wins" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "cabinet_wins_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"phone9" text NOT NULL,
	"site_id" integer NOT NULL,
	"month" text NOT NULL,
	"volume_ml" integer NOT NULL,
	"order_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cabinet_wins_phone9_site_id_month_unique" UNIQUE("phone9","site_id","month"),
	CONSTRAINT "cabinet_wins_volume_known" CHECK ("cabinet_wins"."volume_ml" in (5, 10, 100))
);
--> statement-breakpoint
ALTER TABLE "cabinet_sessions" ADD CONSTRAINT "cabinet_sessions_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cabinet_wins" ADD CONSTRAINT "cabinet_wins_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cabinet_sessions_expires_at_idx" ON "cabinet_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "cabinet_wins_order_id_idx" ON "cabinet_wins" USING btree ("order_id");