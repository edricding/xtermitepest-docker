CREATE TABLE customer_duplicate_confirmations (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    customer_id VARCHAR(64) NOT NULL,
    action ENUM('create','edit') NOT NULL,
    actor_id VARCHAR(64) NOT NULL,
    reason VARCHAR(500) NOT NULL,
    matched_customer_ids JSON NOT NULL,
    confirmed_at DATETIME NOT NULL,
    FOREIGN KEY (customer_id) REFERENCES customers(id),
    FOREIGN KEY (actor_id) REFERENCES users(id),
    INDEX ix_customer_duplicate_confirmations_customer (customer_id),
    INDEX ix_customer_duplicate_confirmations_actor (actor_id, confirmed_at)
)
