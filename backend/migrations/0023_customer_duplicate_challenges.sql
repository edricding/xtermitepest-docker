CREATE TABLE customer_duplicate_challenges (
    token_hash BINARY(32) PRIMARY KEY,
    actor_id VARCHAR(64) NOT NULL,
    action ENUM('create','edit') NOT NULL,
    target_id VARCHAR(64) NULL,
    phone_normalized VARCHAR(32) NULL,
    email_normalized VARCHAR(254) NULL,
    match_digest CHAR(64) NOT NULL,
    input_digest CHAR(64) NOT NULL,
    created_at DATETIME NOT NULL,
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL,
    FOREIGN KEY (actor_id) REFERENCES users(id),
    FOREIGN KEY (target_id) REFERENCES customers(id),
    INDEX ix_customer_duplicate_challenges_expiry (expires_at),
    INDEX ix_customer_duplicate_challenges_actor (actor_id, created_at)
)
