CREATE TABLE IF NOT EXISTS quote_voids (
 inspection_id VARCHAR(64) PRIMARY KEY,
 service_id VARCHAR(64) NOT NULL,
 document_id VARCHAR(64) NOT NULL UNIQUE,
 voided_by VARCHAR(64) NOT NULL,
 operator_name VARCHAR(160) NOT NULL,
 reason VARCHAR(500) NOT NULL,
 voided_at DATETIME(6) NOT NULL,
 INDEX history(service_id,voided_at),
 FOREIGN KEY (inspection_id) REFERENCES inspections(id),
 FOREIGN KEY (document_id) REFERENCES documents(id),
 FOREIGN KEY (service_id) REFERENCES services(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
