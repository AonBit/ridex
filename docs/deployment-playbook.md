# Deployment Playbook (Single-Customer Private Instance)

## 1. Prepare Environment
- Copy `.env.example` to `.env` (local) or `docker/.env.example` to `docker/.env`
- Set `AUTH_SECRET` / `NEXTAUTH_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`
- `ADMIN_PASSWORD` has no default and needs at least 8 characters. The first start fails without it, because the admin user cannot be created
- Set `NEXTAUTH_URL` to your public site URL (e.g. `https://rent.example.com`), not `/api/auth`
- Set `AUTH_TRUST_HOST=true` when behind a reverse proxy (Synology, nginx, Cloudflare)
- Generate and set `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` (`openssl rand -base64 32`); use the **same value** when building the Docker image and when running the container
- Do not set `AUTH_URL` unless required — incorrect values cause Auth.js `UnknownAction` errors
- Local dev: `DATABASE_URL=file:./prisma/data.db`, `UPLOAD_DIR=./data/uploads`
- Docker (`docker/`): `DATABASE_URL=file:/app/data/data.db`, `UPLOAD_DIR=./data/uploads`

## 2. First Boot (local)
Set `ADMIN_PASSWORD` in `.env` first.

```bash
./scripts/bootstrap.sh
npm run build
npm run dev
```

`npm run dev` and `npm run start` automatically run schema push, media migration, and seed before starting.

## 3. Docker Deployment
```bash
docker compose up --build -d
```

The container entrypoint is `scripts/upgrade.sh`. On every start it:
- Pushes the Prisma schema to the persisted SQLite file, and stops if a change could lose data
- Migrates uploaded media paths and files into `data/uploads`
- Runs the seed, which only creates missing records and never overwrites existing content or passwords. Demo cars, FAQ and navigation are added on the first run only
- Starts Next.js

To upgrade an existing deployment after a new image is published, back up the data directory (see section 5), then:
```bash
docker compose pull
docker compose up -d
```

No manual migration steps are required unless you are restoring from backup or the new version contains a schema change that may lose data.

### Schema changes that may lose data
Such a change (for example a removed column, or a new unique constraint) is not applied automatically. The container exits with an error, the database keeps its old schema and data, and a restart policy will keep retrying. To apply the change:

1. Stop the app and back up the whole data directory:
   ```bash
   docker compose stop app
   ```
2. Run the upgrade once with the opt-in variable. Do not add it to `.env`:
   ```bash
   docker compose run --rm -e PRISMA_ACCEPT_DATA_LOSS=true app sh scripts/upgrade-steps.sh
   ```
3. Start the app again:
   ```bash
   docker compose up -d
   ```

To stay on the current schema, go back to the previous image version instead. Back up first when going back to v0.1.6 or earlier: those versions reset homepage texts, toggles, footer regions and the admin password on every start.

### Change the admin password
Changing `ADMIN_PASSWORD` in `.env` does not update an existing user on restart.

1. Set the new `ADMIN_PASSWORD` in `.env` (at least 8 characters). Keep `ADMIN_EMAIL` set to the existing user; a different address creates a second admin on the next start and leaves the old one active. `DATABASE_URL` must be `file:/app/data/data.db`; otherwise the database is not on the volume and recreating the container loses it
2. Recreate the container so that it sees the new value, then run the reset:
   ```bash
   docker compose up -d
   docker compose exec app npm run admin:reset-password
   ```

Sessions that are already signed in are not revoked. They stay valid until they expire, or until `AUTH_SECRET` / `NEXTAUTH_SECRET` is changed.

## 4. Data Portability
- Export config JSON: `GET /api/export`
- Import base config JSON: `POST /api/import`
- Both need the session cookie of a signed-in admin and return `401` without it

## 5. Backup Strategy
- Backup `data/data.db`
- Backup `data/uploads`
- Restore both together to keep references valid

## 6. Delivery Checklist
- Admin login works
- Theme change reflects on public site
- Brand/contact info updated
- Fleet cards visible and sorted
- Blog/FAQ toggles and content display
- Export/import work when signed in and return `401` when signed out
- Content edited in the admin panel is still there after a container restart

## 7. Troubleshooting

### `Failed to find Server Action "0000…"` or `reading 'workers'`
- Set `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` in `.env`, rebuild the image (`docker compose build --no-cache`), then redeploy
- Hard-refresh the browser (Ctrl+Shift+R) after redeploy — old cached JS may reference stale action IDs
- Short action IDs like `"x"` in logs are usually bot probes; safe to ignore

### `[auth][error] UnknownAction: Cannot parse action at /api/auth/*`
- Verify `NEXTAUTH_URL` matches the public URL users visit (https + correct hostname)
- Set `AUTH_TRUST_HOST=true`
- Remove `AUTH_URL` from `.env` if present
- Ensure the reverse proxy forwards `X-Forwarded-Host` and `X-Forwarded-Proto` to the container
