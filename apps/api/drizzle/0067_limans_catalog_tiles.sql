-- the red price texts are the ones of limans.shop (OpenCart) on the client's screenshot of 14.11, the pictures stay empty until the owner uploads his own
INSERT INTO "catalog_tiles" ("site_id", "key", "price_text")
SELECT s."id", t."key", t."price_text"
FROM "sites" s
CROSS JOIN (VALUES
  ('women', 'Від 129 грн'),
  ('men', 'Від 131 грн'),
  ('unisex', 'Від 126 грн'),
  ('mini', 'Від 29 грн'),
  ('mini10', 'Від 39 грн'),
  ('unusual', 'Від 121 грн'),
  ('sets', ''),
  ('spring-summer', ''),
  ('autumn-winter', ''),
  ('trail', ''),
  ('fresh', ''),
  ('sweet', '')
) AS t("key", "price_text")
WHERE s."slug" = 'limans'
ON CONFLICT ("site_id", "key") DO NOTHING;
