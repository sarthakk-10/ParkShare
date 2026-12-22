import os
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from pathlib import Path
from datetime import timedelta
import pytest
import uuid
from mysql.connector import DatabaseError
import db

if not os.getenv('PS_TEST_SOCKET'):
    pytest.skip('Use python manage.py test (isolated MySQL instance)',allow_module_level=True)
sock=Path(os.environ['PS_TEST_SOCKET'])
assert sock.parent.name.startswith('ps-test-') and sock.parent.parent==Path('/private/tmp')
db.SOCKET=sock
os.environ['DB_PASSWORD']=os.environ['PS_TEST_PASSWORD']
os.environ['SECRET_KEY']='testing-private-instance-only'
from app import app
app.config.update(TESTING=True)

def post(client,url,**data):
    return client.post('/api/'+url,json=data,headers={'X-ParkShare':'1'})

@pytest.fixture(scope='session', autouse=True)
def check_initial_data():
    with db.transaction() as c:
        assert db.one(c,"SELECT COUNT(*) n FROM users WHERE role='driver'")['n']==0
        assert db.one(c,"SELECT COUNT(*) n FROM users WHERE role='owner'")['n']==3
        assert db.one(c,"SELECT COUNT(*) n FROM users WHERE role='admin'")['n']==1
        for table in ('vehicles','bookings','payments','booking_events','reviews','complaints','favorites'):
            assert db.one(c,'SELECT COUNT(*) n FROM '+table)['n']==0
        inventory=db.rows(c,'SELECT * FROM listing_inventory')
        assert len(inventory)==len({p['owner_id'] for p in inventory})==3
        assert sum(p['enabled_bays'] for p in inventory)==15

def login(role,account=None):
    if role=='driver':
        return signup('driver')

    client=app.test_client()
    assert post(client,'login',role=role,email=(account or role)+'@parkshare.test',password='temporary-test').status_code==200
    return client

def signup(role):
    c=app.test_client()
    assert post(c,'signup',email=uuid.uuid4().hex+'@example.org',role=role,name='Test User',password='valid-pass').status_code==200
    return c

def reserve(client,slot,plate,**extra):
    return post(client,'book',place=1,slot=slot,plate=plate,hours=2,method='UPI',rate=15,**extra)

def test_state():
    c=app.test_client()
    assert c.get('/dashboard').status_code==302
    state=c.get('/api/state').json
    assert len(state['places'])==3 and 'bookings' not in state
    assert c.post('/api/logout',json={}).status_code==403
    assert post(c,'signup',name='Fake',email='fake@example.org',role='admin',password='long-pass').status_code==403
    assert 'accounts' in login('admin').get('/api/state').json
    assert 'accounts' not in login('owner').get('/api/state').json

def test_lifecycle():
    driver=login('driver')
    b=reserve(driver,1,'KA0111')
    assert b.status_code==201,b.json
    path=f"bookings/{b.json['id']}/"
    assert reserve(driver,2,'KA0111').status_code==409
    assert post(driver,path+'arrive').status_code==200
    assert post(driver,path+'cancel').status_code==409
    assert post(login('owner'),path+'leave').status_code==200
    assert post(driver,path+'review',stars=5,comment='Great').status_code==200
    assert post(driver,path+'report',message='Pin issue').status_code==200
    assert post(driver,path+'resolve',response='Done').status_code==403
    assert post(login('admin'),path+'resolve',response='Fixed').status_code==200
    with db.transaction() as c:
        assert len(db.rows(c,'SELECT * FROM booking_events WHERE booking_id=%s',(b.json['id'],)))==3

def test_racing_drivers():
    a,b=login('driver'),signup('driver')
    barrier=Barrier(2)
    def attempt(i):
        barrier.wait()
        return reserve([a,b][i],2,'TEST'+str(i))
    with ThreadPoolExecutor(max_workers=2) as pool:
        responses=list(pool.map(attempt,[0,1]))
    assert sorted(r.status_code for r in responses)==[201,409]
    win=next(i for i,r in enumerate(responses) if r.status_code==201)
    path=f"bookings/{responses[win].json['id']}/cancel"
    assert post([a,b][1-win],path).status_code==404
    assert post([a,b][win],path).status_code==200
    assert post([a,b][win],path).status_code==409

def test_intervals():
    c=login('driver')
    def at(n):
        return (db.now()+timedelta(hours=n)).strftime('%Y-%m-%dT%H:%M')
    b=reserve(c,3,'TEST3',at=at(2))
    assert b.status_code==201
    assert post(c,f"bookings/{b.json['id']}/arrive").status_code==409
    assert reserve(c,3,'TEST4',at=at(3)).status_code==409
    assert reserve(c,3,'TEST4',at=at(4)).status_code==201
    with db.transaction() as cur:
        cur.callproc('available_slots',(1,at(3),at(5)))
        result=next(cur.stored_results())
        assert 3 not in [s['id'] for s in result.fetchall()]

def test_moderation():
    c=signup('owner')
    data=dict(name='Test Street',address='Example street',rate=25,lat=13.131,lng=77.57,count=3,opens=8,closes=19,tags=[1])
    assert post(login('driver'),'places',**data).status_code==403
    pid=post(c,'places',**data).json['id']
    path='places/'+str(pid)
    assert post(login('owner'),path,listed=True,rate=35).status_code==403
    assert post(c,path,moderation='approved').status_code==400
    guest=app.test_client()
    def public():
        return [p['id'] for p in guest.get('/api/state').json['places']]
    assert pid not in public()
    assert post(login('admin'),path,moderation='approved').status_code==200
    assert pid in public()
    assert post(c,path,listed=False,rate=35).status_code==200
    assert pid not in public()


def test_role_login_and_isolation():
    for role in ('driver','owner','admin'):
        assert app.test_client().get('/auth/'+role).status_code==200
    c=app.test_client()
    credentials=dict(email='owner@parkshare.test',password='temporary-test')
    assert post(c,'login',**credentials).status_code==400
    for role in ('admin','driver'):
        assert post(c,'login',role=role,**credentials).status_code==401
    assert c.get('/dashboard').status_code==302
    places=[]
    for account in ('owner','owner2','owner3'):
        scoped=login('owner',account).get('/api/state').json['places']
        assert len(scoped)==1
        places.append(scoped[0]['id'])
    assert len(set(places))==3
    assert post(login('owner','owner2'),'places/1',listed=False,rate=18).status_code==403

def test_database_state_guards():
    b=reserve(login('driver'),4,'TEMP14').json['id']
    for statement in ("UPDATE payments SET state='refunded' WHERE booking_id=%s",
                      "UPDATE bookings SET status='parked' WHERE id=%s"):
        with pytest.raises(DatabaseError) as exc:
            with db.transaction() as c:
                c.execute(statement,(b,))
        assert exc.value.errno==3819

def test_two_way_feedback_and_complaint_privacy():
    driver,owner,admin=login('driver'),login('owner'),login('admin')
    bid=reserve(driver,5,'RATING11').json['id']
    path=f'bookings/{bid}/'
    def rate(who,n):
        return post(who,path+'review',stars=n,comment=f'{n} stars <test>')
    assert rate(owner,5).status_code==409
    assert post(driver,path+'arrive').status_code==200
    assert post(owner,path+'leave').status_code==200
    assert rate(login('owner','owner2'),5).status_code==404
    assert rate(login('driver'),3).status_code==404
    assert rate(admin,4).status_code==403
    assert rate(owner,0).status_code==400
    assert rate(driver,5).status_code==200
    assert rate(owner,1).status_code==200
    assert rate(owner,3).status_code==409
    assert rate(driver,3).status_code==409
    for who,msg in ((driver,'Owner issue'),(owner,'Driver issue')):
        assert post(who,path+'report',message=msg).status_code==200
        assert post(who,path+'report',message=msg).status_code==409
    def reports(who):
        return [r for r in who.get('/api/state').json['reports'] if r['booking_id']==bid]
    assert len(reports(admin))==2
    assert not reports(login('owner','owner2'))
    assert post(admin,path+'resolve',author_role='owner',response='Contacted').status_code==200
    assert post(admin,path+'resolve',author_role='owner',response='Changed').status_code==409
    assert [r['message'] for r in reports(driver)]==['Owner issue']
    assert reports(driver)[0]['response'] is None
    assert [r['message'] for r in reports(owner)]==['Driver issue']
    assert reports(owner)[0]['response']=='Contacted'
    for who in (admin,owner,driver):
        s=who.get('/api/state').json
        visit,=[b for b in s['bookings'] if b['id']==bid]
        assert visit['comment']=='5 stars <test>' and visit['owner_comment']=='1 stars <test>'
        assert s['places'][0]['rating']==5
    public=driver.get('/api/state?public=1').json
    assert not {'reports','events','accounts','bookings'} & public.keys()


def test_moderation_history_refund_and_account_access():
    admin,driver=login('admin'),login('driver')
    with driver.session_transaction() as session:
        uid=session['uid']
    path=f'accounts/{uid}/'
    state=admin.get('/api/state').json
    a=next(a for a in state['accounts'] if a['id']==uid)
    admin_id=next(a['id'] for a in state['accounts'] if a['role']=='admin')
    assert not {'password_hash','session_version'} & a.keys()
    assert post(driver,path+'flag',reason='test').status_code==403
    assert post(admin,f'accounts/{admin_id}/delete',reason='test').status_code==403
    assert post(admin,path+'flag',reason=' ').status_code==400
    assert post(admin,path+'flag',reason='Check account').status_code==200
    assert post(admin,path+'flag',reason='Duplicate').status_code==409
    assert post(admin,path+'clear',reason='Verified').status_code==200
    bid=reserve(driver,6,'ACT101').json['id']
    assert post(admin,path+'delete',reason='Review').status_code==409
    assert post(admin,'accounts/1/suspend',reason='Active booking').status_code==409
    cancel=f'bookings/{bid}/cancel'
    assert post(admin,cancel).status_code==400
    assert post(admin,cancel,reason='Parking closed').status_code==200
    assert post(admin,cancel,reason='Duplicate').status_code==409
    visit=driver.get('/api/state').json['bookings'][0]
    assert visit['state']=='refunded' and visit['cancel_reason']=='Parking closed'
    assert visit['cancelled_by']==admin_id
    credentials=dict(role='driver',email=a['email'],password='valid-pass')
    assert post(admin,path+'suspend',reason='Disabled').status_code==200
    assert post(app.test_client(),'login',**credentials).status_code==403
    assert post(admin,path+'restore',reason='Approved').status_code==200
    assert driver.get('/dashboard').status_code==302
    assert post(driver,'login',**credentials).status_code==200
    assert post(admin,path+'delete',reason='Requested').status_code==200
    assert post(driver,'book').status_code==401
    assert post(driver,'login',**credentials).status_code==403
    updated=admin.get('/api/state').json
    assert len([e for e in updated['events'] if e['account_id']==uid])==5
    assert 'events' not in login('owner').get('/api/state').json
    assert next(b for b in updated['bookings'] if b['id']==bid)['status']=='cancelled'
    totals=updated['sales'][-1]
    old=state['sales'][-1] if state['sales'] else dict(revenue=0,orders=0,refunds=0,bays=0)
    assert totals['revenue']==old['revenue'] and totals['bays']==old['bays']
    assert totals['refunds']==old['refunds']+30 and totals['orders']==old['orders']+1


def test_disabled_owner_visibility():
    owner,driver,admin=login('owner','owner3'),login('driver'),login('admin')
    p=owner.get('/api/state').json['places'][0]
    path=f"accounts/{p['owner_id']}/"
    assert post(admin,path+'delete',reason='Owner request').status_code==200
    assert owner.get('/dashboard').status_code==302
    assert p['id'] not in [x['id'] for x in driver.get('/api/state').json['places']]
    assert post(driver,'book',place=p['id'],slot=p['slots'][0]['id'],plate='TEST12',
                hours=1,method='Card',rate=p['hourly_rate']).status_code==409
    with db.transaction() as c:
        c.callproc('available_slots',(p['id'],db.now(),db.now()+timedelta(hours=1)))
        assert not next(c.stored_results()).fetchall()
    assert post(admin,path+'restore',reason='Reactivated').status_code==200
    assert p['id'] in [x['id'] for x in driver.get('/api/state').json['places']]
