CREATE TABLE IF NOT EXISTS site_visits (
 service_id VARCHAR(64) PRIMARY KEY,
 version CHAR(32) NOT NULL,
 snapshot JSON,
 document_id VARCHAR(64),
 started_at DATETIME(6),
 started_by VARCHAR(64),
 history JSON NOT NULL,
 FOREIGN KEY(service_id) REFERENCES services(id),
 FOREIGN KEY(document_id) REFERENCES documents(id)
);
