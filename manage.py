"""Start, stop and test ParkShare without touching a system MySQL service."""
import fcntl
import os
import secrets
import subprocess
import sys
import time
from urllib.request import urlopen
from pathlib import Path
from tempfile import TemporaryDirectory
import mysql.connector as mysql
from dotenv import dotenv_values
from db import ROOT, SOCKET, STATE
from seed import ACCOUNTS, seed

URL='http://127.0.0.1:5010'
os.chdir(ROOT)
os.umask(0o077)
STATE.mkdir(mode=0o700, exist_ok=True)

def admin(folder, password):
    return mysql.connect(unix_socket=str(folder/'mysql.sock'), user='root',password=password,
                         time_zone='+05:30', connection_timeout=3)

def launch(folder, root_pw):
    if (folder/'mysql.sock').exists():
        try:
            admin(folder,root_pw).close()
            return
        except mysql.Error as exc:
            if exc.errno==1045:
                admin(folder,'').close()
                return
    db=folder/'data'
    cmd=['mysqld','--no-defaults',f'--datadir={db}',f'--pid-file={folder}/mysql.pid',
         f'--socket={folder}/mysql.sock',f'--log-error={folder}/mysql.log','--skip-networking',
         '--mysqlx=OFF','--skip-log-bin','--default-time-zone=+05:30','--innodb-buffer-pool-size=64M']
    if not db.exists():
        subprocess.run(cmd+['--initialize-insecure'],check=True)
    subprocess.run(cmd+['--daemonize'],check=True)

def prepare(folder,root_pw,app_pw,passwords):
    launch(folder,root_pw)
    try:
        conn=admin(folder,root_pw)
    except mysql.Error as exc:
        if exc.errno!=1045:
            raise
        conn=admin(folder,'')
        conn.cursor().execute("ALTER USER 'root'@'localhost' IDENTIFIED BY %s",(root_pw,))
    with conn,conn.cursor(buffered=True) as cur:
        cur.execute('CREATE DATABASE IF NOT EXISTS parkshare_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci')
        cur.execute('USE parkshare_db')
        cur.execute("CREATE USER IF NOT EXISTS 'parkshare'@'localhost' IDENTIFIED BY %s",(app_pw,))
        cur.execute("GRANT SELECT,INSERT,UPDATE,DELETE,EXECUTE ON parkshare_db.* TO 'parkshare'@'localhost'")
        cur.execute('CREATE TABLE IF NOT EXISTS migrations (version INT PRIMARY KEY)')
        for num,file in [(1,'01_schema.sql'),(2,'02_logic.sql'),(4,'04_integrity.sql'),(5,'05_admin.sql')]:
            cur.execute('SELECT version FROM migrations WHERE version=%s',(num,))
            if cur.fetchone():
                continue
            script=(ROOT/'sql'/file).read_text()
            for query in script.split(';'):
                if query.strip():
                    cur.execute(query)
            cur.execute('INSERT INTO migrations VALUES(%s)',(num,))
            conn.commit()
        cur.execute('SELECT version FROM migrations WHERE version=3')
        if not cur.fetchone():
            seed(cur,passwords)
            cur.execute('INSERT INTO migrations VALUES(3)')
            conn.commit()

def key():
    return secrets.token_urlsafe(24)

def setup():
    cfg=ROOT/'.env'
    if not cfg.exists():
        cfg.write_text(f'SECRET_KEY={key()}\nDB_PASSWORD={key()}\n')
    admin_file=STATE/'admin'
    if not admin_file.exists():
        admin_file.write_text(key())
    logins=ROOT/'Demo Logins.txt'
    demo={}
    if not (STATE/'seeded').exists():
        if not logins.exists():
            logins.write_text(''.join(f'{role}@parkshare.test  {secrets.token_urlsafe(10)}\n'
                                      for role, _, _ in ACCOUNTS))
        for line in logins.read_text().splitlines():
            email,pw=line.split()
            demo[email.split('@')[0]]=pw
    prepare(STATE,admin_file.read_text(),dotenv_values(cfg)['DB_PASSWORD'],demo)
    (STATE/'client.cnf').write_text(
        f"[client]\nuser=parkshare\npassword={dotenv_values(cfg)['DB_PASSWORD']}\n"
        f"protocol=socket\nsocket={SOCKET}\n")
    (STATE/'seeded').touch()

def shutdown(folder, pw):
    if (folder/'mysql.sock').exists():
        with admin(folder,pw) as con:
            con.cursor().execute('SHUTDOWN')
        for _ in range(120):
            if not (folder/'mysql.pid').exists():
                return
            time.sleep(.1)
        raise SystemExit("Waiting for MySQL to stop. Check the local MySQL log.")

def test():
    with TemporaryDirectory(dir='/private/tmp',prefix='ps-test-') as path:
        folder=Path(path)
        rp,ap=key(),key()
        try:
            prepare(folder,rp,ap,{name:'temporary-test' for name, _, _ in ACCOUNTS})
            env=dict(os.environ,PS_TEST_SOCKET=str(folder/'mysql.sock'),PS_TEST_PASSWORD=ap)
            return subprocess.call([sys.executable,'-m','pytest','-q'],env=env)
        finally:
            shutdown(folder,rp)

def up():
    try:
        with urlopen(URL+'/api/health',timeout=2) as r:
            return b'ParkShare' in r.read()
    except OSError:
        return False

def main():
    action=sys.argv[1] if len(sys.argv)>1 else 'start'
    if action=='test':
        return test()
    lock=(STATE/'control').open('a')
    fcntl.flock(lock,fcntl.LOCK_EX)
    if action=='stop':
        if (STATE/'web.pid').exists():
            (STATE/'stop').touch()
            for _ in range(60):
                if not (STATE/'web.pid').exists():
                    break
                time.sleep(.1)
            else:
                if up():
                    raise SystemExit('Web server is still running.')
        if SOCKET.exists():
            shutdown(STATE,(STATE/'admin').read_text())
        print('ParkShare stopped.')
        return
    setup()
    if action=='setup':
        return
    if not up():
        (STATE/'stop').unlink(missing_ok=True)
        with (STATE/'app.log').open('ab') as log:
            proc=subprocess.Popen([sys.executable,'app.py'],stdout=log,stderr=log,
                                  stdin=subprocess.DEVNULL,start_new_session=True)
        for _ in range(80):
            if proc.poll() is not None:
                raise SystemExit('Could not start ParkShare. Check .runtime/app.log and port 5010.')
            if up():
                break
            time.sleep(.15)
        else:
            raise SystemExit("Startup timed out. Check .runtime/app.log.")
    print('ParkShare is running at',URL)
    print('Local demo credentials are in Demo Logins.txt.')

if __name__=='__main__':
    sys.exit(main())
