CREATE TABLE IF NOT EXISTS invoice_voids (
    invoice_id VARCHAR(64) PRIMARY KEY,
    actor VARCHAR(64) NOT NULL,
    restock BOOLEAN NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(invoice_id) REFERENCES invoices(id),
    FOREIGN KEY(actor) REFERENCES users(id)
)
