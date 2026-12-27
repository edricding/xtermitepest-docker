CREATE TABLE IF NOT EXISTS report_updates (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 fingerprint CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 change_id CHAR(36) CHARACTER SET ascii NOT NULL,
 received_at DATETIME NOT NULL,
 content JSON NOT NULL,
 UNIQUE KEY once_per_writer (fingerprint,change_id),
 KEY writer_time (fingerprint,received_at),
 FOREIGN KEY (fingerprint) REFERENCES report_writers(fingerprint)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4