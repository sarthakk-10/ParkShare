-- Select parkshare_db in your SQL client first.
CALL available_slots(1,NOW(),NOW()+INTERVAL 2 HOUR);
SELECT name, SUM(revenue) AS net_inr, SUM(refunds) AS refunded_inr
FROM daily_sales JOIN places ON places.id=place_id GROUP BY place_id,name ORDER BY net_inr DESC;
SELECT name, hourly_rate FROM places WHERE hourly_rate < (SELECT AVG(hourly_rate) FROM places);
SELECT name,ROUND(AVG(stars),1) rating,COUNT(stars) reviews FROM reservations GROUP BY place_id,name;
SELECT s.place_id,COUNT(*) capacity,SUM(EXISTS(SELECT 1 FROM bookings b
 WHERE b.slot_id=s.id AND b.status='parked' AND NOW() BETWEEN b.starts AND b.ends)) AS parked
FROM slots s WHERE enabled GROUP BY s.place_id;
SELECT booking_id,previous_status,new_status,changed_at FROM booking_events ORDER BY id DESC LIMIT 30;
-- Integrity check. A consistent database returns no rows.
SELECT a.id,b.id FROM bookings a JOIN bookings b ON a.slot_id=b.slot_id AND a.id<b.id
 AND a.starts<b.ends AND a.ends>b.starts WHERE a.status IN ('reserved','parked')
 AND b.status IN ('reserved','parked');
