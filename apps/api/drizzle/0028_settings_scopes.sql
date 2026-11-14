INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT "common"."key", "sites"."id", "common"."value"
FROM "site_settings" "common"
CROSS JOIN "sites"
WHERE "common"."site_id" IS NULL
	AND "common"."key" IN ('home.visitors', 'home.checkouts', 'card.leftTop', 'card.leftRegular', 'card.orderedTop', 'card.orderedRegular', 'card.watchingTop', 'card.watchingRegular', 'contacts.addresses', 'cart.setPrice', 'description.oils', 'description.longevity')
	AND NOT EXISTS (
		SELECT 1 FROM "site_settings" "own"
		WHERE "own"."key" = "common"."key" AND "own"."site_id" = "sites"."id"
	);--> statement-breakpoint
DELETE FROM "site_settings"
WHERE "key" IN ('card.watchingTop', 'card.watchingRegular')
	AND "site_id" = (SELECT "id" FROM "sites" WHERE "slug" = 'best-parfum');--> statement-breakpoint
DELETE FROM "site_settings"
WHERE "site_id" IS NULL
	AND "key" IN ('home.visitors', 'home.checkouts', 'card.leftTop', 'card.leftRegular', 'card.orderedTop', 'card.orderedRegular', 'card.watchingTop', 'card.watchingRegular', 'contacts.addresses', 'cart.setPrice', 'description.oils', 'description.longevity');--> statement-breakpoint
DELETE FROM "site_settings"
WHERE "site_id" IS NOT NULL
	AND "key" IN ('contacts.phone1', 'contacts.phone2', 'contacts.viber', 'cart.bottleFee', 'cart.sprayFee', 'cart.packingFee', 'cart.fopDiscount', 'cart.setTitle', 'cart.setText');
