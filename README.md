# ParkShare

A DBMS mini project for booking privately owned parking spaces. The service runs at [127.0.0.1:5010](http://127.0.0.1:5010) on a Mac. Listings, payments and historical data are fictional. Use test vehicle numbers.

## Start here

1. Double-click **Start ParkShare.command**. Open the local link above.
2. Choose **Driver**, **Owner** or **Admin** on the sign-in screen. Select **Sign up as driver** to create the first driver. **Demo Logins.txt** contains three owner logins and one administrator login. Credentials only work under their assigned role. To show multiple sessions side by side, use separate browser profiles.
3. Use **Stop ParkShare.command** to stop the web and database servers. Restarting preserves data.

The launchers expect Python 3.11 or newer and MySQL server and client tools on the Mac PATH. The first start installs Python packages into `.venv`, initializes a socket-only server under `.runtime` and seeds `parkshare_db`. It needs no system MySQL account. The frontend modules, font, icons and local streets are bundled. WebGL 2 enables animated cars. Static renders cover browsers without WebGL.

## Starting inventory

A new installation starts with 15 bays across three fictional places near BMSIT, Yelahanka in Bengaluru. There are no sample drivers, vehicles, reservations, payments, reviews or reports. Owners initially see their own spaces. The admin dashboard shows the live inventory and zero activity until reservations are made.

| Sign-in ID | Property | Bays | Hourly rate |
|---|---|---:|---:|
| owner@parkshare.test | BMSIT Campus Parking | 6 | ₹15 |
| owner2@parkshare.test | Avalahalli Garage | 4 | ₹25 |
| owner3@parkshare.test | Nagenahalli Court | 5 | ₹20 |

The administrator is admin@parkshare.test. All four passwords are generated locally on a fresh installation. No campus permission is implied. Start and stop preserve the current database. Changing the seed alone does not reset older installations.

## Demonstration

1. **Owner** → My spaces → List a space. Drop a map pin near BMSIT, enter a rate and the number of parking bays. For full-day access, use opening hour 0 and closing hour 24. Submit the listing.
2. **Admin** → Parking spaces → Approve. The space now appears to drivers. A paused listing retains existing tickets. The admin can inspect each listing and pause it if needed.
3. **Driver** → Find parking. Try Avalahalli or use Near me with location permission. Choose Park now and a duration. The map shows hourly rates. Select a marker, choose a free bay, enter a test plate, then confirm the simulated payment.
4. Choose Directions to see the approximate local route. Use Check in to see the entrance animation. Check out to release the bay. Review a completed visit or report an issue. Print the receipt from My trips. For a refund demo, cancel a separate reservation before checking in.
5. **Owner** → Bookings → Rate driver. Both sides can leave a score and a comment once per completed visit with a recorded check-in. Drivers rate the parking space from My trips. Either participant can file a separate, private complaint from their booking.
6. **Admin** → Reviews shows comments in both directions. Complaints shows the reporter, other account, booking, private conversation and resolution. Use Resolve to send a response. The reporter sees it on their booking.
7. **Admin** → Accounts supports search, role and status filters, and profile details. Flag records an internal warning. Suspend and Delete disable sign-in, invalidate sessions and hide owner listings. Both are reversible and preserve the email, history and related records. The admin must finish active visits or cancel unused reservations first. Administrator accounts are protected.
8. **Admin** → Bookings → Cancel requires a reason, releases the bay and records a full simulated refund. Both parties see the reason. Activity log records cancellations, complaint resolutions and account decisions.

## Admin dashboard

Use the header links to switch sections. On a phone, swipe the navigation row to see the remaining sections. Cycle through locations with the arrows or select a location under Parking spaces. View bays opens the current state of each bay and links to active bookings. The animated 3D model is a schematic of up to six bays at a time. A passing car illustrates the access lane. Parked cars correspond to check-ins. A labelled diagram replaces the model without WebGL.

Select Net revenue, Bookings or Bays booked under Performance and choose 7, 14 or 30 days. The database groups simulated transactions by booking date in IST. Revenue excludes refunds. Bookings include cancellations. Bays booked counts distinct bays with paid bookings, once per day on the graph and once across the entire period in the total. Expand View daily figures for the numbers. Parking spaces shows the current inventory, independent of the chart period. The dashboard checks for changes every 30 seconds while visible, outside dialogs and search fields.

Sign-up creates drivers and owners. The first administrator is provisioned at installation. Prices are in INR and hours use India Standard Time.

## SQL and tests

Double-click **ParkShare SQL.command** while running. The reports run first, then you can try these queries in the MySQL console.

```sql
SHOW TABLES;
SELECT * FROM listing_inventory;
SHOW CREATE TABLE bookings;
SELECT * FROM daily_sales ORDER BY day DESC LIMIT 10;
CALL available_slots(1,NOW(),NOW()+INTERVAL 2 HOUR);
```

- [Database design, ER diagram and normal forms](docs/DATABASE.md)
- [Map coverage, routing and credits](docs/MAP.md)
- [Schema](sql/01_schema.sql) · [Triggers, views and procedure](sql/02_logic.sql) · [Queries](sql/03_reports.sql) · [Integrity checks and inventory](sql/04_integrity.sql) · [Administration and feedback](sql/05_admin.sql)

From this folder run `.venv/bin/python manage.py test` for the MySQL integration tests. They start a disposable socket-only database in a temporary directory. They do not use the demonstration records. For startup diagnostics see `.runtime/app.log` and `.runtime/mysql.log`.

## Implementation

- `app.py` contains Flask sessions, role gates, validation, discovery and transactional reservations.
- `manage.py` handles provisioning, version checks, tests and process lifecycle. `db.py` provides transactions. `seed.py` supplies sample records.
- `templates/index.html` and `static/main.js` provide responsive views and user actions. `static/admin.js` and `static/admin.css` provide the admin dashboard and moderation tools. `static/world.js` builds original 3D models with Three.js. `static/map.js` draws the map and calculates local routes.
- Libraries in `static/vendor` include Three.js, Leaflet, Chart.js, Lucide and Plus Jakarta Sans. Their licenses are included. No JavaScript build step is needed.

## Scope

This is a local teaching application. The sample addresses are not permission to park. Payments and occupancy are simulated through user actions. The map preview omits traffic and turn restrictions. Keep `.env`, `Demo Logins.txt`, `.venv` and `.runtime` out of submissions. A fresh source copy generates its own credentials. The development server binds only to the local computer.

