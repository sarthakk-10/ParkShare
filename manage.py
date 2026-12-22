"""Start, stop and test ParkShare without touching a system MySQL service."""
import os
import secrets
import shutil
import subprocess
import sys
import time
from urllib.request import urlopen
from pathlib import Path
from tempfile import TemporaryDirectory
import mysql.connector as mysql
from dotenv import dotenv_values
from db import ROOT, SOCKET, STATE
from seed import ACCOUNTS, ensure_marketplace, seed

PORT = int(os.getenv('PARKSHARE_PORT', '5010'))
URL=f'http://127.0.0.1:{PORT}'
WINDOWS = os.name == 'nt'
DB_HOST = '127.0.0.1' if WINDOWS else None
DB_PORT = 3310 if WINDOWS else None
os.chdir(ROOT)
os.umask(0o077)
STATE.mkdir(mode=0o700, exist_ok=True)

def admin(folder, password):
    options = dict(user='root', password=password, time_zone='+05:30', connection_timeout=3)
    if WINDOWS:
        options.update(host=DB_HOST, port=DB_PORT)
    else:
        options['unix_socket'] = str(folder/'mysql.sock')
    return mysql.connect(**options)

def mysql_server():
    if not WINDOWS:
        return 'mysqld'
    candidates = [
        os.getenv('PARKSHARE_MYSQLD'),
        r'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqld.exe',
        r'C:\Program Files\MariaDB 13.0\bin\mysqld.exe',
    ]
    for candidate in candidates:
        if candidate and (Path(candidate).exists() or shutil.which(candidate)):
            return candidate
    return shutil.which('mysqld') or 'mysqld.exe'

def launch(folder, root_pw):
    marker = folder/'mysql.pid' if WINDOWS else folder/'mysql.sock'
    if marker.exists():
        try:
            admin(folder,root_pw).close()
            return
        except mysql.Error as exc:
            if exc.errno==1045:
                admin(folder,'').close()
                return
    db=folder/'data'
    cmd=[mysql_server(),'--no-defaults',f'--datadir={db}',f'--pid-file={folder}/mysql.pid',
         f'--log-error={folder}/mysql.log','--mysqlx=OFF','--skip-log-bin',
         '--default-time-zone=+05:30','--innodb-buffer-pool-size=64M']
    if WINDOWS:
        cmd += [f'--port={DB_PORT}',f'--bind-address={DB_HOST}']
    else:
        cmd += [f'--socket={folder}/mysql.sock','--skip-networking']
    if not db.exists():
        subprocess.run(cmd+['--initialize-insecure'],check=True)
    if WINDOWS:
        subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                         stdin=subprocess.DEVNULL, creationflags=subprocess.CREATE_NO_WINDOW)
        for _ in range(80):
            try:
                admin(folder, '').close()
                break
            except mysql.Error:
                time.sleep(.15)
        else:
            raise SystemExit('MySQL startup timed out. Check .runtime/mysql.log.')
    else:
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
        for host in ('localhost', '127.0.0.1') if WINDOWS else ('localhost',):
            cur.execute(f"CREATE USER IF NOT EXISTS 'parkshare'@'{host}' IDENTIFIED BY %s",(app_pw,))
            cur.execute(f"GRANT SELECT,INSERT,UPDATE,DELETE,EXECUTE ON parkshare_db.* TO 'parkshare'@'{host}'")
        cur.execute('CREATE TABLE IF NOT EXISTS migrations (version INT PRIMARY KEY)')
        for num,file in [(1,'01_schema.sql'),(2,'02_logic.sql'),(4,'04_integrity.sql')]:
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
        cur.execute('SELECT version FROM migrations WHERE version=5')
        if not cur.fetchone():
            cur.execute("""SELECT COUNT(*) AS present FROM information_schema.columns
                WHERE table_schema=DATABASE() AND table_name='places' AND column_name='space_type'""")
            if not cur.fetchone()[0]:
                cur.execute("""ALTER TABLE places ADD COLUMN space_type
                    ENUM('private_home','private_garage','gym_fitness','business_visitor','campus','community_venue')
                    NOT NULL DEFAULT 'private_home' AFTER name""")
            script=(ROOT/'sql'/'05_marketplace.sql').read_text()
            for query in script.split(';'):
                if query.strip():
                    cur.execute(query)
            cur.execute('INSERT INTO migrations VALUES(5)')
            conn.commit()
        cur.execute('SELECT version FROM migrations WHERE version=6')
        if not cur.fetchone():
            script=(ROOT/'sql'/'06_neighborhoods.sql').read_text()
            for query in script.split(';'):
                if query.strip():
                    cur.execute(query)
            cur.execute('INSERT INTO migrations VALUES(6)')
            conn.commit()
        ensure_marketplace(cur)
        conn.commit()

def key():
    return secrets.token_urlsafe(24)

def setup():
    cfg=ROOT/'.env'
    if not cfg.exists():
        if WINDOWS:
            cfg.write_text(f'SECRET_KEY={key()}\nDB_PASSWORD={key()}\nDB_HOST={DB_HOST}\nDB_PORT={DB_PORT}\n')
        else:
            cfg.write_text(f'SECRET_KEY={key()}\nDB_PASSWORD={key()}\n')
    if WINDOWS:
        os.environ.update(DB_HOST=DB_HOST, DB_PORT=str(DB_PORT))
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
    if WINDOWS:
        (STATE/'client.cnf').write_text(
            f"[client]\nhost={DB_HOST}\nport={DB_PORT}\nuser=parkshare\n"
            f"password={dotenv_values(cfg)['DB_PASSWORD']}\n")
    else:
        (STATE/'client.cnf').write_text(
            f"[client]\nuser=parkshare\npassword={dotenv_values(cfg)['DB_PASSWORD']}\n"
            f"protocol=socket\nsocket={SOCKET}\n")
    (STATE/'seeded').touch()

def shutdown(folder, pw):
    marker = folder/'mysql.pid' if WINDOWS else folder/'mysql.sock'
    if marker.exists():
        with admin(folder,pw) as con:
            con.cursor().execute('SHUTDOWN')
        for _ in range(120):
            if not (folder/'mysql.pid').exists():
                return
            time.sleep(.1)
        raise SystemExit("Waiting for MySQL to stop. Check the local MySQL log.")

def test():
    global DB_PORT
    saved_port = DB_PORT
    if WINDOWS:
        DB_PORT = 3311
    temp_args = dict(prefix='ps-test-')
    if not WINDOWS:
        temp_args['dir'] = '/private/tmp'
    else:
        temp_args['ignore_cleanup_errors'] = True
    with TemporaryDirectory(**temp_args) as path:
        folder=Path(path)
        rp,ap=key(),key()
        try:
            prepare(folder,rp,ap,{name:'temporary-test' for name, _, _ in ACCOUNTS})
            env=dict(os.environ, PS_TEST_PASSWORD=ap)
            if WINDOWS:
                env.update(PS_TEST_HOST=DB_HOST, PS_TEST_PORT=str(DB_PORT))
            else:
                env['PS_TEST_SOCKET'] = str(folder/'mysql.sock')
            return subprocess.call([sys.executable,'-m','pytest','-q'],env=env)
        finally:
            shutdown(folder,rp)
            DB_PORT = saved_port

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
    if not WINDOWS:
        import fcntl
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
        if (STATE/'mysql.pid' if WINDOWS else SOCKET).exists():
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
