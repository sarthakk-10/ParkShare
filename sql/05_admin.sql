-- Existing feedback and reports were all written by drivers.
ALTER TABLE users
  ADD account_state ENUM('active','flagged','suspended','deleted') NOT NULL DEFAULT 'active',
  ADD session_version INT UNSIGNED NOT NULL DEFAULT 0,
  ADD CONSTRAINT protect_admin CHECK (role <> 'admin' OR account_state='active');
CREATE TABLE account_events (
  id INT AUTO_INCREMENT PRIMARY KEY,
  account_id INT NOT NULL, admin_id INT NOT NULL,
  previous_state ENUM('active','flagged','suspended','deleted') NOT NULL,
  new_state ENUM('active','flagged','suspended','deleted') NOT NULL,
  reason VARCHAR(500) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(account_id) REFERENCES users(id),
  FOREIGN KEY(admin_id) REFERENCES users(id),
  CHECK(account_id<>admin_id AND new_state<>previous_state AND CHAR_LENGTH(TRIM(reason))>0),
  INDEX account_history(account_id,id)
);
CREATE TABLE cancellations (
  booking_id INT PRIMARY KEY, actor_id INT NOT NULL, reason VARCHAR(500) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(booking_id) REFERENCES bookings(id),
  FOREIGN KEY(actor_id) REFERENCES users(id)
);
ALTER TABLE reviews
  ADD author_role ENUM('driver','owner') NOT NULL DEFAULT 'driver',
  DROP PRIMARY KEY, ADD PRIMARY KEY(booking_id,author_role);
ALTER TABLE complaints
  ADD author_role ENUM('driver','owner') NOT NULL DEFAULT 'driver',
  ADD UNIQUE KEY one_report(booking_id,author_role);
ALTER TABLE complaints DROP INDEX booking_id;
CREATE OR REPLACE VIEW reservations AS
  SELECT b.*,v.driver_id,v.plate,s.place_id,s.label,p.owner_id,p.name,p.address,p.lat,p.lng,
    d.name AS driver_name,h.name AS owner_name,
    pay.amount,pay.method,pay.state,pay.paid_at,pay.refunded_at,
    r.stars,r.comment,r.created_at AS reviewed_at,
    o.stars AS owner_stars,o.comment AS owner_comment,o.created_at AS owner_reviewed_at,
    x.reason AS cancel_reason,x.actor_id AS cancelled_by
  FROM bookings b JOIN vehicles v ON v.id=b.vehicle_id JOIN slots s ON s.id=b.slot_id
  JOIN places p ON p.id=s.place_id JOIN payments pay ON pay.booking_id=b.id
  JOIN users d ON d.id=v.driver_id JOIN users h ON h.id=p.owner_id
  LEFT JOIN reviews r ON r.booking_id=b.id AND r.author_role='driver'
  LEFT JOIN reviews o ON o.booking_id=b.id AND o.author_role='owner'
  LEFT JOIN cancellations x ON x.booking_id=b.id;
CREATE VIEW daily_activity AS
  SELECT DATE(b.booked_at) AS day, COUNT(*) AS orders,
    SUM(IF(pay.state='paid',pay.amount,0)) AS revenue,
    SUM(IF(pay.state='refunded',pay.amount,0)) AS refunds,
    COUNT(DISTINCT IF(pay.state='paid',b.slot_id,NULL)) AS bays
  FROM bookings b JOIN payments pay ON pay.booking_id=b.id GROUP BY DATE(b.booked_at);
DROP PROCEDURE IF EXISTS available_slots;
CREATE PROCEDURE available_slots(IN target INT, IN arrival DATETIME, IN departure DATETIME)
  SELECT s.id,s.label FROM slots s JOIN places p ON s.place_id=p.id
  JOIN users u ON u.id=p.owner_id AND u.account_state IN ('active','flagged')
  WHERE p.id=target AND p.listed AND p.moderation='approved' AND s.enabled
  AND arrival<departure AND (p.opens=0 AND p.closes=24 OR
   (arrival>=DATE(arrival)+INTERVAL p.opens HOUR AND departure<=DATE(arrival)+INTERVAL p.closes HOUR))
  AND NOT EXISTS(SELECT 1 FROM bookings b WHERE b.slot_id=s.id AND b.status IN ('reserved','parked')
     AND b.starts<departure AND b.ends>arrival) ORDER BY s.id;
