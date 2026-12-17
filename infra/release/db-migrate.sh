#!/bin/sh
set -eu

: "${PGHOST:?ECS must supply the RDS hostname}"
: "${PGPASSWORD:?ECS must inject the migration password}"

export PGUSER=dailp_migrator
export PGDATABASE=dailp
export PGPORT=5432
export PGSSLMODE=verify-full
export PGSSLROOTCERT=/etc/ssl/certs/rds-ca.pem

export DATABASE_URL="postgresql://${PGHOST}:${PGPORT}/${PGDATABASE}"

sqlx migrate run --source /migrations

exec psql -X -w -v ON_ERROR_STOP=1 --single-transaction \
  -f /grant-app-access.sql
