# Toolshed

Toolshed runs a neighborhood tool library. Members borrow drills, ladders and pressure washers. Volunteers at the desk hand tools out and take them back.

It lives in one repository, in four folders under `apps`:

| Folder | What it is | Built with |
|---|---|---|
| `apps/server` | The server. Holds all the data and all the rules. | Node, SQLite |
| `apps/portal` | The staff portal, used at the desk. | React, Vite |
| `apps/member-app` | The member app, for borrowing and returning. | Expo (runs in the browser) |
| `apps/e2e` | Tests that call the running server over HTTP. | Node test runner |

Other folders: `data/` has files for Part 3 (see `BRIEF.md`). `issues/` has the four issue texts. `scripts/` has the small programs behind `npm run setup`, `npm start` and `npm test`.

Read `BRIEF.md` next. This file is the reference.

## Set up

You need two things:

1. **Node 22.13 or newer.** Get it from nodejs.org (the LTS download is fine). Check with `node -v`.
2. **Git.**

You do not need Docker, a database, an account or a key. Nothing in this project needs to be compiled.

The same commands work on Windows (PowerShell or Command Prompt), macOS and Linux. Run them in the folder that holds this file.

```
npm run setup
npm start
```

`npm run setup` downloads packages for the portal and the app. It needs internet and takes a few minutes on a slow connection. You run it once.

`npm start` starts all three programs:

| What | Address |
|---|---|
| Server | http://localhost:4000 |
| Staff portal | http://localhost:5173 |
| Member app (in the browser) | http://localhost:8081 |

The first start can take a minute on a slow laptop. Press Ctrl+C to stop everything. The member app can also run on a phone with Expo Go, but that is optional. The browser version is complete.

If a port is busy, set another one before starting. On macOS and Linux: `TOOLSHED_SERVER_PORT=4100 PORTAL_PORT=5200 APP_PORT=8200 npm start`. In PowerShell, set each one first, for example `$env:PORTAL_PORT="5200"`, then run `npm start`.

### Sample data

The server creates a database with sample data the first time it starts. The file is `apps/server/data/toolshed.db` and git ignores it. To start again from the sample data, stop the server and run:

```
npm run seed
```

### Demo logins

There are no passwords. Type an email address and sign in.

| Who | Emails |
|---|---|
| Members (use in the app) | `m001@example.com` to `m040@example.com` |
| Staff (use in the portal) | `s01@example.com` to `s03@example.com` |

## Run the tests

From the top folder:

```
npm test
```

This runs the tests of the server, the portal, the app and `apps/e2e` one after the other. To run one app, go into its folder and run `npm test` there, for example `cd apps/server` and then `npm test`. All tests pass today. No browser is needed for any of them.

A GitHub Actions workflow in `.github/workflows/test.yml` runs the same tests on every push.

### A test aid for time

The server reads the time in one place, `apps/server/src/clock.js`. For testing, you can ask the server to act as if it were another moment:

- Start the server with the setting `TOOLSHED_TEST=1`. On macOS and Linux: `TOOLSHED_TEST=1 npm start`. In PowerShell: `$env:TOOLSHED_TEST="1"` and then `npm start`.
- Send the header `x-test-now: 2026-12-02T09:30:00Z` (any ISO time) with a request. That request is handled as if it were that time.
- Without `TOOLSHED_TEST=1` the header is ignored. The tests in this repository set it themselves.

## Product rules

These are the rules of the library. When code, a screen and this list disagree, this list is right.

**Time and days**
- The library works in the time zone Asia/Kolkata (UTC+05:30, no daylight saving). A "day" always means a library day, from midnight to midnight in that time zone.
- The library is closed every Monday and on these dates: 2026-05-01, 2026-08-15, 2026-10-02, 2026-10-20, 2026-11-08, 2026-12-25, 2027-01-01, 2027-01-14, 2027-01-26, 2027-02-19. The code keeps the same list in `CLOSED_DATES` in `apps/server/src/rules.js`, and the files in `data/` follow it.

**Tools and reservations**
- A tool has one or more units. Each tool has a daily late fee and a deposit.
- A reservation covers whole library days. The start day and the end day both count. It takes one unit of the tool.
- A reservation may not start or end on a closed day. It may run across a closed day.
- A reservation is active from the moment it is made until it is returned or cancelled (its status is `booked` or `collected`). A member may have at most 3 active reservations. Fees and waivers have nothing to do with this limit.
- The deposit and the daily fee are taken from the tool when the reservation is made and stay on the reservation.
- A member can see and change only their own reservations. Staff can see all of them.

**Returns and late fees**
- The due day is the reservation's end day. Returning during the due day, up to the end of that day in library time, is on time.
- A return is accepted on any day, closed days included.
- Days late = the number of open days after the due day, up to and including the day of the return. Closed days are not counted. If the return is on time, days late is zero.
- Late fee = days late x the reservation's daily fee. It never goes above the reservation's deposit.
- A return is recorded once, however many times it is sent. Sending it again changes nothing and creates no second fee.

**Money**
- Money is stored in whole paise (100 paise = 1 rupee).
- A fee that staff have waived counts as zero.
- A member's balance = all unwaived late fees minus all payments. It is never below zero.
- The server's balance is the only correct one. The portal and the app must show the same number for the same member.

**Damage reports and privacy** (used in issue 4)
- Everything charged on one reservation (the late fee plus the damage charge, leaving out waived fees) never goes above that reservation's deposit.
- A member may dispute a charge within 7 days of the report being settled.
- Damage photos are deleted 30 days after the report is settled. A report that is not settled keeps its photos.
- A member can read only their own reports. Staff can read all of them.

## The server API today

All calls and answers are JSON. Send the token from login as `Authorization: Bearer <token>`. Money fields end in `Paise`. Errors look like `{ "error": "A sentence." }` with status 400 (bad request), 401 (not signed in), 403 (not allowed), 404 (not found) or 409 (conflict).

| Call | Who | What it does |
|---|---|---|
| `POST /api/login` with `{ email }` | anyone | Returns `{ token, role, memberId }` |
| `GET /api/tools` | any signed-in user | List of tools |
| `GET /api/tools/:id/availability?from=&to=` | any signed-in user | Per day: `{ date, free, closed }`. Default is 14 days from today. |
| `POST /api/reservations` with `{ toolId, start, end }` | member | Makes a reservation. Dates look like `2026-12-31`. |
| `GET /api/reservations/:id` | member (own) or staff | One reservation |
| `POST /api/reservations/:id/cancel` | member (own) | Only while the status is `booked` |
| `POST /api/reservations/:id/collect` | staff | `booked` becomes `collected` |
| `POST /api/reservations/:id/return` | member (own) or staff | Records the return and any late fee. Returns `{ reservation, feePaise }`. |
| `GET /api/me/reservations` | member | My reservations |
| `GET /api/me/balance` | member | `{ balancePaise, paidPaise, fees }` |
| `GET /api/staff/members?q=` | staff | Members, optional search |
| `GET /api/staff/members/:id` | staff | One member with balance, fees and reservations |
| `GET /api/staff/reservations?status=` | staff | Reservations, optional status filter |
| `POST /api/staff/fees/:id/waive` | staff | Waives one fee |
| `POST /api/staff/members/:id/payments` with `{ amountPaise }` | staff | Records a payment |
| `POST /api/tools/:id/availability-watches` with `{ start, end }` | member | Watches an unavailable tool/date range |
| `GET /api/me/availability-watches` | member | Lists my active availability watches |
| `POST /api/availability-watches/:id/close` | member (own) | Closes my availability watch |
| `GET /api/staff/availability-watches` | staff | Lists active watches grouped by tool/date range |
| `POST /api/staff/availability-watches/:id/handle` | staff | Marks a watch handled |
| `POST /api/staff/availability-watches/:id/close` | staff | Closes a watch |
| `POST /api/tools/:id/waitlist` with `{ start, end }` | member | Joins the FIFO waitlist for an unavailable range; returns `{ id, position }` |
| `GET /api/me/waitlist` | member | Lists own waitlist entries and live offer expiry |
| `POST /api/waitlist/:id/accept` | member (own) | Accepts a live offer and creates a reservation |
| `POST /api/waitlist/:id/decline` | member (own) | Declines a live offer and passes it on |
| `DELETE /api/waitlist/:id` | member (own) | Leaves an active waitlist entry |
| `GET /api/staff/waitlist?toolId=` | staff | Lists active waitlist entries in FIFO order, optionally filtered by tool |
| `DELETE /api/staff/waitlist/:id` | staff | Removes an active waitlist entry |

Reservation status goes `booked`, then `collected`, then `returned`. A `booked` reservation can also become `cancelled`.

Waitlist entries use `waiting`, `offered`, `accepted`, `declined`, `expired` and `left` statuses. Offers hold one unit over the complete requested range for two hours. Expiry and promotion are processed on relevant API requests because the server has no background job system.

## Files that matter

| Where | What |
|---|---|
| `apps/server/src/rules.js` | The business rules as small functions |
| `apps/server/src/routes/` | One file per group of API calls |
| `apps/server/src/db.js` | The database tables |
| `apps/server/src/seed.js` | Builds the sample data |
| `apps/portal/src/pages/` | Portal screens |
| `apps/member-app/src/screens/` | App screens |

## Branches

`main` is the app as it is today. A teammate's branch, `damage-reports`, is also in the repository. Issue 4 explains it.

## Part 3 analysis

The six-month proposal analysis can be reproduced from the repository root with:

```
npm run analyze:part3
```

It reads `data/bookings.csv` and `data/comments.json` and prints the booking period, status totals, Saturday demand, availability-comment count and the highest booking rates per tool unit.
