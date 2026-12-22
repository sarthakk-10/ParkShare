CREATE TRIGGER booking_created AFTER INSERT ON bookings FOR EACH ROW
  INSERT INTO booking_events(booking_id,new_status,changed_at) VALUES(NEW.id,NEW.status,NEW.booked_at);
CREATE TRIGGER booking_changed AFTER UPDATE ON bookings FOR EACH ROW
  INSERT INTO booking_events(booking_id,previous_status,new_status)
  SELECT NEW.id,OLD.status,NEW.status WHERE OLD.status<>NEW.status;
CREATE VIEW reservations AS
  SELECT b.*,v.driver_id,v.plate,s.place_id,s.label,p.owner_id,p.name,p.address,p.lat,p.lng,
    pay.amount,pay.method,pay.state,r.stars,c.message,c.response
  FROM bookings b JOIN vehicles v ON v.id=b.vehicle_id JOIN slots s ON s.id=b.slot_id
  JOIN places p ON p.id=s.place_id JOIN payments pay ON pay.booking_id=b.id
  LEFT JOIN reviews r ON r.booking_id=b.id LEFT JOIN complaints c ON c.booking_id=b.id;
CREATE VIEW daily_sales AS
  SELECT owner_id,place_id,DATE(paid_at) AS day, COUNT(*) orders,
    SUM(IF(state='paid',amount,0)) AS revenue, SUM(IF(state='refunded',amount,0)) AS refunds
  FROM bookings b JOIN payments pay ON pay.booking_id=b.id JOIN slots s ON b.slot_id=s.id
  JOIN places p ON p.id=s.place_id GROUP BY owner_id,place_id,DATE(paid_at);
CREATE PROCEDURE available_slots(IN target INT, IN arrival DATETIME, IN departure DATETIME)
  SELECT s.id,s.label FROM slots s JOIN places p ON s.place_id=p.id
  WHERE p.id=target AND p.listed AND p.moderation='approved' AND s.enabled
  AND arrival<departure AND (p.opens=0 AND p.closes=24 OR
   (arrival>=DATE(arrival)+INTERVAL p.opens HOUR AND departure<=DATE(arrival)+INTERVAL p.closes HOUR))
  AND NOT EXISTS(SELECT 1 FROM bookings b WHERE b.slot_id=s.id AND b.status IN ('reserved','parked')
     AND b.starts<departure AND b.ends>arrival) ORDER BY s.id;
