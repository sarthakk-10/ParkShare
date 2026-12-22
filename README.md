# ParkShare

A DBMS mini project for booking privately owned parking spaces. The service runs at [127.0.0.1:5010](http://127.0.0.1:5010) on a Mac. Listings, payments and historical data are fictional. Use test vehicle numbers.

## Start here

1. On macOS/Linux, double-click **Start ParkShare.command**. On Windows, run `.Start ParkShare.ps1` in PowerShell. If port 5010 is busy, use `.Start ParkShare.ps1 -Port 5011`. Open the local link above.
2. Choose **Driver**, **Owner** or **Admin** on the sign-in screen. Select **Sign up as driver** to create the first driver. **Demo Logins.txt** contains three owner logins and one administrator login. Credentials only work under their assigned role. To show multiple sessions side by side, use separate browser profiles.
3. Use **Stop ParkShare.command** or **Stop ParkShare.ps1** to stop the web and database servers. Restarting preserves data.

The launchers expect Python 3.11 or newer. On macOS/Linux they use a private Unix-socket MySQL server. On Windows, the PowerShell launcher uses MySQL 8 at its standard installation path and a private TCP port (`127.0.0.1:3310`), so it does not require or modify a system MySQL account. The first start initializes the local server under `.runtime` and seeds `parkshare_db`. The frontend modules, font, icons and local streets are bundled. WebGL 2 enables animated cars. Static renders cover browsers without WebGL.

## Starting inventory

A new installation starts with 36 bays across nine fictional demo spaces in Yelahanka, Nagenahalli, Avalahalli, Koramangala and Whitefield. Listings cover private homes, private garages, gyms, business visitor bays, campus parking and community venues. There are no sample drivers, vehicles, reservations, payments, reviews or reports. The overview initially shows just the spaces. Charts appear as reservations are made.

| Sign-in ID | Property | Bays | Hourly rate |
|---|---|---:|---:|
| owner@parkshare.test | BMSIT Student Bay | 6 | ₹15 |
| owner2@parkshare.test | Avalahalli Greenview Garage | 4 | ₹25 |
| owner3@parkshare.test | Nagenahalli Strength Lab | 5 | ₹20 |
| owner3@parkshare.test | Shankar's Villa A12 | 2 | ₹18 |
| owner@parkshare.test | Yelahanka Social Club Bay | 4 | ₹22 |
| owner2@parkshare.test | Koramangala 5th Block Studio | 3 | ₹40 |
| owner3@parkshare.test | Koramangala Fitness Hub | 4 | ₹30 |
| owner@parkshare.test | ITPL Visitor Bay | 6 | ₹35 |
| owner2@parkshare.test | Whitefield Garden Driveway | 2 | ₹28 |

The administrator is admin@parkshare.test. All four passwords are generated locally on a fresh installation. No campus permission is implied. Start and stop preserve the current database. Changing the seed alone does not reset older installations.

## Demonstration

1. **Owner** → My spaces → List a space. Drop a map pin near BMSIT, enter a rate and the number of parking bays. For full-day access, use opening hour 0 and closing hour 24. Submit the listing.
2. **Admin** → Listings → Approve. The space now appears to drivers. A paused listing retains existing tickets. Overview charts are based on committed payment and reservation records. Issues contains driver reports.
3. **Driver** → Find parking. Try Avalahalli or use Near me with location permission. Choose Park now and a duration. The map shows hourly rates. Select a marker, choose a free bay, enter a test plate, then confirm the simulated payment.
4. Choose Directions to see the approximate local route. Use Check in to see the entrance animation. Check out to release the bay. Review a completed visit or report an issue. Print the receipt from My trips. For a refund demo, cancel a separate reservation before checking in.
5. Inspect the owner or admin Overview. Refresh to see the latest arrival or exit. The dashboard checks for changes every 30 seconds while visible. Each active entry and completed visit can be inspected from Bookings.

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
- [Schema](sql/01_schema.sql) · [Triggers, views and procedure](sql/02_logic.sql) · [Queries](sql/03_reports.sql) · [Integrity checks and inventory](sql/04_integrity.sql)

From this folder run `.venv/bin/python manage.py test` for the MySQL integration tests. They start a disposable socket-only database in a temporary directory. They do not use the demonstration records. For startup diagnostics see `.runtime/app.log` and `.runtime/mysql.log`.

## Implementation

- `app.py` contains Flask sessions, role gates, validation, discovery and transactional reservations.
- `manage.py` handles provisioning, version checks, tests and process lifecycle. `db.py` provides transactions. `seed.py` supplies sample records.
- `templates/index.html` and `static/main.js` provide responsive views and user actions. `static/world.js` builds original 3D models with Three.js. `static/map.js` draws the map and calculates local routes.
- Libraries in `static/vendor` include Three.js, Leaflet, Chart.js, Lucide and Plus Jakarta Sans. Their licenses are included. No JavaScript build step is needed.

## Scope

This is a local teaching application. The sample addresses are not permission to park. Payments and occupancy are simulated through user actions. The map preview omits traffic and turn restrictions. Keep `.env`, `Demo Logins.txt`, `.venv` and `.runtime` out of submissions. A fresh source copy generates its own credentials. The development server binds only to the local computer.

