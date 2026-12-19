WITH normalized AS (
    SELECT id, REGEXP_REPLACE(TRIM(phone), '[[:space:].()-]', '') AS compact
    FROM customers
)
UPDATE customers c
JOIN normalized n ON n.id = c.id
SET c.phone_normalized = CASE
        WHEN n.compact REGEXP '^[+]61[0-9]+$' THEN
            CASE
                WHEN REGEXP_LIKE(REGEXP_REPLACE(SUBSTRING(n.compact, 4), '^0', ''), '^([2-478][0-9]{8}|13[0-9]{4}|1[38]00[0-9]{6})$')
                    THEN CONCAT('+61', REGEXP_REPLACE(SUBSTRING(n.compact, 4), '^0', ''))
                ELSE NULL
            END
        WHEN n.compact REGEXP '^0061[0-9]+$' THEN
            CASE
                WHEN REGEXP_LIKE(REGEXP_REPLACE(SUBSTRING(n.compact, 5), '^0', ''), '^([2-478][0-9]{8}|13[0-9]{4}|1[38]00[0-9]{6})$')
                    THEN CONCAT('+61', REGEXP_REPLACE(SUBSTRING(n.compact, 5), '^0', ''))
                ELSE NULL
            END
        WHEN n.compact REGEXP '^0[2-478][0-9]{8}$' THEN CONCAT('+61', SUBSTRING(n.compact, 2))
        WHEN n.compact REGEXP '^(13[0-9]{4}|1[38]00[0-9]{6})$' THEN CONCAT('+61', n.compact)
        WHEN n.compact REGEXP '^[+][0-9]{8,15}$' THEN n.compact
        WHEN n.compact REGEXP '^[1-9][0-9]{7,14}$' THEN n.compact
        ELSE NULL
    END,
    c.email_normalized = NULLIF(LOWER(TRIM(c.email)), '')
