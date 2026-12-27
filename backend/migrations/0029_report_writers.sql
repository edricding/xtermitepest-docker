CREATE TABLE IF NOT EXISTS report_writers (
 fingerprint CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 enabled BOOLEAN NOT NULL,
 granted_by VARCHAR(64) NOT NULL,
 changed_at DATETIME NOT NULL
) ENGINE=InnoDB