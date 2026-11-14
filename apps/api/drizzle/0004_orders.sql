CREATE TABLE "order_lines" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "order_lines_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"order_id" integer NOT NULL,
	"product_id" integer,
	"kind" text NOT NULL,
	"sku" text NOT NULL,
	"title" text NOT NULL,
	"price" integer NOT NULL,
	"quantity" integer NOT NULL,
	CONSTRAINT "order_lines_kind_known" CHECK ("order_lines"."kind" in ('product', 'prize', 'premium_set'))
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "orders_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"site_id" integer NOT NULL,
	"attempt_id" uuid NOT NULL,
	"status" text DEFAULT 'new' NOT NULL,
	"order_number" text,
	"name" text NOT NULL,
	"surname" text NOT NULL,
	"phone" text NOT NULL,
	"area" text NOT NULL,
	"city" text NOT NULL,
	"warehouse" text NOT NULL,
	"comment" text NOT NULL,
	"premium_set" boolean NOT NULL,
	"fop" boolean NOT NULL,
	"bottle" integer NOT NULL,
	"spray" integer NOT NULL,
	"packing" integer NOT NULL,
	"fop_discount" integer NOT NULL,
	"total" integer NOT NULL,
	"payment_screenshot" text,
	"attribution" jsonb NOT NULL,
	"page_url" text NOT NULL,
	"gateway_body" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orders_site_id_attempt_id_unique" UNIQUE("site_id","attempt_id"),
	CONSTRAINT "orders_status_known" CHECK ("orders"."status" in ('new', 'forwarded', 'failed'))
);
--> statement-breakpoint
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE no action ON UPDATE no action;