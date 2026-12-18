CREATE TABLE IF NOT EXISTS payroll_items (
    parent_id BIGINT NOT NULL,
    line_no INT UNSIGNED NOT NULL,
    kind VARCHAR(16) NOT NULL,
    amount_cents BIGINT NOT NULL,
    hours DECIMAL(8,2) NULL,
    rate_cents BIGINT UNSIGNED NULL,
    PRIMARY KEY (parent_id, line_no),
    UNIQUE KEY uq_payroll_component (parent_id, kind),
    FOREIGN KEY (parent_id) REFERENCES payroll_records(id)
)
