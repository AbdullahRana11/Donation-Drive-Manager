# AMANAT Assignment 2

CS344 Web Engineering · Muhammad Abdullah Rana · Topic 20: Community Donation Drive Manager

AMANAT carries forward the donation drives, pledges, collection hubs and visual design from Assignment 1. PHP now saves records to SQLite using PDO. The browser loads the ledger and submits changes with Fetch and JSON. The server allows **two bookings per hub, date and window**. A pledge of at least **50 kg** is eligible for simulated pickup.

Open the [live Assignment 2 app on Render](https://donation-drive-manager.onrender.com/) and select **Donate**. Use fictional donor details for the walkthrough.

## Coordinator sign-in

Open [Coordinator sign-in](https://donation-drive-manager.onrender.com/login.php), or choose it in the navigation of a local PHP preview. Use the public demo email `coordinator@example.com` and password `AmanatDemo26!`. After signing in, the coordinator desk opens and allows you to register a shared drive. Use **Manage coordinator session** to sign out. Donors can make, update and revoke their own pledges as guests. The demo role permits drive creation and keeps each browser's pledges scoped to its own session.

## Run locally

Install [PHP 8.5](https://www.php.net/downloads.php) with the PDO SQLite driver enabled. On Windows, set `extension=pdo_sqlite` in the active `php.ini` and point `extension_dir` to your PHP installation's `ext` folder if the driver does not load. Check with `php -v` and `php -r "print_r(PDO::getAvailableDrivers());"`. The list should include `sqlite`.

```bash
git clone --branch assignment-2 https://github.com/AbdullahRana11/Donation-Drive-Manager.git
cd Donation-Drive-Manager/assignment-2
php database/seed.php
php -S 127.0.0.1:8082 -t public
```

Open [http://127.0.0.1:8082](http://127.0.0.1:8082), then choose Donate. The seed prints the demonstration date in PKT and writes to `data/amanat.sqlite`. Its eight drives and six bookings retain the original quantities and use dates relative to the day of setup. Re-running the seed preserves existing records. The classroom demo uses the PHP server above. [Assignment 1 on GitHub Pages](https://abdullahrana11.github.io/Donation-Drive-Manager/) remains the previous stage.

## Public demonstration

The Dockerfile runs Apache with PHP 8.5 and serves only `public/`. To deploy on Render, create a Docker Web Service from this repository, select branch `assignment-2`, and set Root Directory to `assignment-2`. Set the environment variable `AMANAT_HTTPS=1` and the health check path to `/api.php`. For records and sessions to survive restarts, attach a persistent disk mounted at `/var/data`. Render's free tier can demonstrate the full flow, but SQLite records and sessions reset whenever the instance stops or redeploys.

## Classroom walkthrough

1. On the day you seed the database, select DRV-201, enter 4 quilts and choose tomorrow at 11:00–13:00 PKT. The seeded H-12 window is full. Accept the suggested 14:00–16:00 window.
2. Enter a fictional donor name, Individual category, phone `0300-0000007`, and email `donor@example.com`. Accept the quality rule and save. The receipt shows the accepted pledge.
3. In **Your pledges**, choose **Edit pledge**. Change the quantity to 6 and the slot to 16:00–18:00. Save and reload. The edited row and receipt retain the new values. In a separate private session the shared totals are visible, while **Your pledges** starts empty.
4. Revoke the pledge. Its units and time slot become available again. Sign in with the demo credentials to register a shared drive in the coordinator desk.

For a small live change, edit the empty-state text in `renderPledges()` in `public/js/app.js`, reload in a new private window, and check the message beneath **Your pledges**. The database remains independent of that display text.

## Server and browser

| Request to `public/api.php` | Result |
| --- | --- |
| GET | List shared drives and booking counts, this session's pledges, and the session's CSRF token |
| POST | Register a drive or save a pledge |
| PATCH | Edit the quantity, day, or time window of an owned pledge |
| DELETE | Revoke an owned pledge |

`database/schema.sql` defines the tables. Each pledge points to a drive. The opening count excludes the seeded booking rows so the totals are computed once. A transaction reserves the SQLite write before checking the target quantity and hub capacity. PHP validates the record, checks the session owner, and verifies the CSRF token on every write. The frontend inserts fields with `textContent` and `createTextNode`; it does not interpolate record values into HTML. The UI shows loading, success, empty and error states. Pledges and receipts live on the server. The browser carries a session cookie and does not use localStorage for records.

Only `public/` is served. Database files and sessions stay on the server. Use fictional details. The coordinator form uses a shared public classroom credential and a PHP session. PHP rotates the session ID and CSRF token on sign-in and sign-out. Pledge access stays tied to the browser session. The application arranges no real collections.

## Verification

For a repeatable clean run, set `AMANAT_DB` to the path of a fresh test database before both PHP commands, use port 8125, and run the Python standard library test in a second terminal:

```bash
python tests/api_test.py http://127.0.0.1:8125
```

The test covers seed totals, invalid inputs, full slots, CSRF, pledge CRUD, isolation between sessions, and coordinator sign-in, drive creation and sign-out. The [GitHub Actions workflow](https://github.com/AbdullahRana11/Donation-Drive-Manager/actions/workflows/assignment-2.yml) runs it on PHP 8.5. The local Chrome walkthrough on XAMPP PHP 8.2.12 covered the pledge and login flows, a failed load and retry, and mobile reflow.

## Screenshots

Captured in Chrome from the running PHP app with sample records.

**Coordinator sign-in**

![AMANAT coordinator sign-in with the public demo credentials](screenshots/14-coordinator-login.png)

**Donation ledger**

![Server-backed donation ledger](screenshots/02-server-ledger.png)

**Validation**

![Server validation rejects an invalid email](screenshots/05-server-validation.png)

**Edit and confirm**

![Saved receipt from the PHP application](screenshots/06-saved-receipt.png)

![Edit a pledge quantity and collection time](screenshots/07-edit-pledge.png)

![Updated pledge in the session ledger](screenshots/08-updated-ledger.png)

**Responsive pledge form**

<img src="screenshots/10-mobile.png" alt="Pledge form at a 390-pixel viewport" width="360">

**Loading and coordinator workflow**

![The donation ledger shows its loading state while waiting for Fetch](screenshots/12-loading.png)

![The coordinator desk confirms that the new drive was saved](screenshots/13-new-drive.png)

## Attribution and AI disclosure

OpenAI Codex generated and revised the Assignment 2 PHP, SQLite schema, Fetch integration, tests and documentation using the course requirements and Assignment 1 source. It also ran the browser checks and captured the screenshots. The project uses the CS344 lecture concepts for PHP, JSON requests, sessions and prepared SQL. The carried-over imagery, fonts and original SVGs are credited in the [Assignment 1 attribution](../docs/ATTRIBUTION.md). Bundled font licenses are under [public/assets/fonts/licenses](public/assets/fonts/licenses/). No exact percentage of AI contribution was measured.

The verification workflow uses [GitHub Checkout](https://github.com/actions/checkout) and [Setup PHP](https://github.com/shivammathur/setup-php).
