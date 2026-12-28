CREATE TABLE IF NOT EXISTS service_actions (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 service_id VARCHAR(64) NOT NULL,
 operation ENUM('reschedule','hold','resume','cancel') NOT NULL,
 management ENUM('rescheduled','held','cancelled','') NOT NULL,
 before_at DATETIME NOT NULL,
 after_at DATETIME NOT NULL,
 actor_id VARCHAR(64) NOT NULL,
 reason VARCHAR(500) NOT NULL,
 created_at DATETIME(6) NOT NULL,
 INDEX history(service_id,id),
 FOREIGN KEY (service_id) REFERENCES services(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
