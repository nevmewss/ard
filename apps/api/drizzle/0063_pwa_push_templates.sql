CREATE TABLE "push_deliveries" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "push_deliveries_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"template_id" integer NOT NULL,
	"slot" timestamp with time zone NOT NULL,
	"site_id" integer NOT NULL,
	"browser_id" uuid NOT NULL,
	"subscription_id" integer NOT NULL,
	"offer_kind" text NOT NULL,
	"gift_ml" integer,
	"discount_percent" integer,
	"token" text NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	"opened_at" timestamp with time zone,
	"wheel_ml" integer,
	"order_id" integer,
	CONSTRAINT "push_deliveries_token_unique" UNIQUE("token"),
	CONSTRAINT "push_deliveries_template_id_slot_site_id_browser_id_unique" UNIQUE("template_id","slot","site_id","browser_id"),
	CONSTRAINT "push_deliveries_status_known" CHECK ("push_deliveries"."status" in ('sending', 'sent', 'failed', 'gone', 'unknown'))
);
--> statement-breakpoint
CREATE TABLE "push_templates" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "push_templates_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"title" text NOT NULL,
	"body" text NOT NULL,
	"image" text,
	"offer_kind" text NOT NULL,
	"gift_ml" integer,
	"discount_percent" integer,
	"schedule_kind" text,
	"send_at" timestamp with time zone,
	"daily_time" text,
	"delay_hours" integer,
	"enabled" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "push_templates_offer_kind_known" CHECK ("push_templates"."offer_kind" in ('gift', 'discount', 'delivery', 'wheel', 'none')),
	CONSTRAINT "push_templates_gift_ml_known" CHECK ("push_templates"."gift_ml" in (5, 10, 100)),
	CONSTRAINT "push_templates_discount_percent_range" CHECK ("push_templates"."discount_percent" between 1 and 99),
	CONSTRAINT "push_templates_schedule_kind_known" CHECK ("push_templates"."schedule_kind" in ('once', 'daily', 'after_consent')),
	CONSTRAINT "push_templates_daily_time_format" CHECK ("push_templates"."daily_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
	CONSTRAINT "push_templates_delay_hours_not_negative" CHECK ("push_templates"."delay_hours" >= 0)
);
--> statement-breakpoint
ALTER TABLE "push_deliveries" ADD CONSTRAINT "push_deliveries_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_deliveries" ADD CONSTRAINT "push_deliveries_subscription_id_push_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."push_subscriptions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "push_deliveries_site_browser_idx" ON "push_deliveries" USING btree ("site_id","browser_id");
--> statement-breakpoint
INSERT INTO "push_templates" ("title", "body", "offer_kind", "gift_ml", "discount_percent", "schedule_kind", "daily_time", "delay_hours", "enabled") VALUES
	('Подарок 5 мл, через час после подписки', 'Вітаємо! Для вас подарунок у {site} - 5 мл парфумів. Натисніть, щоб забрати', 'gift', 5, NULL, 'after_consent', NULL, 1, true),
	('Подарок 10 мл', 'Для вас подарунок у {site} - 10 мл парфумів. Натисніть, щоб забрати', 'gift', 10, NULL, 'daily', '11:00', NULL, false),
	('Подарок 100 мл', 'Для вас подарунок у {site} - 100 мл парфумів. Натисніть, щоб забрати', 'gift', 100, NULL, 'daily', '12:00', NULL, false),
	('Бесплатная доставка', 'Безкоштовна доставка на ваше замовлення у {site}. Натисніть, щоб скористатися', 'delivery', NULL, NULL, 'daily', '13:00', NULL, false),
	('Скидка 10%', 'Знижка 10% на все у {site}. Натисніть, щоб скористатися', 'discount', NULL, 10, 'daily', '14:00', NULL, false),
	('Скидка 20%', 'Знижка 20% на все у {site}. Натисніть, щоб скористатися', 'discount', NULL, 20, 'daily', '15:00', NULL, false),
	('Распродажа', 'Розпродаж у {site}: вигідні ціни на улюблені аромати. Заходьте', 'none', NULL, NULL, 'daily', '16:00', NULL, false),
	('Новинки', 'Новинки у {site}: нові аромати вже на сайті. Заходьте подивитися', 'none', NULL, NULL, 'daily', '17:00', NULL, false),
	('Крути барабан', 'Крутіть барабан у {site} та вигравайте подарунок. Натисніть, щоб зіграти', 'wheel', NULL, NULL, 'daily', '18:00', NULL, false),
	('Цены снижены', 'Ціни знижено у {site}. Заходьте, поки вони діють', 'none', NULL, NULL, 'daily', '19:00', NULL, false);
