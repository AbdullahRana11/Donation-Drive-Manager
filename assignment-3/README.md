# AMANAT Assignment 3

CS344 Web Engineering · Topic 20 · Community Donation Drive Manager

AMANAT coordinates donated goods across four collection hubs in Islamabad and Rawalpindi. Assignment 3 carries forward the original drive records, pledged quantities, collection windows, booking limits, and receipt workflow in a React, Express, Node.js and MongoDB application.

**Assigned rule.** Each hub accepts at most two bookings per date and window. A full window returns the next available window on the same day when one exists. A pledge weighing at least 50 kg qualifies for simulated pickup. All collection times use PKT.

**New in Assignment 3.** Coordinators can mark a reserved pledge as received. The donor then sees the check-in time on the receipt and can no longer edit or revoke that pledge. The registry shows received units separately from pledged units.

## Run the local demonstration

Install Node.js 22.12 or newer. From the repository root run these commands in PowerShell, Command Prompt, or a terminal.

```sh
cd assignment-3
npm ci --ignore-scripts
npm run build
npm run demo
```

Open [http://127.0.0.1:3100](http://127.0.0.1:3100). On the first run, the demo downloads the official MongoDB 8.0.17 Community binary for your platform, starts a local replica set, seeds eight drives and six bookings, and generates local credentials in `.env`. The first download can take several minutes, particularly on Windows. A compatible installed MongoDB binary can be selected with the `MONGOMS_SYSTEM_BINARY` environment variable.

| Account | Email | Password field in local `.env` |
| --- | --- | --- |
| Donor | `donor@example.com` | `DEMO_DONOR_PASSWORD` |
| Second donor | `donor2@example.com` | `DEMO_SECOND_DONOR_PASSWORD` |
| Coordinator | `coordinator@example.com` | `DEMO_COORDINATOR_PASSWORD` |

Keep the server terminal open while using the app. Stop it with Ctrl+C. The MongoDB data stays in `.mongo/` between runs. The seed script adds missing demo records and keeps existing records and passwords. Use fictional donor details.

## Walkthrough

1. Sign in as the donor and search for **DRV-201**. Open **Make a pledge** and enter **25 quilts** for tomorrow. The form shows **55 kg** and simulated pickup eligibility.
2. On a freshly seeded demo, choose **11:00–13:00** at H-12. Enter `Sample Donor`, `sample@example.com`, and `0300-0000000`, and select the quality checkbox. Submit the form. It reports that the window is full and suggests **14:00–16:00**. Accept the suggestion and save.
3. Under **My pledges**, edit the quantity to **26**. Reload to confirm the saved quantity. In a second browser session, sign in as the second donor and confirm **My pledges** is empty.
4. In a private window, sign in as the coordinator and open **Coordinator desk**. Choose **Mark as received**. In the original donor window, reload **My pledges** and open the receipt to see the check-in time. Open the **Register a new drive** form to demonstrate coordinator-only drive creation.
5. Switch to a narrow viewport and show the search filters, collection hub schedule and pledge form. To demonstrate revocation, create a separate pledge and revoke it before check-in.

For a small live change, edit the dashboard heading or the no-results text in `client/main.jsx`, run `npm run build`, then reload the app.

## API

Requests and responses use JSON. The client can restore the current user and CSRF token from `GET /api/auth/session`. Authenticated writes send `X-CSRF-Token`. Login returns an HTTP-only session cookie. All route paths below are relative to `/api`.

| Method and route | Access and response |
| --- | --- |
| `GET /health` | Public database health check, 200 |
| `POST /auth/login` | Send email and password, 200 or 401 |
| `GET /auth/session` | Current user and CSRF token, or empty session, 200 |
| `POST /auth/logout` | Signed-in user, 204 |
| `GET /drives`, `GET /hubs` | Signed-in user, registry and hub records, 200 |
| `GET /hubs/:hub/windows?date=YYYY-MM-DD` | Signed-in user, booking counts and availability, 200. Optional `pledge` excludes the signed-in user's existing pledge when editing |
| `POST /drives` | Coordinator publishes a drive, 201 |
| `GET /pledges`, `POST /pledges` | List own pledges, 200. Reserve a window, 201 |
| `PATCH /pledges/:id`, `DELETE /pledges/:id` | Edit or revoke an owned reserved pledge, 200 or 204 |
| `GET /check-ins?hub=h12` | Coordinator reads the check-in queue, with optional hub filter, 200 |
| `PATCH /check-ins/:id` | Coordinator sends `{"status":"received"}`, 200 |

A pledge uses `driveId`, `quantity`, `date`, `slot`, `surplus`, `name`, `email`, `phone`, `donorType`, `organization`, and `attested`. Edits accept `quantity`, `date`, `slot`, and `surplus`. A new drive uses `title`, `category`, `hub`, `targetUnits`, `unitName`, `unitWeightKg`, `priority`, `deadline`, and `qualityRule`.

Common responses include 403 for forbidden roles or an invalid CSRF token, 404 for a missing or unowned record, 409 for booking conflicts or changes to received pledges, and 422 for invalid fields. A full booking response may contain `nextSlot`. Request ownership comes from the authenticated session rather than the submitted JSON.

## PHP to MongoDB mapping

| Assignment 2 model | Assignment 3 collection | Mapping |
| --- | --- | --- |
| SQLite `drives` | `drives` | Drive reference as `_id`. Includes hub ID, target, opening units, unit weight and quality rule. Pledged and received totals come from the pledge records. |
| SQLite `pledges` | `pledges` | Pledge reference as `_id`, with `driveId` and immutable hub reference. `owner` refers to a user account. Adds `status`, `receivedAt` and `receivedBy`. |
| Shared PHP hub settings | `hubs` | The four hubs keep their original names. Each hub document carries a revision used by transactions to serialize reservations for that hub. |
| Shared classroom credential and PHP session ownership | `users` and `sessions` | Distinct donor and coordinator accounts have individually salted password hashes. Express stores authenticated sessions in MongoDB. |

MongoDB validators check document types and required fields. Express validates details that depend on the current application state. A write transaction updates the hub revision before checking totals and capacity, so concurrent requests cannot both claim a final booking place. The local demo starts a replica set because MongoDB transactions require a replica set or sharded deployment.

## Tests

Run `npm test` from `assignment-3`. The integration suite uses an isolated disposable MongoDB replica set. It exercises login and logout, CSRF, donor ownership, role restrictions, validation, seeded totals, CRUD, concurrent booking capacity, and coordinator check-in. It leaves local demo records alone.

## Screenshots

![AMANAT React login](screenshots/01-sign-in.png)

![Donation drives with dashboard totals and filters](screenshots/02-donation-drives.png)

![Search and category filters narrow the registry to the Margalla quilt drive](screenshots/07-drive-search.png)

![Collection hub schedule with booking counts for each time window](screenshots/08-hub-schedule.png)

![Full collection window offers the next available time](screenshots/10-slot-conflict-detail.png)

![Coordinator desk showing a received pledge](screenshots/04-coordinator-check-in.png)

![Updated donor receipt with check-in time](screenshots/11-received-receipt-detail.png)

<img src="screenshots/06-mobile.png" width="360" alt="Donation drives at a 390 pixel viewport">

<img src="screenshots/09-mobile-pledge.png" width="366" alt="Pledge form at a 390 pixel viewport with the calculated weight and simulated pickup eligibility">

## Host the client and API together

The verified classroom setup is local. For hosting, create a separate Node web service and a MongoDB Atlas database with a database user. Set the web service root to `assignment-3`. Configure `MONGODB_URI`, `MONGODB_DB`, a random `SESSION_SECRET` of at least 32 characters, and the three demo passwords as private environment variables. Use `HOST=0.0.0.0` and `SECURE_COOKIES=true` on HTTPS. Set `TRUST_PROXY=true` when the hosting service uses one trusted reverse proxy.

Use `npm ci --ignore-scripts && npm run build` to build, `npm run seed && npm start` to start, and `/api/health` for the health check. Express serves the built React app and the API from the same origin. Share generated demo credentials with the instructor through the course submission channel.

## Sources and AI assistance

The student supplied the assignment brief, prior AMANAT stages, and project direction. OpenAI Codex assisted with implementation, testing, screenshots and documentation. Assignment 3 reuses the AMANAT identity, example drive records, booking rules, favicon and generated illustrative photographs from Assignments 1 and 2. Font licenses ship with the bundled Manrope and Plus Jakarta Sans files. See the [original attribution](../docs/ATTRIBUTION.md) and [Assignment 2 source](../assignment-2).

Project references include the [MongoDB Node.js transaction guide](https://www.mongodb.com/docs/drivers/node/current/crud/transactions/), [Express session documentation](https://expressjs.com/en/resources/middleware/session.html), and the [Vite guide](https://vite.dev/guide/).
