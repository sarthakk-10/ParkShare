# ParkShare database design

ParkShare is a two-sided parking marketplace. A physical bay can serve many vehicles over time. A booking joins a vehicle to a bay for a particular interval. All amounts are whole Indian rupees. All local times are IST.

## Entity relationships

```mermaid
erDiagram
    USERS ||--o{ VEHICLES : registers
    USERS ||--o{ PLACES : owns
    USERS ||--o{ FAVORITES : saves
    PLACES ||--o{ FAVORITES : receives
    PLACES ||--|{ SLOTS : contains
    PLACES ||--o{ PLACE_AMENITIES : offers
    AMENITIES ||--o{ PLACE_AMENITIES : defines
    SLOTS ||--o{ BOOKINGS : receives
    VEHICLES ||--o{ BOOKINGS : occupies
    BOOKINGS ||--|| PAYMENTS : settles
    BOOKINGS ||--o| REVIEWS : receives
    BOOKINGS ||--o| COMPLAINTS : generates
    USERS o|--o{ COMPLAINTS : resolves
    BOOKINGS ||--|{ BOOKING_EVENTS : records
```

## Data dictionary and keys

| Relation | Key | Dependencies and constraints |
|---|---|---|
| users | id | Unique email determines one name, password hash and role |
| vehicles | id | Driver and normalized plate are an alternate key. A vehicle belongs to one account |
| places | id | Owner, listing name, address, coordinates, hourly rate, daily hours, visibility and moderation decision |
| slots | id | Place and bay label form an alternate key. An enabled bay can accept new bookings |
| amenities | id | Amenity name is unique |
| place_amenities | place_id, amenity_id | Each amenity can be assigned once per place |
| favorites | driver_id, place_id | A driver can save a listing once |
| bookings | id | Vehicle, bay, reserved interval, actual arrival and exit, reservation state and booking time |
| payments | booking_id | One settlement per booking. Original amount survives future price changes |
| reviews | booking_id | At most one score and comment per visit |
| complaints | id | Booking is unique. Stores a report, optional response, resolution time and administrator |
| booking_events | id | A status transition and its timestamp reference a booking |

The installer also tracks schema and seed versions in `migrations`. Its records prevent resetting bookings at restart.

## Normalization

1. **1NF**. Every value is atomic. Each vehicle, bay and amenity assignment occupies a separate row. The display list of amenities comes from a query.
2. **2NF**. In the two junction tables, the complete pair identifies the association. Attributes such as amenity name and owner details stay in their own relations.
3. **3NF**. The booking points to a vehicle and a slot. The vehicle identifies its driver and the slot identifies its place, which identifies its owner. The booking does not duplicate those names or addresses. Payment amount records an actual transaction. It cannot be inferred from today's hourly rate. The current availability count is computed from hours, enabled bays and overlapping reservations.

The model assumes one role per account, one repeating daily opening window and one current price per listing. These scalar attributes depend on the place key. Multiple seasonal prices or weekday-specific windows would require additional relations.

## Transactions and consistency

The Python service uses InnoDB READ COMMITTED. Booking locks the place, then the selected bay and the driver's vehicle row. It checks current price, approval, hours and availability inside the transaction. For existing reservation [a,b) and requested interval [c,d), a conflict occurs exactly when `a < d AND b > c`. Adjacent reservations can share a boundary. The lock serializes contenders even when no prior booking exists. Distinct accounts can enter the same plate, so vehicle protection is account-specific.

Both the booking and simulated payment commit together. Cancelling an unused, unexpired reservation updates the ticket and payment in one transaction. Check-out immediately releases capacity without changing the paid price. Elapsed reservations close on the next state request. The check-in and check-out buttons record manual events, not sensor data. Direct SQL clients must respect the same locking rules. Roles, overlapping times and transitions are enforced by the service.

## Account separation and initial inventory

The three sign-in views use one users table. A login must match both the normalized email and the selected role before the server checks the password. The session stores the user ID. Each request reloads the role and enforces access to the corresponding records. A new driver can register, while public registration for administrators is disabled.

The listing_inventory view joins owners to places and counts total and enabled bays. This works before the first booking. Enabled capacity is different from free bays for a particular time interval. The available_slots procedure also checks operating hours, approval and conflicts.

Migration 4 adds an owner listing index and checks on visits, refunds and complaint resolution. A parked vehicle must have an arrival within the reserved window. A completed visit has both timestamps or neither if the reservation expired unused. A refund must have a timestamp at or after payment. A resolution requires a response, timestamp and resolving user together. Access to resolution is restricted to administrators by Flask.

## SQL to demonstrate

* `sql/01_schema.sql` defines keys, checks and indexes including `bay_time` and `vehicle_time`.
* `sql/02_logic.sql` defines the reservation join, sales view, read-only availability procedure and booking audit triggers.
* `sql/03_reports.sql` provides a procedure call, revenue, occupancy, ratings, a subquery and a consistency check. The local SQL launcher runs these reports on opening.
* `seed.py` creates three owners, one administrator and three fictional spaces with bays and amenities. Drivers and all activity start empty. New installations generate random local passwords.
* `tests/test_app.py` uses a separate MySQL server to test access restrictions, check-in, check-out, cancellation, adjacent intervals, concurrent reservations and moderation.

