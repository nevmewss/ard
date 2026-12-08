ALTER TABLE "push_deliveries" DROP CONSTRAINT "push_deliveries_gift_ml_known";--> statement-breakpoint
ALTER TABLE "push_deliveries" DROP CONSTRAINT "push_deliveries_gift_ml_matches_kind";--> statement-breakpoint
ALTER TABLE "push_templates" DROP CONSTRAINT "push_templates_gift_ml_known";--> statement-breakpoint
ALTER TABLE "push_templates" DROP CONSTRAINT "push_templates_gift_ml_matches_kind";--> statement-breakpoint
ALTER TABLE "push_deliveries" ADD COLUMN "gifts" integer[];--> statement-breakpoint
ALTER TABLE "push_templates" ADD COLUMN "gifts" integer[];--> statement-breakpoint
-- one bottle of the old single volume becomes a list of one (owner 08.12: any number of gifts)
UPDATE "push_templates" SET "gifts" = ARRAY["gift_ml"] WHERE "gift_ml" IS NOT NULL;--> statement-breakpoint
UPDATE "push_deliveries" SET "gifts" = ARRAY["gift_ml"] WHERE "gift_ml" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "push_deliveries" ADD CONSTRAINT "push_deliveries_gifts_known" CHECK ("push_deliveries"."gifts" <@ array[5, 10, 100] and cardinality("push_deliveries"."gifts") <= 30);--> statement-breakpoint
ALTER TABLE "push_deliveries" ADD CONSTRAINT "push_deliveries_gifts_match_kind" CHECK (("push_deliveries"."offer_kind" = 'gift') = (coalesce(cardinality("push_deliveries"."gifts"), 0) > 0));--> statement-breakpoint
ALTER TABLE "push_templates" ADD CONSTRAINT "push_templates_gifts_known" CHECK ("push_templates"."gifts" <@ array[5, 10, 100] and cardinality("push_templates"."gifts") <= 30);--> statement-breakpoint
ALTER TABLE "push_templates" ADD CONSTRAINT "push_templates_gifts_match_kind" CHECK (("push_templates"."offer_kind" = 'gift') = (coalesce(cardinality("push_templates"."gifts"), 0) > 0));