CREATE TABLE IF NOT EXISTS service_media (
    service_id VARCHAR(64) PRIMARY KEY,
    inspection_id VARCHAR(64) NOT NULL UNIQUE,
    document_id VARCHAR(64) UNIQUE,
    version CHAR(32) NOT NULL,
    FOREIGN KEY(service_id) REFERENCES services(id),
    FOREIGN KEY(inspection_id) REFERENCES inspections(id),
    FOREIGN KEY(document_id) REFERENCES documents(id)
)
