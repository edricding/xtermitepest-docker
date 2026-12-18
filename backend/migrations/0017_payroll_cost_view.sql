CREATE OR REPLACE VIEW payroll_cost_read AS
SELECT
    CONCAT('payroll:',r.id) AS entry_key,
    'payroll' AS entry_type,
    r.id AS payroll_id,
    r.number,
    r.kind,
    r.employee_id,
    r.employee_no,
    r.employee_name,
    r.period_start,
    r.period_end,
    r.period_end AS attribution_date,
    r.payable_cents AS amount_cents,
    r.status AS record_status
FROM payroll_records r
WHERE r.status IN ('unpaid','paid','reversed')
UNION ALL
SELECT
    CONCAT('reversal:',a.payroll_id),
    'reversal',
    a.payroll_id,
    r.number,
    r.kind,
    r.employee_id,
    r.employee_no,
    r.employee_name,
    r.period_start,
    r.period_end,
    r.period_end,
    a.amount_cents,
    'reversal'
FROM payroll_adjustments a
JOIN payroll_records r ON r.id=a.payroll_id
