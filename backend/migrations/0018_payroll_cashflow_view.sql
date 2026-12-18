CREATE OR REPLACE VIEW payroll_cashflow_read AS
SELECT
    r.id AS payroll_id,
    r.number,
    r.kind,
    r.employee_id,
    r.employee_no,
    r.employee_name,
    r.period_start,
    r.period_end,
    r.payment_date AS cash_date,
    r.payment_method AS method,
    r.payment_reference AS reference_no,
    r.paid_cents AS amount_cents,
    r.paid_at AS recorded_at,
    r.paid_by AS actor
FROM payroll_records r
WHERE r.paid_at IS NOT NULL
  AND r.paid_cents > 0
  AND r.status IN ('paid','reversed')
