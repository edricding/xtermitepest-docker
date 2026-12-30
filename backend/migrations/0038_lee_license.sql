INSERT INTO technician_licenses(user_id, license_no)
SELECT MIN(id), '89119' FROM users
WHERE BINARY name='Lee' AND role='staff' AND active=1
HAVING COUNT(*)=1
ON DUPLICATE KEY UPDATE license_no=license_no;
