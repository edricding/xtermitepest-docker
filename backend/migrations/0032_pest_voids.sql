CREATE TABLE IF NOT EXISTS pest_voids (
 document_id VARCHAR(64) PRIMARY KEY,
 service_id VARCHAR(64) NOT NULL,
 edition INT UNSIGNED NOT NULL,
 voided_by VARCHAR(64) NOT NULL,
 operator_name VARCHAR(160) NOT NULL,
 reason VARCHAR(500) NOT NULL,
 voided_at DATETIME(6) NOT NULL,
 UNIQUE KEY history(service_id,edition),
 FOREIGN KEY (document_id) REFERENCES documents(id),
 FOREIGN KEY (service_id) REFERENCES services(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
