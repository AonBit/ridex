#!/usr/bin/env sh
set -e

UPLOAD_DIR="${UPLOAD_DIR:-./data/uploads}"

echo "[upgrade] Applying schema and data migrations..."

npx prisma generate

mkdir -p "$(dirname "$UPLOAD_DIR")"
mkdir -p "$UPLOAD_DIR"

# By default Prisma refuses schema changes that may lose data, which stops the
# startup and leaves the database as it was. Accepting them is a one-off opt-in.
# stdin is closed so that Prisma fails instead of prompting on a terminal.
if [ "${PRISMA_ACCEPT_DATA_LOSS:-}" = "true" ]; then
  echo "[upgrade] WARNING: PRISMA_ACCEPT_DATA_LOSS=true, schema changes may delete data." >&2
  echo "[upgrade] WARNING: Unset it again once this upgrade has finished." >&2
  npx prisma db push --accept-data-loss </dev/null
elif ! npx prisma db push </dev/null; then
  cat >&2 <<'MSG'
[upgrade] ERROR: the database schema could not be updated; startup was aborted.
[upgrade] If Prisma reported possible data loss above, the change was not applied.
[upgrade] To go ahead with it:
[upgrade]   1. Stop the app and back up the whole data directory.
[upgrade]   2. Run the upgrade once with PRISMA_ACCEPT_DATA_LOSS=true, for example:
[upgrade]      docker compose run --rm -e PRISMA_ACCEPT_DATA_LOSS=true app sh scripts/upgrade-steps.sh
[upgrade]   3. Start the app again without that variable.
[upgrade] To stay on the current schema, start the previous image version instead.
MSG
  exit 1
fi

node scripts/migrate-uploads.mjs
npm run prisma:seed

echo "[upgrade] Ready."
