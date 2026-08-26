# Deployment

Everything the cluster needs to know about this app. One image covers all
three roles; there is no second artifact.

## Image

`ghcr.io/tuergeist/hrcrm`, built by `.github/workflows/image.yml` on every
push to `main` and on `v*` tags. Pin deployments to `sha-<commit>`; `main`
and the semver tags follow along. The package is public — verified pullable
anonymously, so the cluster needs no `imagePullSecret`.

```
ghcr.io/tuergeist/hrcrm:sha-c5a8332f072350aaca5b2b71f9a94b6737008451
```

It is large (~1.5 GB) on purpose: the same image runs the web server, the
Prisma CLI for migrations and the tsx worker for the scraper, so it carries a
full production `node_modules` rather than Next's traced standalone bundle.
Splitting it would save roughly a gigabyte and cost a scraper that works in
production.

| Role | Command |
|---|---|
| Web server (default) | `npm run start` — listens on `$PORT`, default 3000 |
| Migrations | `npx prisma migrate deploy` |
| Scraper | `npm run scraper:bfa` — exits 0 on success, 1 on failure |

Runs as uid 1001, non-root. Needs no writable filesystem.

## Environment

Required everywhere:

| Variable | Meaning |
|---|---|
| `DATABASE_URL` | `postgres://user:pass@host:5432/hrcrm` |
| `APP_PASSWORD` | the one shared password for the whole app |
| `AUTH_SECRET` | signs the session cookie, e.g. `openssl rand -base64 32` |

An unset `AUTH_SECRET` locks everyone out rather than letting everyone in.

Required for the scraper (web pod too — the `/scraper` page starts a run):

| Variable | Meaning |
|---|---|
| `BFA_SEARCH_REGION` | the default region; the worker refuses to start without it |

Optional, all with defaults in `src/server/bfa/config.ts` and overridable per
run from `/scraper`: `BFA_SEARCH_RADIUS_KM`, `BFA_EXCLUDE_STAFFING`,
`BFA_ONLY_REGULAR_JOBS`, `BFA_WORKING_TIME`, `BFA_MIN_AGE_DAYS`,
`BFA_API_BASE_URL`, `BFA_API_KEY`, `BFA_REQUEST_DELAY_MS`.

## Probes

`GET /api/health` → `200 {"status":"ok"}`. The only route outside the login
gate, because a probe cannot log in. It deliberately does not check the
database: a probe that fails on a brief DB hiccup gets the pod restarted,
which does not fix a database.

## Migrations

Never on container start — several replicas would race each other, and a
schema change deserves a look before it lands. Run `npx prisma migrate
deploy` from the same image as a separate step before the rollout (a Job or
an initContainer), then roll out.

## Replicas

Use **one**. The session is a signed cookie with no server-side state, so
authentication itself would survive more, but `/scraper` starts the worker as
a child process inside the pod it is talking to, and the "is a run active"
view reads that pod's Postgres advisory lock. Data stays safe either way —
the lock is in the database, so a second run exits as a no-op — but the UI
gets confusing.

## Behind the ingress

- Terminate TLS at the ingress. Without it the password crosses the wire in
  the clear.
- The ingress must set `X-Forwarded-Proto`; the login redirect is built from
  the incoming request URL and would otherwise send people to `http://`.
- The session cookie is `Secure` whenever `NODE_ENV=production`, which the
  image sets.
- There is no rate limiting in the app. A wrong password costs ~700 ms and
  nothing else — a single instance has nowhere to keep an attempt counter.
  Put a limit in front of `/login` if the host is broadly reachable.

## Scraper

Runs are started by hand from `/scraper`, which spawns `npm run
scraper:bfa` in the web pod. That is the whole mechanism — there is no
CronJob, deliberately: the research step is a Monday routine someone sits
down for anyway, and the filters (region, radius, minimum age) are chosen
per run on that page.

If it should ever run on a schedule, it is a CronJob on the same image
running `npm run scraper:bfa` with `DATABASE_URL` and `BFA_SEARCH_REGION` —
no code change. Concurrency needs no guarding, the Postgres advisory lock
already serializes runs, but `concurrencyPolicy: Forbid` keeps the log
clean.

## Database

A small Postgres 17 is plenty: the schema is ten tables and the working set
is a few thousand rows (9 MB after seven scraper runs). What it does need is
a backup — nothing in this app is reconstructible once contacts, videos and
appointments are in there.
