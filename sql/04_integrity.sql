-- Each statement is applied once by manage.py.
ALTER TABLE bookings
  ADD CONSTRAINT booking_timestamps CHECK (
    (status IN ('reserved','cancelled') AND arrived_at IS NULL AND left_at IS NULL)
    OR (status='parked' AND arrived_at IS NOT NULL AND left_at IS NULL)
    OR (status='completed' AND ((arrived_at IS NULL AND left_at IS NULL)
                               OR (arrived_at IS NOT NULL AND left_at IS NOT NULL)))
  ),
  ADD CONSTRAINT visit_in_window CHECK (
    (arrived_at IS NULL OR (arrived_at>=starts AND arrived_at<ends))
    AND (left_at IS NULL OR left_at<=ends)
  );
ALTER TABLE payments
  ADD CONSTRAINT refund_consistency CHECK (
    (state='paid' AND refunded_at IS NULL) OR
    (state='refunded' AND refunded_at IS NOT NULL AND refunded_at>=paid_at)
  );
ALTER TABLE complaints
  ADD CONSTRAINT resolution_consistency CHECK (
    (response IS NULL AND resolved_at IS NULL AND resolved_by IS NULL) OR
    (response IS NOT NULL AND resolved_at IS NOT NULL AND resolved_at>=created_at AND resolved_by IS NOT NULL)
  );
ALTER TABLE places ADD INDEX owner_listings(owner_id,moderation,listed);
CREATE VIEW listing_inventory AS
  SELECT p.id AS place_id, p.owner_id, u.name AS host, p.name AS listing,
         p.hourly_rate, p.listed, p.moderation, COUNT(s.id) AS capacity,
         COUNT(CASE WHEN s.enabled THEN 1 END) AS enabled_bays
  FROM places p JOIN users u ON u.id=p.owner_id LEFT JOIN slots s ON s.place_id=p.id
  GROUP BY p.id,p.owner_id,u.name,p.name,p.hourly_rate,p.listed,p.moderation;
