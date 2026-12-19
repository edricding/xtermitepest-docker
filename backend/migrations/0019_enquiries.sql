CREATE TABLE enquiries (
 id CHAR(36) PRIMARY KEY,
 title VARCHAR(60) NOT NULL, phone VARCHAR(32) NOT NULL,
 email VARCHAR(200) NOT NULL, address VARCHAR(240) NOT NULL, message TEXT NOT NULL,
 created_at DATETIME NOT NULL, handled_at DATETIME NULL, handled_by VARCHAR(64),
 customer_id VARCHAR(64), delivery ENUM('pending','accepted','failed') NOT NULL DEFAULT 'pending',
 FOREIGN KEY (customer_id) REFERENCES customers(id),
 INDEX inbox (created_at,id)
);
