"""ParkShare local classroom service. All authoritative pricing and times live here."""
from datetime import datetime, timedelta, date
from decimal import Decimal
import os
import re
from functools import wraps
from flask import Flask, request, render_template, session, g, redirect
from flask.json.provider import DefaultJSONProvider
from werkzeug.security import generate_password_hash, check_password_hash
from werkzeug.serving import make_server
from mysql.connector import Error, IntegrityError
from db import transaction, now, one, rows, STATE

class JSON(DefaultJSONProvider):
    @staticmethod
    def default(v):
        if isinstance(v, date):
            return v.isoformat()
        if isinstance(v, Decimal):
            return float(v)
        return DefaultJSONProvider.default(v)

app=Flask(__name__)
app.json=JSON(app)
app.config.update(SECRET_KEY=os.environ['SECRET_KEY'], SESSION_COOKIE_NAME='ps_session',
    SESSION_COOKIE_SAMESITE='Lax', SESSION_COOKIE_HTTPONLY=True, MAX_CONTENT_LENGTH=32768,
    TRUSTED_HOSTS=['127.0.0.1','localhost'])
DUMMY=generate_password_hash('invalid')

class Problem(Exception):
    def __init__(self,message,status=400):
        self.message,self.status=message,status

def require(ok,message='Invalid request.',status=400):
    if not ok:
        raise Problem(message,status)

def text(key,limit,minimum=1):
    v=g.data.get(key)
    require(isinstance(v,str) and minimum<=len(v.strip())<=limit,f'Check {key.replace("_"," ")}.')
    return v.strip()

def number(value,lo=1,hi=2147483647):
    require(isinstance(value,(int,str)) and str(value).isascii() and str(value).isdigit()
            and len(str(value))<=10 and lo<=int(value)<=hi, f'Choose a number between {lo} and {hi}.')
    return int(value)

def period(data):
    start=now()
    if data.get('at'):
        try:
            chosen=datetime.strptime(data['at'],'%Y-%m-%dT%H:%M')
        except (ValueError,TypeError):
            raise Problem('Choose a valid arrival time in IST.')
        require(start-timedelta(minutes=1)<=chosen<=start+timedelta(days=90),
                'Choose a future time within 90 days.')
        start=max(start,chosen)
    hours=number(data.get('hours',2),1,24)
    return start,start+timedelta(hours=hours),hours

@app.errorhandler(Problem)
def invalid(e):
    return dict(error=e.message),e.status

@app.errorhandler(IntegrityError)
def duplicate(e):
    return dict(error="That record already exists or conflicts with another record."),409

@app.errorhandler(Error)
def database_error(e):
    app.logger.error('MySQL error %s: %s',e.errno,e.msg)
    return dict(error='Database unavailable. Please try again.'),503

@app.before_request
def before():
    g.user=None
    if request.endpoint=='static' or request.endpoint=='health':
        return
    if request.method=='POST':
        require(request.is_json and request.headers.get('X-ParkShare')=='1'
                and request.headers.get('Sec-Fetch-Site')!='cross-site','Use the ParkShare site.',403)
        g.data=request.get_json(silent=True)
        require(isinstance(g.data,dict))
    if session.get('uid'):
        with transaction() as c:
            g.user=one(c,"""SELECT id,name,email,role FROM users
                WHERE id=%s AND session_version=%s AND account_state IN ('active','flagged')""",
                (session['uid'],session.get('version',0)))
        if not g.user:
            session.clear()

@app.after_request
def after(r):
    if request.endpoint!='static':
        r.headers['Cache-Control']='no-store'
    r.headers['X-Content-Type-Options']='nosniff'
    r.headers['X-Frame-Options']='DENY'
    r.headers['Referrer-Policy']='strict-origin-when-cross-origin'
    return r

def roles(*allowed):
    def wrap(fn):
        @wraps(fn)
        def view(*a,**kw):
            require(g.user,'Please sign in again.',401)
            require(g.user['role'] in allowed,'This account cannot perform that action.',403)
            return fn(*a,**kw)
        return view
    return wrap

@app.get('/')
@app.get('/auth')
@app.get('/auth/<any(driver,owner,admin):portal>')
@app.get('/dashboard')
def page(portal=None):
    if request.path=='/dashboard' and not g.user:
        return redirect('/auth')
    if (request.path=='/auth' or portal) and g.user:
        return redirect('/dashboard')
    return render_template('index.html',user=g.user)

@app.get('/api/health')
def health():
    with transaction() as c:
        return dict(app='ParkShare',database=one(c,'SELECT DATABASE() AS db')['db'])

@app.post('/api/logout')
def logout():
    session.clear()
    return dict(ok=True)

@app.post('/api/<any(login,signup):mode>')
def auth(mode):
    email=text('email',160).lower()
    pw=g.data.get('password')
    require(re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+',email),'Enter a valid email address.')
    require(isinstance(pw,str) and 8<=len(pw)<=128,'Use 8 to 128 characters for the password.')
    role=g.data.get('role')
    require(role in ('driver','owner','admin'),'Select a sign-in option.')
    version=0
    with transaction() as c:
        if mode=='signup':
            require(role in ('driver','owner'),'Choose driver or owner.',403)
            c.execute('INSERT INTO users(role,email,name,password_hash) VALUES(%s,%s,%s,%s)',
                      (role,email,text('name',70,2),generate_password_hash(pw)))
            uid=c.lastrowid
        else:
            user=one(c,'SELECT id,password_hash,session_version,account_state FROM users WHERE email=%s AND role=%s',(email,role))
            matched=check_password_hash(user['password_hash'] if user else DUMMY,pw)
            require(matched and user,'Check your sign-in role, email and password.',401)
            require(user['account_state'] in ('active','flagged'),'This account is disabled. Contact an administrator.',403)
            uid,version=user['id'],user['session_version']
    session.clear()
    session['uid']=uid
    session['version']=version
    return dict(ok=True)

def expire(c):
    # Time-only reservations close at their scheduled end on the next state read.
    c.execute("""UPDATE bookings SET status='completed',
       left_at=IF(arrived_at IS NULL,NULL,ends)
       WHERE status IN ('reserved','parked') AND ends<=NOW()""")

PUBLIC_PLACES="""p.listed AND p.moderation='approved' AND EXISTS (
    SELECT 1 FROM users host WHERE host.id=p.owner_id AND host.account_state IN ('active','flagged'))"""

def scope():
    if not g.user or g.user['role']=='driver':
        return PUBLIC_PLACES,()
    if g.user['role']=='owner':
        return 'p.owner_id=%s',(g.user['id'],)
    return '1=1',()

@app.get('/api/state')
def state():
    start,end,_=period(request.args)
    role=g.user['role'] if g.user else 'guest'
    uid=g.user['id'] if g.user else 0
    with transaction() as c:
        expire(c)
        where,args=scope()
        if request.args.get('public'):
            where,args=PUBLIC_PLACES,()
            role='guest'
        places=rows(c,f"""SELECT p.*,u.name AS host,
          (SELECT GROUP_CONCAT(a.name ORDER BY a.id SEPARATOR ', ') FROM place_amenities x
           JOIN amenities a ON x.amenity_id=a.id WHERE x.place_id=p.id) amenities,
          (SELECT ROUND(AVG(r.stars),1) FROM reviews r JOIN bookings b ON b.id=r.booking_id
              JOIN slots s ON s.id=b.slot_id WHERE s.place_id=p.id AND r.author_role='driver') rating,
          EXISTS(SELECT 1 FROM favorites f WHERE f.driver_id=%s AND f.place_id=p.id) saved
          FROM places p JOIN users u ON u.id=p.owner_id WHERE {where} ORDER BY p.id""",(uid,*args))
        slots=rows(c,f"""SELECT s.*,EXISTS(SELECT 1 FROM bookings b WHERE b.slot_id=s.id
           AND b.status IN ('reserved','parked') AND b.starts<%s AND b.ends>%s) busy,
           EXISTS(SELECT 1 FROM bookings b WHERE b.slot_id=s.id AND b.status='parked') parked
           FROM slots s JOIN places p ON p.id=s.place_id WHERE {where} ORDER BY s.id""",(end,start,*args))
        by_place={}
        for slot in slots:
            by_place.setdefault(slot['place_id'],[]).append(slot)
        for p in places:
            p['slots']=by_place.get(p['id'],[])
            p['open']=within(p,start,end)
            p['free']=sum(1 for s in p['slots'] if s['enabled'] and not s['busy']) if p['open'] else 0
            if role=='guest':
                for field in ('slots','owner_id','saved','host','moderation','listed'):
                    p.pop(field,None)
        result=dict(places=places,at=start,end=end,now=now(),amenities=rows(c,'SELECT * FROM amenities ORDER BY id'))
        if role=='guest':
            return result
        cond,params={'driver':('driver_id=%s',(uid,)),'owner':('owner_id=%s',(uid,)),
                     'admin':('1=1',())}[role]
        result['role']=role
        result['bookings']=rows(c,f"""SELECT * FROM reservations WHERE {cond}
            ORDER BY FIELD(status,'parked','reserved','completed','cancelled'),
            IF(status='reserved',UNIX_TIMESTAMP(starts),-UNIX_TIMESTAMP(starts))""",params)
        # Only the author and admins see the complaint and its private resolution.
        report_filter="1=1" if role=='admin' else f"r.{cond} AND c.author_role='{role}'"
        result['reports']=rows(c,f"""SELECT c.* FROM complaints c JOIN reservations r ON r.id=c.booking_id
            WHERE {report_filter} ORDER BY c.id DESC""",params)
        if role=='driver':
            result['vehicles']=rows(c,'SELECT plate FROM vehicles WHERE driver_id=%s ORDER BY id DESC',(uid,))
        elif role=='owner':
            result['sales']=rows(c,f"""SELECT day,SUM(revenue) revenue,SUM(refunds) refunds,SUM(orders) orders
               FROM daily_sales WHERE {cond} AND day>=CURDATE()-INTERVAL 13 DAY GROUP BY day ORDER BY day""",params)
        if role=='admin':
            result['sales']=rows(c,"""SELECT * FROM daily_activity
              WHERE day BETWEEN CURDATE()-INTERVAL 29 DAY AND CURDATE() ORDER BY day""")
            result['accounts']=rows(c,"""SELECT id,name,email,role,created_at,account_state
              FROM users ORDER BY id DESC""")
            result['vehicles']=rows(c,'SELECT driver_id,plate FROM vehicles ORDER BY id DESC')
            result['events']=rows(c,'SELECT * FROM account_events ORDER BY id DESC')
        return result

def within(p,start,end):
    midnight=start.replace(hour=0,minute=0,second=0)
    return (p['opens']==0 and p['closes']==24 or
            start>=midnight+timedelta(hours=p['opens']) and end<=midnight+timedelta(hours=p['closes']))

@app.post('/api/places')
@roles('owner')
def create_place():
    d=g.data
    count=number(d.get('count'),1,50)
    opening,closing=number(d.get('opens'),0,23),number(d.get('closes'),1,24)
    require(opening<closing,'Closing time must be after opening time.')
    try:
        lat,lng=float(d['lat']),float(d['lng'])
    except (KeyError,ValueError,TypeError):
        raise Problem('Drop a pin on the map.')
    require(-90<=lat<=90 and -180<=lng<=180,'Check the location.')
    tags=d.get('tags',[])
    require(isinstance(tags,list) and len(tags)<=20)
    with transaction() as c:
        c.execute("""INSERT INTO places(owner_id,name,address,lat,lng,hourly_rate,opens,closes)
            VALUES(%s,%s,%s,%s,%s,%s,%s,%s)""",(g.user['id'],text('name',80,3),text('address',180,4),
            lat,lng,number(d.get('rate'),1,10000),opening,closing))
        pid=c.lastrowid
        for n in range(1,count+1):
            c.execute("INSERT INTO slots(place_id,label) VALUES(%s,%s)",(pid,f'A{n:02}'))
        for tag in set(number(t) for t in tags):
            c.execute("INSERT INTO place_amenities VALUES(%s,%s)",(pid,tag))
        return dict(id=pid),201

@app.post('/api/places/<int:pid>')
@roles('owner','admin','driver')
def edit_place(pid):
    uid,role=g.user['id'],g.user['role']
    d=g.data
    with transaction() as c:
        p=one(c,'SELECT * FROM places WHERE id=%s FOR UPDATE',(pid,))
        require(p,'Space not found.',404)
        if role=='admin':
            require(d.get('moderation') in ('approved','paused'))
            c.execute("UPDATE places SET moderation=%s WHERE id=%s",(d['moderation'],pid))
        elif role=='owner':
            require(p['owner_id']==uid,'You do not own that space.',403)
            require(isinstance(d.get('listed'),bool))
            c.execute("UPDATE places SET hourly_rate=%s,listed=%s WHERE id=%s",
                      (number(d.get('rate'),1,10000),d['listed'],pid))
            if 'enabled' in d:
                require(isinstance(d['enabled'],list))
                enabled={number(n) for n in d['enabled']}
                for slot in rows(c,'SELECT id FROM slots WHERE place_id=%s FOR UPDATE',(pid,)):
                    c.execute('UPDATE slots SET enabled=%s WHERE id=%s',(slot['id'] in enabled,slot['id']))
        else:
            require(d.get('favorite') in (True,False))
            if d['favorite']:
                c.execute('INSERT IGNORE INTO favorites VALUES(%s,%s)',(uid,pid))
            else:
                c.execute('DELETE FROM favorites WHERE driver_id=%s AND place_id=%s',(uid,pid))
    return dict(ok=True)

@app.post('/api/book')
@roles('driver')
def book():
    d=g.data
    start,end,hours=period(d)
    plate=re.sub('[ -]','',text('plate',16).upper())
    require(re.fullmatch('[A-Z0-9]{4,16}',plate),'Enter a vehicle registration number.')
    method=d.get('method')
    require(method in ('Card','UPI','Wallet'),'Select a simulated payment method.')
    with transaction() as c:
        # Lock in a fixed order. Concurrent requests see committed overlaps after waiting.
        p=one(c,"SELECT * FROM places WHERE id=%s FOR UPDATE",(number(d.get('place')),))
        require(p and p['listed'] and p['moderation']=='approved' and within(p,start,end),
                'Space unavailable during these hours.',409)
        # Serialize new reservations with account suspensions and deletions.
        parties=rows(c,"""SELECT id FROM users WHERE id IN (%s,%s)
            AND account_state IN ('active','flagged') FOR SHARE""",(p['owner_id'],g.user['id']))
        require(len(parties)==2,'An account is disabled. Refresh to see available spaces.',409)
        require(number(d.get('rate'),1,10000)==p['hourly_rate'],'Price changed. Refresh and confirm again.',409)
        slot=one(c,"SELECT id FROM slots WHERE place_id=%s AND id=%s AND enabled FOR UPDATE",
                 (p['id'],number(d.get('slot'))))
        require(slot,'Choose an enabled bay.',409)
        c.execute("""INSERT INTO vehicles(driver_id,plate) VALUES(%s,%s)
            ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)""",(g.user['id'],plate))
        vid=c.lastrowid
        clash=one(c,"""SELECT id FROM bookings WHERE (vehicle_id=%s OR slot_id=%s)
            AND status IN ('reserved','parked') AND starts<%s AND ends>%s LIMIT 1""",
            (vid,slot['id'],end,start))
        require(not clash,'This vehicle or bay is already booked for that time.',409)
        c.execute('INSERT INTO bookings(vehicle_id,slot_id,starts,ends) VALUES(%s,%s,%s,%s)',
                  (vid,slot['id'],start,end))
        bid=c.lastrowid
        c.execute('INSERT INTO payments(booking_id,amount,method) VALUES(%s,%s,%s)',
                  (bid,hours*p['hourly_rate'],method))
        return dict(id=bid),201

@app.post('/api/bookings/<int:bid>/<action>')
@roles('owner','driver','admin')
def change(bid,action):
    role,uid=g.user['role'],g.user['id']
    with transaction() as c:
        b=one(c,"""SELECT b.*,v.driver_id,p.owner_id FROM bookings b JOIN vehicles v ON v.id=b.vehicle_id
            JOIN slots s ON s.id=b.slot_id JOIN places p ON p.id=s.place_id WHERE b.id=%s FOR UPDATE""",(bid,))
        require(b and (role=='admin' or b['driver_id']==uid or b['owner_id']==uid),'Booking not found.',404)
        current=now()
        if action=='cancel':
            require(b['status']=='reserved' and current<b['ends'],'Only unused, unexpired bookings can be cancelled.',409)
            reason=text('reason',500,3) if role=='admin' else 'Cancelled by '+role
            c.execute('INSERT INTO cancellations(booking_id,actor_id,reason) VALUES(%s,%s,%s)',
                      (bid,uid,reason))
            c.execute("UPDATE bookings SET status='cancelled' WHERE id=%s",(bid,))
            c.execute("UPDATE payments SET state='refunded',refunded_at=NOW() WHERE booking_id=%s",(bid,))
        elif action=='arrive':
            require(b['status']=='reserved' and b['starts']<=current<b['ends'],'Check in during your reservation.',409)
            c.execute("UPDATE bookings SET status='parked',arrived_at=%s WHERE id=%s",(current,bid))
        elif action=='leave':
            require(b['status']=='parked','This car is not checked in.',409)
            c.execute("UPDATE bookings SET status='completed',left_at=LEAST(ends,NOW()) WHERE id=%s",(bid,))
        elif action=='review' and role in ('driver','owner'):
            require(b['status']=='completed' and b['arrived_at'],'Review a completed visit.',409)
            c.execute("INSERT INTO reviews(booking_id,author_role,stars,comment) VALUES(%s,%s,%s,%s)",
                      (bid,role,number(g.data.get('stars'),1,5),text('comment',350)))
        elif action=='report' and role in ('driver','owner'):
            c.execute("INSERT INTO complaints(booking_id,author_role,message) VALUES(%s,%s,%s)",
                      (bid,role,text('message',500)))
        elif action=='resolve' and role=='admin':
            author=g.data.get('author_role','driver')
            require(author in ('driver','owner'))
            c.execute("""UPDATE complaints SET response=%s,resolved_by=%s,resolved_at=NOW()
                WHERE booking_id=%s AND author_role=%s AND resolved_at IS NULL""",
                (text('response',500),uid,bid,author))
            require(c.rowcount==1,'No open report.',409)
        else:
            raise Problem('Action not allowed.',403)
        return dict(ok=True)

# Flags are internal warnings. Suspending or deleting disables login and discovery.
TRANSITIONS={
    'active':{'flag':'flagged','suspend':'suspended','delete':'deleted'},
    'flagged':{'clear':'active','suspend':'suspended','delete':'deleted'},
    'suspended':{'restore':'active','delete':'deleted'},
    'deleted':{'restore':'active'},
}

@app.post('/api/accounts/<int:uid>/<action>')
@roles('admin')
def moderate(uid,action):
    reason=text('reason',500,3)
    with transaction() as c:
        user=one(c,'SELECT role,account_state FROM users WHERE id=%s FOR UPDATE',(uid,))
        require(user,'Account not found.',404)
        require(user['role']!='admin','Administrator accounts are protected.',403)
        old=user['account_state']
        target=TRANSITIONS[old].get(action)
        require(target,'This action is unavailable for the current account status.',409)
        disable=target in ('suspended','deleted')
        if disable:
            active=one(c,"""SELECT id FROM reservations WHERE (owner_id=%s OR driver_id=%s)
                AND status IN ('reserved','parked') AND ends>NOW() LIMIT 1""",(uid,uid))
            require(not active,'Cancel unused bookings or check out parked cars before disabling this account.',409)
        c.execute("""UPDATE users SET account_state=%s,session_version=session_version+%s
                     WHERE id=%s""",(target,int(disable),uid))
        c.execute("""INSERT INTO account_events(account_id,admin_id,previous_state,new_state,reason)
                     VALUES(%s,%s,%s,%s,%s)""",(uid,g.user['id'],old,target,reason))
        return dict(ok=True)

if __name__=='__main__':
    server=make_server('127.0.0.1',5010,app,threaded=True)
    server.timeout=.35
    pid=STATE/'web.pid'
    pid.write_text(str(os.getpid()))
    try:
        while not (STATE/'stop').exists():
            server.handle_request()
    finally:
        server.server_close()
        pid.unlink(missing_ok=True)
