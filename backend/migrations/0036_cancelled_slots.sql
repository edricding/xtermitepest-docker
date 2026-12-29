UPDATE services s JOIN service_actions a ON a.service_id=s.id AND a.operation='cancel'
SET s.active_slot=NULL WHERE s.parent_id IS NOT NULL AND s.active_slot IS NOT NULL
