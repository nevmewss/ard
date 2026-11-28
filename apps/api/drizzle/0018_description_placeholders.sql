UPDATE "products"
SET "description_html" = regexp_replace("description_html", 'Масла - [0-9]+%', 'Масла - {масла}%', 'g')
WHERE "description_html" ~ 'Масла - [0-9]+%';
--> statement-breakpoint
UPDATE "site_products"
SET "description_html" = regexp_replace("description_html", 'Масла - [0-9]+%', 'Масла - {масла}%', 'g')
WHERE "description_html" ~ 'Масла - [0-9]+%';
