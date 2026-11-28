DROP TABLE "admin_logins" CASCADE;--> statement-breakpoint
DROP TABLE "deleted_records" CASCADE;--> statement-breakpoint
ALTER TABLE "admin_accounts" DROP COLUMN "is_super";--> statement-breakpoint
ALTER TABLE "admin_accounts" DROP COLUMN "last_seen_at";