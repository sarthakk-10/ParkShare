#!/bin/bash
set -eu
cd "$(dirname "$0")"
.venv/bin/python manage.py stop
