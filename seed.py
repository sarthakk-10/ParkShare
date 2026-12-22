"""Fictional Bengaluru parking listings for an empty marketplace."""
from werkzeug.security import generate_password_hash

ACCOUNTS = (
    ('owner', 'owner', 'Nisha Pai'),
    ('owner2', 'owner', 'Rohan Kumar'),
    ('owner3', 'owner', 'Ananya Rao'),
    ('admin', 'admin', 'Sam Shetty'),
)

# Owner, listing, locality, entrance, hourly rate, bay count, type and features.
PLACES = (
    ('owner', 'BMSIT Student Bay', 'BMSIT, Doddaballapur Road, Yelahanka', 13.134033, 77.569404, 15, 6, 'campus', ('CCTV', 'Security')),
    ('owner2', 'Avalahalli Greenview Garage', 'Avalahalli, Yelahanka', 13.135834, 77.565194, 25, 4, 'private_garage', ('Covered', 'CCTV', 'EV charging')),
    ('owner3', 'Nagenahalli Strength Lab', 'Nagenahalli, Yelahanka', 13.131100, 77.574497, 20, 5, 'gym_fitness', ('Wide bays', 'Security', 'Gym visitor')),
    ('owner3', "Shankar's Villa A12", 'Nagenahalli Residential Layout, Yelahanka', 13.130500, 77.576000, 18, 2, 'private_home', ('Well-lit', 'Security')),
    ('owner', 'Yelahanka Social Club Bay', 'Yelahanka New Town, Bengaluru', 13.100700, 77.580900, 22, 4, 'community_venue', ('Security', 'Well-lit')),
    ('owner2', 'Koramangala 5th Block Studio', '5th Block, Koramangala, Bengaluru', 12.935200, 77.624500, 40, 3, 'business_visitor', ('Covered', 'Security')),
    ('owner3', 'Koramangala Fitness Hub', '8th Block, Koramangala, Bengaluru', 12.934800, 77.615600, 30, 4, 'gym_fitness', ('Gym visitor', 'Well-lit')),
    ('owner', 'ITPL Visitor Bay', 'ITPL Main Road, Whitefield, Bengaluru', 12.987400, 77.737800, 35, 6, 'business_visitor', ('CCTV', 'EV charging', 'Security')),
    ('owner2', 'Whitefield Garden Driveway', 'Nallurhalli, Whitefield, Bengaluru', 12.973400, 77.749000, 28, 2, 'private_home', ('Well-lit', 'Security')),
)

AMENITIES = ('Covered', 'CCTV', 'EV charging', 'Security', 'Wide bays', 'Gym visitor', 'Well-lit')


def ensure_marketplace(c):
    """Make the demo marketplace idempotently match the current catalog."""
    amenities = {}
    for name in AMENITIES:
        c.execute('INSERT IGNORE INTO amenities(name) VALUES(%s)', (name,))
        c.execute('SELECT id FROM amenities WHERE name=%s', (name,))
        amenities[name] = c.fetchone()[0]
    c.execute("SELECT id,email FROM users WHERE role='owner'")
    owners = {email.split('@')[0]: uid for uid, email in c.fetchall()}
    for owner, name, address, lat, lng, price, count, space_type, tags in PLACES:
        c.execute('SELECT id FROM places WHERE name=%s', (name,))
        place = c.fetchone()
        if not place:
            c.execute("""INSERT INTO places(owner_id,name,space_type,address,lat,lng,hourly_rate,opens,closes,moderation)
                VALUES(%s,%s,%s,%s,%s,%s,%s,0,24,'approved')""",
                (owners[owner], name, space_type, address, lat, lng, price))
            pid = c.lastrowid
            c.executemany('INSERT INTO slots(place_id,label) VALUES(%s,%s)',
                          [(pid, f'A{n:02}') for n in range(1, count+1)])
        else:
            pid = place[0]
            c.execute('UPDATE places SET space_type=%s,address=%s WHERE id=%s', (space_type, address, pid))
        for tag in tags:
            c.execute('INSERT IGNORE INTO place_amenities VALUES(%s,%s)', (pid, amenities[tag]))


def seed(c, passwords):
    for account, role, name in ACCOUNTS:
        c.execute('INSERT INTO users(role,name,email,password_hash) VALUES(%s,%s,%s,%s)',
                  (role, name, account+'@parkshare.test', generate_password_hash(passwords[account])))
    ensure_marketplace(c)
