"""Fictional BMSIT-area parking listings for an empty marketplace."""
from werkzeug.security import generate_password_hash

# Local login ID, role and display name. Drivers register through the app.
ACCOUNTS = (
    ('owner', 'owner', 'Nisha Pai'),
    ('owner2', 'owner', 'Rohan Kumar'),
    ('owner3', 'owner', 'Ananya Rao'),
    ('admin', 'admin', 'Sam Shetty'),
)

# Owner, listing, locality, entrance, hourly rate, bay count and features.
PLACES = (
    ('owner', 'BMSIT Campus Parking', 'BMSIT, Doddaballapur Road, Yelahanka',
     13.134033, 77.569404, 15, 6, ('CCTV', 'Security')),
    ('owner2', 'Avalahalli Garage', 'Avalahalli, Yelahanka',
     13.135834, 77.565194, 25, 4, ('Covered', 'CCTV', 'EV charging')),
    ('owner3', 'Nagenahalli Court', 'Nagenahalli, Yelahanka',
     13.131100, 77.574497, 20, 5, ('Wide bays', 'Security')),
)


def seed(c, passwords):
    users = {}
    for account, role, name in ACCOUNTS:
        c.execute('INSERT INTO users(role,name,email,password_hash) VALUES(%s,%s,%s,%s)',
                  (role, name, account+'@parkshare.test', generate_password_hash(passwords[account])))
        users[account] = c.lastrowid

    amenities = {}
    for name in ('Covered', 'CCTV', 'EV charging', 'Security', 'Wide bays'):
        c.execute('INSERT INTO amenities(name) VALUES(%s)', (name,))
        amenities[name] = c.lastrowid

    for owner, name, address, lat, lng, price, count, tags in PLACES:
        c.execute("""INSERT INTO places(owner_id,name,address,lat,lng,hourly_rate,opens,closes,moderation)
                     VALUES(%s,%s,%s,%s,%s,%s,0,24,'approved')""",
                  (users[owner], name, address, lat, lng, price))
        pid = c.lastrowid
        c.executemany("INSERT INTO slots(place_id,label) VALUES (%s,%s)",
                      [(pid, f'A{n:02}') for n in range(1, count+1)])
        c.executemany("INSERT INTO place_amenities(place_id,amenity_id) VALUES(%s,%s)",
                      [(pid, amenities[tag]) for tag in tags])
