#!/bin/bash
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if [ ! -S .runtime/mysql.sock ]; then
    echo "Start ParkShare first."
    exit 1
fi
if [ -t 0 ] || [ "${1:-}" = "--reports" ]; then
    echo "ParkShare demonstration reports"
    mysql --defaults-file="$PWD/.runtime/client.cnf" parkshare_db < sql/03_reports.sql
    if [ "${1:-}" = "--reports" ]; then exit 0; fi
    echo "Connected to parkshare_db. Enter SQL queries below. Type quit to exit."
fi
exec mysql --defaults-file="$PWD/.runtime/client.cnf" parkshare_db
