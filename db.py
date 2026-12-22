"""Private socket-only MySQL instance. Datetimes at the database boundary are IST."""
from contextlib import contextmanager
from datetime import datetime, timezone, timedelta
import os
from pathlib import Path
import mysql.connector
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent
STATE = ROOT / ".runtime"
SOCKET = STATE / "mysql.sock"
load_dotenv(ROOT / ".env", override=True)
DB_HOST = os.getenv("DB_HOST")
DB_PORT = int(os.getenv("DB_PORT", "0")) if os.getenv("DB_PORT") else None
IST = timezone(timedelta(hours=5, minutes=30))

def now():
    return datetime.now(IST).replace(tzinfo=None, microsecond=0)

def connect():
    options = dict(user="parkshare", password=os.environ['DB_PASSWORD'],
        database="parkshare_db", time_zone="+05:30")
    host = DB_HOST or os.getenv("DB_HOST")
    port = DB_PORT or (int(os.environ["DB_PORT"]) if os.getenv("DB_PORT") else 3306)
    if host:
        options.update(host=host, port=port)
    else:
        options["unix_socket"] = str(SOCKET)
    return mysql.connector.connect(**options)

@contextmanager
def transaction():
    con = connect()
    try:
        con.start_transaction(isolation_level="READ COMMITTED")
        with con.cursor(dictionary=True, buffered=True) as cur:
            yield cur
        con.commit()
    except Exception:
        con.rollback()
        raise
    finally:
        con.close()

def rows(c, sql, args=()):
    c.execute(sql, args)
    return c.fetchall()

def one(c, sql, args=()):
    c.execute(sql, args)
    return c.fetchone()
