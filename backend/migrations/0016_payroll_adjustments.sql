CREATE TABLE IF NOT EXISTS payroll_adjustments (
    payroll_id BIGINT PRIMARY KEY,
    amount_cents BIGINT NOT NULL,
    reason VARCHAR(500) NOT NULL,
    actor VARCHAR(64) NOT NULL,
    created_at DATETIME NOT NULL,
    FOREIGN KEY (payroll_id) REFERENCES payroll_records(id),
    FOREIGN KEY (actor) REFERENCES users(id)
)
