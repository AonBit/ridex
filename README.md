# Ridex Template Platform

A private-deployable car rental website template with an admin panel.

## Stack
- Next.js 14 + TypeScript
- Prisma + SQLite
- NextAuth (credentials)
- Local disk media storage (`data/uploads`, served via `/api/media`)
- Docker Compose deployment

## Scope
- Editable brand, theme, homepage copy, fleet listing, blog, FAQ, navigation, and media.
- No online booking/payment/order workflow.

## Quick Start
1. Copy env, then set `ADMIN_PASSWORD` in `.env` (at least 8 characters, there is no default):
   ```bash
   cp .env.example .env
   ```
2. Install and bootstrap:
   ```bash
   ./scripts/bootstrap.sh
   ```
3. Start dev server (schema/media/seed auto-upgrade via `predev`):
   ```bash
   npm run dev
   ```
4. Open:
   - Public site: `http://localhost:3000`
   - Admin: `http://localhost:3000/admin`

The first start creates the admin user from these values in `.env`:
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD` (required while that user does not exist, at least 8 characters)

Once the user exists, changing `ADMIN_PASSWORD` alone has no effect. See [Change the admin password](#change-the-admin-password).

## Deployment
```bash
docker compose up --build -d
```

### Automatic upgrade on startup

Every container start runs [`scripts/upgrade.sh`](scripts/upgrade.sh):

1. `prisma generate` — refresh client
2. `prisma db push` — apply schema changes; stops the startup if a change could lose data
3. `migrate-uploads.mjs` — copy legacy `public/uploads` files and rewrite `/uploads/` paths to `/api/media/`
4. `prisma:seed` — create missing bootstrap records; never overwrites existing content or passwords
5. `next start` — serve the app

Back up the data directory, then pull a newer image and restart to upgrade an existing instance:

```bash
docker compose pull
docker compose up -d
```

If the startup stops because of possible data loss, follow [Schema changes that may lose data](docs/deployment-playbook.md#schema-changes-that-may-lose-data).

### Change the admin password

The admin panel has no password form. Set the new `ADMIN_PASSWORD` in `.env` (at least 8 characters), keep `ADMIN_EMAIL` set to the existing user. With Docker, first make sure `DATABASE_URL` is `file:/app/data/data.db`: with the local default from `.env.example` the database is not on the volume and is lost when the container is recreated. Then run:

```bash
docker compose up -d
docker compose exec app npm run admin:reset-password
```

Without Docker, run `npm run admin:reset-password`. Sessions that are already signed in are not revoked: they stay valid until they expire, or until `AUTH_SECRET` / `NEXTAUTH_SECRET` is changed.

For local production-style runs: `npm run start` (auto-upgrades via `prestart`)

`npm run dev` and `npm run start` both run [`scripts/upgrade-steps.sh`](scripts/upgrade-steps.sh) automatically before launching the app.

For public domain deployment, ensure these env vars are set correctly:
- `NEXTAUTH_URL=https://your-domain.com` (site root, **not** `/api/auth`)
- `AUTH_SECRET` or `NEXTAUTH_SECRET` — random long string
- `AUTH_TRUST_HOST=true` (required behind Synology/nginx reverse proxy)
- `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` — `openssl rand -base64 32`; **must be identical at Docker build and runtime**

Do **not** set `AUTH_URL` unless you know you need it; a wrong value causes `[auth][error] UnknownAction`.

If you pull a pre-built image from GHCR, rebuild locally with your `.env` so the Server Actions key is baked into the image:

```bash
docker compose build --no-cache
docker compose up -d
```

Persisted data (survives upgrades):
- `data/data.db` (SQLite)
- `data/uploads/*` (uploaded media)

## APIs
- `POST /api/upload` (multipart file, admin session required)
- `GET /api/media/[filename]` (uploaded media)
- `GET /api/theme`
- `GET /api/export` (admin session required)
- `POST /api/import` (admin session required)

Endpoints that require an admin session return `401` when the request is not signed in.

## Docs
- Editable fields matrix: `docs/editable-fields.md`
- Migration blueprint: `docs/migration-map.md`
- Delivery playbook: `docs/deployment-playbook.md`
