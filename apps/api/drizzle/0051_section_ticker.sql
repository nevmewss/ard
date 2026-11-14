ALTER TABLE "site_products" ADD COLUMN "in_ticker" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "sites" ADD COLUMN "ticker_enabled" boolean DEFAULT true NOT NULL;