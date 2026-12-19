ALTER TABLE customers
    ADD INDEX ix_customers_phone_normalized (phone_normalized),
    ADD INDEX ix_customers_email_normalized (email_normalized)
