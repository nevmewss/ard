INSERT INTO "site_settings" ("key", "site_id", "value") VALUES
	('contacts.phone1', NULL, '"+38 063 581 84 20"'::jsonb),
	('contacts.phone2', NULL, '"+38 063 61 25 989"'::jsonb),
	('contacts.hours', NULL, '"Час роботи 09:00–21:00"'::jsonb),
	('contacts.viber', NULL, '"+38 097 785 94 36"'::jsonb),
	('contacts.addresses', NULL, '[{"name": "Головний офіс", "line": "м. Київ БЦ Гулівер оф. 546"}, {"name": "Склад Харків", "line": "Провулок Подільський 7"}, {"name": "Склад Одеса", "line": "Проспект Лесі Українки 11"}, {"name": "Склад Дніпро", "line": "Вул. Барикадна 15А"}]'::jsonb);
--> statement-breakpoint
INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT "seed"."key", "sites"."id", "seed"."value"
FROM "sites"
CROSS JOIN (VALUES
	('contacts.addresses', '[{"name": "Головний офіс", "line": "м. Київ, вул. Болсуновська, 13–15"}, {"name": "Склад Харків", "line": "просп. Аерокосмічний, 183А"}, {"name": "Склад Одеса", "line": "вул. Василя Стуса, 2/1"}, {"name": "Склад Дніпро", "line": "просп. Богдана Хмельницького, 122"}]'::jsonb)
) AS "seed" ("key", "value")
WHERE "sites"."slug" = 'best-parfum';
