CREATE TABLE "cabinet_games_reports" (
	"day" text PRIMARY KEY NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL
);

--> statement-breakpoint
INSERT INTO "cabinet_games_reports" ("day") VALUES (to_char((now() AT TIME ZONE 'Europe/Kyiv')::date - 1, 'YYYY-MM-DD')) ON CONFLICT DO NOTHING;
