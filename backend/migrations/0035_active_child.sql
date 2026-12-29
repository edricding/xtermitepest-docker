-- NULL releases the slot without breaking the historical parent foreign key.
ALTER TABLE services
  ADD COLUMN active_slot TINYINT NULL DEFAULT 1,
  ADD UNIQUE INDEX one_active_child (parent_id, active_slot),
  DROP INDEX parent_id
