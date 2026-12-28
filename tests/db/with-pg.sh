#!/usr/bin/env bash
# Dựng PostgreSQL tạm, chạy mọi migration, rồi chạy lệnh được truyền vào với PGHOST/PGPORT/PGUSER/PGDATABASE đã đặt.
# Cần gói PostgreSQL (initdb, pg_ctl) và quyền chạy với tư cách người dùng "postgres" (root hoặc sudo không mật khẩu).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
[ -x "$BIN/initdb" ] || { echo "Không tìm thấy initdb. Cài PostgreSQL hoặc đặt PG_BIN=/đường/dẫn/bin" >&2; exit 1; }
if [ "$(id -u)" = 0 ]; then SUDO=""; else SUDO="sudo"; fi
as_pg() { if [ -z "$SUDO" ]; then su postgres -c "$1"; else sudo -u postgres bash -c "$1"; fi; }
D="$(mktemp -d)"; chmod 755 "$D"; $SUDO chown postgres "$D"
PORT=${PGTEST_PORT:-54329}
cleanup(){ as_pg "$BIN/pg_ctl -D $D/data -m immediate stop" >/dev/null 2>&1 || true; $SUDO rm -rf "$D"; }
trap cleanup EXIT
as_pg "$BIN/initdb -D $D/data -A trust" >/dev/null
as_pg "$BIN/pg_ctl -D $D/data -o '-p $PORT -k $D -c listen_addresses= -c max_connections=100' -w start" >/dev/null
export PGHOST="$D" PGPORT=$PORT PGUSER=postgres
psql -q -c "create database ck" postgres
export PGDATABASE=ck
for f in "$ROOT"/supabase/migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -f "$f" >/dev/null; done
cd "$ROOT"
"$@"
