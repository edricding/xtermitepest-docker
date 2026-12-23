CREATE TABLE IF NOT EXISTS inspection_links (
 inspection_id VARCHAR(64) PRIMARY KEY,
 token_hash BINARY(32) NOT NULL UNIQUE,
 expires_at DATETIME NOT NULL,
 completed BOOLEAN DEFAULT FALSE, recipient VARCHAR(320) NOT NULL,
 FOREIGN KEY (inspection_id) REFERENCES inspections(id)
)
