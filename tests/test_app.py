import os
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from pathlib import Path
from datetime import timedelta
import pytest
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

def login(role):
    client=app.test_client()
    assert post(client,'login',email=role+'@parkshare.test',password='temporary-test').status_code==200
    return client

def signup(role):
    c=app.test_client()
    assert post(c,'signup',email='new'+role+'@example.org',role=role,name='Test User',password='valid-pass').status_code==200
    return c

def reserve(client,slot,plate,**extra):
    return post(client,'book',place=1,slot=slot,plate=plate,hours=2,method='UPI',rate=35,**extra)

def test_state():
    c=app.test_client()
    assert c.get('/dashboard').status_code==302
    state=c.get('/api/state').json
    assert len(state['places'])==8 and 'bookings' not in state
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
    data=dict(name='Test Street',address='Example street',rate=25,lat=13.35,lng=74.78,count=3,opens=8,closes=19,tags=[1])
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
