-- Inventory includes every place even before the first booking.
SELECT listing,host,hourly_rate,capacity,enabled_bays,moderation FROM listing_inventory ORDER BY place_id;
SELECT u.name AS owner, COUNT(i.place_id) AS listings, COALESCE(SUM(i.enabled_bays),0) AS enabled_bays
FROM users u LEFT JOIN listing_inventory i ON i.owner_id=u.id
WHERE u.role='owner' GROUP BY u.id,u.name ORDER BY u.id;
CALL available_slots(1,NOW(),NOW()+INTERVAL 2 HOUR);
SELECT i.listing,COALESCE(SUM(d.revenue),0) AS net_inr,COALESCE(SUM(d.refunds),0) AS refunded_inr
FROM listing_inventory i LEFT JOIN daily_sales d ON i.place_id=d.place_id
GROUP BY i.place_id,i.listing ORDER BY net_inr DESC;
SELECT name,hourly_rate FROM places WHERE hourly_rate<(SELECT AVG(hourly_rate) FROM places);
SELECT p.name,ROUND(AVG(r.stars),1) AS rating,COUNT(r.stars) AS reviews
FROM places p LEFT JOIN reservations r ON p.id=r.place_id GROUP BY p.id,p.name;
SELECT s.place_id,COUNT(*) capacity,SUM(EXISTS(SELECT 1 FROM bookings b
 WHERE b.slot_id=s.id AND b.status='parked' AND b.starts<=NOW() AND NOW()<b.ends)) AS parked
FROM slots s WHERE enabled GROUP BY s.place_id;
SELECT booking_id,previous_status,new_status,changed_at FROM booking_events ORDER BY id DESC LIMIT 30;
-- An overlap on either a vehicle or a bay indicates a conflict.
SELECT a.id,b.id FROM bookings a JOIN bookings b
 ON (a.slot_id=b.slot_id OR a.vehicle_id=b.vehicle_id) AND a.id<b.id
 AND a.starts<b.ends AND a.ends>b.starts WHERE a.status IN ('reserved','parked')
 AND b.status IN ('reserved','parked');
-- Admin performance and feedback counts without personal details.
SELECT day,orders,revenue,refunds,bays FROM daily_activity
WHERE day BETWEEN CURDATE()-INTERVAL 6 DAY AND CURDATE() ORDER BY day;
SELECT author_role,COUNT(*) AS ratings,ROUND(AVG(stars),1) AS mean_score
FROM reviews GROUP BY author_role;
SELECT author_role,COUNT(*) AS open_reports FROM complaints
WHERE resolved_at IS NULL GROUP BY author_role;
