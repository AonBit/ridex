#!/usr/bin/env sh
set -e

if [ ! -f .env ]; then
  cp .env.example .env
  echo "[bootstrap] Created .env from .env.example."
fi

# Only a warning: the password is not needed when the admin user already exists.
# The seed stops with an error when it has to create the user without a password.
if [ -z "${ADMIN_PASSWORD:-}" ] && ! grep -Eq "^[[:space:]]*(export[[:space:]]+)?ADMIN_PASSWORD[[:space:]]*=[[:space:]]*(\"[^\"]|'[^']|[^\"'#[:space:]])" .env; then
  echo "[bootstrap] WARNING: ADMIN_PASSWORD is empty in .env." >&2
  echo "[bootstrap] WARNING: A new database needs it (at least 8 characters) to create the admin user." >&2
  echo "[bootstrap] WARNING: If the seed fails below, set it in .env and run this script again." >&2
fi

npm install
sh scripts/upgrade-steps.sh

echo "Bootstrap complete. Run npm run dev"
