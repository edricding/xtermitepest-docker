CREATE OR REPLACE VIEW expense_finance_read AS
SELECT
    id AS expense_id,
    category,
    amount_cents,
    incurred,
    paid,
    CASE WHEN paid IS NULL THEN 'unpaid' ELSE 'paid' END AS payment_status,
    employee_id,
    service_id,
    created_by,
    created_at,
    updated_by,
    updated_at,
    version
FROM expenses
WHERE voided_at IS NULL
