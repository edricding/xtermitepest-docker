ALTER TABLE products
    ADD COLUMN low_stock_threshold INT UNSIGNED NULL,
    ADD COLUMN low_stock_version INT UNSIGNED NOT NULL DEFAULT 0
