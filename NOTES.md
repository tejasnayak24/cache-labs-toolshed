# Notes

## Task 3 decisions

The proposal on [Issue #3](https://github.com/tejasnayak24/cache-labs-toolshed/issues/3) selects in-app availability watches with a staff demand queue. The six-month analysis showed concentrated demand for the Carpet Cleaner, Pressure Washer and ladders, plus repeated member requests for availability alerts. The MVP records a member's tool/date request, shows its status in the app, groups active demand in the portal, and lets members or staff close it. It does not automatically reserve or hold a tool.

## AI use

AI assistance was used to inspect the repository, calculate the dataset findings, draft the Issue #3 proposal, implement the server routes and screens, and add tests. The proposal numbers were checked against the CSV and comments before posting. The implementation was kept within the existing Node/SQLite, React Native and React/Vite architecture.

## Limitations and assumptions

- Availability watches are reconciled after new reservations, cancellations, and returns. They are not an automatic reservation, hold, SMS, or push notification.
- The member app uses date text fields in the existing browser-friendly UI rather than adding a new date-picker dependency.
- The staff demand queue shows active requests grouped by exact tool and date range. Staff handling is a manual close/handled action.

## Task 2 decisions

Waitlists use a dedicated SQLite table and keep terminal history. FIFO ordering is `created_at, id`; an entry is eligible only when a unit is free for every requested library day. A live offer is represented by the `offered` status and a two-hour `offer_expires_at`, and it counts as occupied capacity in availability checks and direct reservations. Acceptance converts the held range to a normal booked reservation in the same transaction.

Because the server has no background worker, expiry and promotion run on relevant waitlist reads/actions, availability checks, and reservation attempts. Cancellation and return transactions also refresh the affected tool. The member app exposes joining, status, accepting, declining and leaving; the staff portal exposes FIFO filtering and removal. The implementation intentionally does not auto-reserve or hold capacity for `waiting` entries.

## Testing

- Availability-watch focused tests: 8 passed, 0 failed.
- Full server tests: 52 passed, 0 failed.
- Portal tests: 6 passed, 0 failed.
- Member app tests: 3 passed, 0 failed.
- The E2E journey assertion passed, but the existing Windows `test.after` cleanup hook failed with `EPERM` while removing its temporary directory. This is a test-environment cleanup error after the passing journey assertion, not an application assertion failure.
- `git diff --check`: passed.

- Waitlist focused tests: 10 passed, 0 failed.
- Full server tests: 64 passed, 0 failed.
- Portal tests: 8 passed, 0 failed.
- Member app tests: 6 passed, 0 failed.
- Portal production build passed.
- The E2E functional journey assertion passed, but the existing Windows `test.after` cleanup hook failed with `EPERM` while removing its temporary directory. This is a test-environment cleanup error, not an application assertion failure.
- `git diff --check`: passed.
