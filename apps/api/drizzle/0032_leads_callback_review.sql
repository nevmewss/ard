ALTER TABLE "leads" DROP CONSTRAINT "leads_kind_known";--> statement-breakpoint
ALTER TABLE "leads" ALTER COLUMN "phone" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_kind_known" CHECK ("leads"."kind" in ('footer', 'chat', 'director', 'replace', 'callback', 'review'));