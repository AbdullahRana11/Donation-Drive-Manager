# AMANAT — Community Donation Drive Manager (Group Project)

CS344 Web Engineering · Topic 20 · React, Express, Node.js & MongoDB

AMANAT coordinates donated goods across four collection hubs in Islamabad and Rawalpindi. This group project extends Assignment 3 with public drive discovery, donor self-registration, server-side search and pagination, a 50 kg+ bulk pickup dispatch workflow, coordinator drive editing with distribution impact notes, and modular React Router + Express architecture.

**Core rules.** Each hub accepts at most 2 bookings per date and PKT collection window (`09:00-11:00`, `11:00-13:00`, `14:00-16:00`, `16:00-18:00`), enforced with MongoDB multi-document transactions. A full window suggests the next open same-day slot (`409` + `nextSlot`). Reserved pledges weighing at least `50 kg` qualify for bulk pickup dispatch (`requested → scheduled → collected`). Coordinators check in arriving pledges (`reserved → received`) and can edit/close drives or publish distribution impact notes.

## Quick start (local demo)

Requires Node.js 22.12+.

```sh
cd assignment-3
npm ci --ignore-scripts
npm run build
npm run demo
```

Open [http://127.0.0.1:3100](http://127.0.0.1:3100). The local demo launches a persistent MongoDB 8.0.17 replica set in `.mongo/`, seeds eight drives and six bookings, and generates local demo passwords in `.env`. Visitors can browse drives and hubs publicly, register a new donor account, or sign in with demo accounts:

| Account | Email | Password entry in `.env` |
| --- | --- | --- |
| Donor | `donor@example.com` | `DEMO_DONOR_PASSWORD` |
| Second donor | `donor2@example.com` | `DEMO_SECOND_DONOR_PASSWORD` |
| Coordinator | `coordinator@example.com` | `DEMO_COORDINATOR_PASSWORD` |

For live frontend edits during development, run `npm run demo` in one terminal and `npm run dev` in a second terminal (`http://127.0.0.1:5173`, proxying `/api` to port `3100`).

## Where to find and edit code (demo map)

| Change you want to make | File |
| --- | --- |
| Hubs, categories, time windows, `PAGE_SIZE`, `PICKUP_MIN_KG`, date helpers | `shared/constants.js` |
| Input validation rules & `HttpError` | `server/rules.js` |
| MongoDB `$jsonSchema` validators & indexes | `server/db.js` |
| ACID booking transaction & pickup sync | `server/registry.js` |
| Express middleware, router mounting & SPA fallback | `server/app.js` |
| REST route handlers (one file per resource) | `server/routes/{auth,drives,hubs,pledges,checkins,pickups}.js` |
| React Router routes & auth guards | `client/main.jsx` |
| Shared session state, CSRF `mutate()`, `refresh()` | `client/context/SessionContext.jsx` |
| Pages (one screen per file) | `client/pages/{DrivesPage,PledgesPage,PickupsPage,HubsPage,CoordinatorPage,LoginPage}.jsx` |
| Reusable UI components | `client/components/{Header,Feedback,DriveCard,PledgeForm,DriveForm,Receipt}.jsx` |
| Styles | `client/styles.css` |

## REST API (`/api`)

Authenticated writes require an HTTP-only session cookie and `X-CSRF-Token` header.

| Method and route | Access and result |
| --- | --- |
| `GET /health` | Public MongoDB ping, `200` |
| `POST /auth/register` | Public. Creates a `donor` account (ignores client role), `201` (`409` duplicate) |
| `POST /auth/login` | Public. Starts session and returns `{ user, csrf }`, `200` or `401` |
| `GET /auth/session` | Public. Current `{ user, csrf }` or nulls, `200` |
| `POST /auth/logout` | Signed-in user + CSRF (bodyless), `204` |
| `GET /drives` | Public. Supports `?q=`, `?category=`, `?hub=`, `?onlyOpen=true`, `?page=`, `200` |
| `POST /drives` | Coordinator + CSRF. Publishes a new drive, `201` |
| `PATCH /drives/:id` | Coordinator + CSRF. Edits/closes a drive or sets `distributionNote`, `200` |
| `GET /hubs`, `GET /hubs/:hub/windows?date=YYYY-MM-DD` | Public. Lists hubs and live slot booking counts, `200` |
| `GET /pledges`, `POST /pledges` | Signed-in donor. List own pledges (`200`) or reserve a slot (`201`) |
| `PATCH /pledges/:id`, `DELETE /pledges/:id` | Owner + CSRF. Edit (`200`) or revoke (`204`) a reserved pledge |
| `GET /pickups`, `POST /pickups` | Signed-in user. List own pickups (or all for coordinator) / request 50 kg+ pickup (`201`) |
| `PATCH /pickups/:id` | Coordinator + CSRF. Transition `requested → scheduled → collected`, `200` |
| `GET /check-ins`, `PATCH /check-ins/:id` | Coordinator + CSRF. List queue (`200`) or mark pledge `received` (`200`) |

## Tests

```sh
cd assignment-3
npm test
```

Runs 15 integration tests across `tests/api.test.js`, `tests/auth.test.js`, and `tests/pickups.test.js` against isolated `MongoMemoryReplSet` instances covering auth, self-registration, CSRF, RBAC, server-side search/pagination, concurrent booking transactions, 50 kg+ pickup dispatch, and coordinator drive editing.

## Hosting (MongoDB Atlas + Node web service)

Set the web service root to `assignment-3`, build command `npm ci --ignore-scripts && npm run build`, start command `npm run seed && npm start`, and health check `/api/health`. Configure `MONGODB_URI` (Atlas cluster), `MONGODB_DB`, `SESSION_SECRET` (32+ chars), `HOST=0.0.0.0`, `SECURE_COOKIES=true`, `TRUST_PROXY=true`, and the three demo passwords as private environment variables.

## Group baseline & collaborator workflow

- **Collaborators:** Muhammad Abdullah Rana (`@AbdullahRana11`), Annan Khan (`@crankysmh47`), and Huzaifa (`@Big-DawGs2`) have collaborator access on the repository.
- **Preserved baselines:** Assignment 1 (root HTML/CSS/JS prototype) and Assignment 2 (`assignment-2/` PHP 8.5 + SQLite app) remain untouched; all group project changes extend `assignment-3/`.
- **Branch & PR workflow:** Work on topic branches off `main`, use `.env.example` as the environment variable template (or let `npm run demo` generate local credentials), and confirm `npm ci --ignore-scripts`, `npm run build`, and `npm test` pass cleanly in `assignment-3/` before opening a pull request targeting `main`.
