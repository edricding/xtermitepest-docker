ALTER TABLE notifications
    ADD COLUMN kind VARCHAR(40) NULL AFTER event_key,
    ADD COLUMN subject_id VARCHAR(64) NULL AFTER kind,
    ADD COLUMN resolved_at DATETIME NULL AFTER read_at,
    ADD INDEX idx_notifications_inbox (user_id, created_at, id),
    ADD INDEX idx_notifications_pending (user_id, resolved_at, read_at),
    ADD INDEX idx_notifications_subject (kind, subject_id, resolved_at)
