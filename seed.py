"""Fictional listings and simulated transactions. Coordinates are for classroom use."""
from datetime import timedelta
from werkzeug.security import generate_password_hash
from db import now

PLACES = [
    ('Library Lane Garage','Library Road, Manipal',13.35215,74.79206,35,6,[1,2,4]),
    ('Tiger Circle Court','Tiger Circle, Manipal',13.35353,74.78691,45,5,[2,3,4]),
    ('Greenview Parking','End Point Road, Manipal',13.35965,74.78785,30,8,[1,2,5]),
    ('Lakeview Bay','Mannapalla Lake, Manipal',13.34383,74.78712,25,4,[2,5]),
    ('Campus Corner','MIT Main Gate, Manipal',13.34953,74.79078,40,6,[1,3,4,5]),
    ('Central Arcade','Kalsanka, Udupi',13.3447,74.7567,30,5,[1,2,3]),
    ('Market Square','Service Bus Stand, Udupi',13.34075,74.74885,20,9,[1,2,5]),
    ('Station Road Park','Railway Station Road, Udupi',13.33614,74.77062,35,7,[1,2,3,4]),
]

def seed(c, passwords):
    for role, name in [('driver','Aarav Rao'),('owner','Nisha Pai'),('admin','Sam Shetty')]:
        c.execute('INSERT INTO users(role,name,email,password_hash) VALUES(%s,%s,%s,%s)',
                  (role,name,role+'@parkshare.test',generate_password_hash(passwords[role])))
    c.execute("INSERT INTO vehicles(driver_id,plate) VALUES (1,'KA20PS2026')")
    for name in ('Covered','CCTV','EV charging','Security','Wide bays'):
        c.execute('INSERT INTO amenities(name) VALUES(%s)',(name,))
    first=[]
    for i,(name,address,lat,lng,price,n,tags) in enumerate(PLACES):
        c.execute("""INSERT INTO places(owner_id,name,address,lat,lng,hourly_rate,opens,closes,moderation)
                 VALUES(2,%s,%s,%s,%s,%s,%s,%s,'approved')""",
                  (name,address,lat,lng,price,7 if i==6 else 0,22 if i==6 else 24))
        pid=c.lastrowid
        for num in range(1,n+1):
            c.execute("INSERT INTO slots(place_id,label) VALUES (%s,%s)",(pid,f'A{num:02}'))
            if num==1:
                first.append(c.lastrowid)
        for tag in tags:
            c.execute('INSERT INTO place_amenities VALUES(%s,%s)',(pid,tag))
    today=now().replace(hour=0,minute=0,second=0)
    for d in range(1,15):
        for j in range([2,4,1,5,3,2,4][d%7]):
            i=(j*3+d)%len(first)
            start=today-timedelta(days=d)+timedelta(hours=7+3*j)
            hours=1+(j+d)%3
            end=start+timedelta(hours=hours)
            c.execute("""INSERT INTO bookings(vehicle_id,slot_id,starts,ends,status,booked_at,arrived_at,left_at)
                     VALUES(1,%s,%s,%s,'completed',%s,%s,%s)""",(first[i],start,end,start,start,end))
            bid=c.lastrowid
            c.execute("INSERT INTO payments(booking_id,amount,method,paid_at) VALUES(%s,%s,'UPI',%s)",
                      (bid,PLACES[i][4]*hours,start))
            if j==0:
                c.execute("INSERT INTO reviews(booking_id,stars,comment,created_at) VALUES(%s,%s,%s,%s)",
                          (bid,4+d%2,'Easy entry and a clearly marked bay.',end))
