ALTER TABLE "orders" ADD COLUMN "opencart" text;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_opencart_known" CHECK ("orders"."opencart" in ('created', 'test', 'skipped', 'failed', 'unknown'));--> statement-breakpoint
UPDATE "orders" SET "opencart" = CASE
  WHEN "gateway_body"->>'env' = 'test' THEN 'test'
  WHEN "order_number" LIKE 'T-%' THEN 'failed'
  WHEN "order_number" IS NULL OR "order_number" = '' THEN 'unknown'
  ELSE 'created'
END WHERE "status" = 'forwarded';
