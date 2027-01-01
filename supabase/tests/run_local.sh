#!/usr/bin/env bash
# Spins up a throwaway PostgreSQL cluster, applies every migration and runs the RLS tests.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
PGBIN="$(dirname "$(ls /usr/lib/postgresql/*/bin/initdb | tail -1)")"
DIR="$(mktemp -d)"
trap '"$PGBIN/pg_ctl" -D "$DIR/data" stop -m immediate >/dev/null 2>&1 || true; rm -rf "$DIR"' EXIT
"$PGBIN/initdb" -D "$DIR/data" -U postgres >/dev/null
"$PGBIN/pg_ctl" -D "$DIR/data" -o "-k $DIR -p 54329 -c listen_addresses=''" -l "$DIR/log" start >/dev/null
PSQL=(psql -h "$DIR" -p 54329 -U postgres -v ON_ERROR_STOP=1 -q)
"${PSQL[@]}" -c "create database allward_test" >/dev/null
"${PSQL[@]}" -d allward_test -f "$HERE/local_auth_stub.sql"
for f in "$HERE"/../migrations/*.sql; do "${PSQL[@]}" -d allward_test -f "$f"; done
"${PSQL[@]}" -d allward_test -f "$HERE/rls_test.sql"
"${PSQL[@]}" -d allward_test -f "$HERE/groups_test.sql"
