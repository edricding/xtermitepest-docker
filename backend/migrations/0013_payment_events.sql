ALTER TABLE payments
    ADD COLUMN kind ENUM('receipt','refund') NOT NULL DEFAULT 'receipt',
    ADD COLUMN business_date DATE NULL,
    ADD COLUMN memo VARCHAR(500) NULL,
    ADD COLUMN request_key CHAR(36) NULL,
    ADD COLUMN request_hash BINARY(32) NULL,
    ADD UNIQUE KEY uq_payment_request (invoice_id,request_key),
    ADD INDEX idx_payment_date (business_date,kind),
    ADD INDEX idx_payment_balance (invoice_id,kind)
