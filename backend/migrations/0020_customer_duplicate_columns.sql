ALTER TABLE customers
    ADD COLUMN phone_normalized VARCHAR(32) NULL AFTER phone,
    ADD COLUMN email_normalized VARCHAR(254) NULL AFTER email
