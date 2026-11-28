INSERT INTO "site_settings" ("key", "site_id", "value")
SELECT "pixel"."key", "sites"."id", "pixel"."value"::jsonb
FROM "sites"
JOIN (VALUES
	('parfumer', 'pixels.meta', '["1104238154433554"]'),
	('beauty', 'pixels.meta', '["1104238154433554"]'),
	('best-parfum', 'pixels.meta', '["1104238154433554"]'),
	('lux-parfum', 'pixels.meta', '["1104238154433554"]'),
	('top-parfum', 'pixels.meta', '["1104238154433554"]'),
	('one-parfum', 'pixels.meta', '["1104238154433554", "1413855910857120"]'),
	('aroma-parfum', 'pixels.meta', '["1104238154433554", "1413855910857120"]'),
	('aromateka', 'pixels.meta', '["1104238154433554", "1413855910857120"]'),
	('parfumer', 'pixels.tiktok', '["DAHF0DRC77U250DBOL5G", "DAP9T13C77U9P1Q6CHT0", "DB92VAJC77U57RLA36NG"]'),
	('beauty', 'pixels.tiktok', '["DAHF0DRC77U250DBOL5G", "DAP9T13C77U9P1Q6CHT0", "DB92VAJC77U57RLA36NG"]'),
	('best-parfum', 'pixels.tiktok', '["DAHF0DRC77U250DBOL5G", "DAP9T13C77U9P1Q6CHT0", "DB92VAJC77U57RLA36NG"]'),
	('lux-parfum', 'pixels.tiktok', '["DAHF0DRC77U250DBOL5G", "DAP9T13C77U9P1Q6CHT0", "DB92VAJC77U57RLA36NG"]'),
	('top-parfum', 'pixels.tiktok', '["DAHF0DRC77U250DBOL5G", "DAP9T13C77U9P1Q6CHT0", "DB92VAJC77U57RLA36NG"]'),
	('one-parfum', 'pixels.tiktok', '["D9DT7KRC77UBS5FSGIBG", "DAHF0DRC77U250DBOL5G"]'),
	('aroma-parfum', 'pixels.tiktok', '["D9DT7KRC77UBS5FSGIBG", "DAHF0DRC77U250DBOL5G"]'),
	('aromateka', 'pixels.tiktok', '["D9DT7KRC77UBS5FSGIBG", "DAHF0DRC77U250DBOL5G"]')
) AS "pixel" ("slug", "key", "value") ON "pixel"."slug" = "sites"."slug"
ON CONFLICT DO NOTHING;
