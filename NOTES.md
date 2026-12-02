# Notes

## Task 1 decisions

Late fees use the library's local date and operating calendar consistently. The server converts the return instant to the library day, counts only eligible open days after the due date, excludes Mondays and configured holidays, and includes the return date only when it is an open day. The fee remains capped at the reservation deposit.

Waived fees are excluded from outstanding member balances. The server provides the canonical balance calculation, and the member app and staff portal use the same server-side fee and balance data so they agree.

## Task 2 decisions

Waitlists use a dedicated SQLite table and retain terminal history. FIFO ordering is `created_at, id`, and an entry matches only when a unit is available across the entire requested date range. A live offer lasts two hours and its offered capacity is treated as occupied, preventing conflicting reservations. Acceptance converts the offer into a normal booked reservation.

Because the server has no background worker, expiry and promotion are processed lazily on relevant waitlist reads and actions, availability checks, reservation attempts, and after cancellation or return. The member app supports joining, viewing status, accepting, declining, and leaving; the staff portal supports FIFO filtering and removal. The implementation does not automatically reserve or hold capacity for entries that are still `waiting`.

The waitlist records terminal states such as accepted, declined, expired, and left so members and staff can see history. Date ranges use the existing library calendar, reject closed endpoints, and are limited to the existing maximum range; an offer protects one unit for the complete requested range.

## Task 3 decisions

The proposal on [Issue #3](https://github.com/tejasnayak24/cache-labs-toolshed/issues/3) is based on six months of bookings and member comments. The analysis showed concentrated demand for the Carpet Cleaner, Pressure Washer and ladders, along with repeated requests for availability alerts. The smallest useful version adds availability watches in the member app and a staff demand queue in the portal.

The MVP records a member's tool/date request, shows its status in the app, groups active demand in the portal, and lets members or staff close or handle it. Watches do not automatically reserve or hold a tool.

## Task 4 decisions

I reviewed the teammate's `damage-reports` branch against `ACCEPTANCE.md` and posted the review before making corrections. The integrated implementation lets members report damage on collected or returned reservations with a note and optional photo, keeps reports private to the member while allowing staff access, and lets staff settle each report with a zero-or-greater charge.

Members can dispute a settled charge from the app within seven days. Combined late and damage charges, excluding waived fees, are capped at the reservation deposit. Settled reports contribute their charge to the member's fee list and balance, and photos are scheduled for deletion 30 days after settlement while unsettled report photos are retained. The corrections were integrated into `main` after the review.

## AI use

AI assistance was used for repository inspection and understanding requirements, dataset analysis and drafting the Task 3 proposal, implementation assistance for server routes and UI screens, test creation and debugging, and reviewing implementation against the acceptance criteria. The work stayed within the existing Node/SQLite, React Native, and React/Vite architecture.

I reviewed generated changes, checked implementation behaviour against the requirements, ran tests and reviewed failures, identified and corrected an AI-generated transaction-handling issue, and reviewed the final implementation before merging. I did not manually write every line of code; responsibility for deciding what to accept, correcting issues, and verifying the result remained mine.

The concrete AI mistake was in an earlier waitlist implementation: offer expiry and acceptance validation were processed within the same transaction. If a later validation failed, the transaction could roll back the expiry changes. I identified this, separated expiry processing into its own committed transaction before acceptance validation, and added a regression test covering the case.


## Testing

### Task 1 – Late fees and balances

- Focused tests added: 3 — two server rule tests for the library-day boundary and closed-day late-fee calculation, plus one member-app balance test for waived fees.
- Final focused verification: 50 passed, 0 failed.
- Full suites at that stage: server 54 passed, portal 6 passed, and member app 4 passed.
- E2E functional journey assertion passed. The Windows cleanup hook reported an `EPERM` error while removing its temporary directory.
- GitHub Actions test check passed.

### Task 2 – Waitlist

- Waitlist-focused server tests: 18 passed, 0 failed.
- Full server tests: 72 passed, 0 failed.
- Portal tests: 8 passed, 0 failed.
- Member app tests: 6 passed, 0 failed.
- Portal production build passed.
- E2E functional journey assertion passed.
- The overall `npm test` command exited with code 1 because the Windows E2E `test.after` cleanup hook encountered `EPERM` while removing its temporary directory. The functional assertion passed, but the overall command is not being claimed as passed.
- `git diff --check`: passed.

### Task 3 – Availability watches

- Availability-watch focused tests: 8 passed, 0 failed.
- Full server tests at that stage: 52 passed, 0 failed.
- Portal tests: 6 passed, 0 failed.
- Member app tests: 3 passed, 0 failed.
- `npm run analyze:part3`: passed.
- Portal production build passed.
- E2E functional journey assertion passed; its existing Windows cleanup hook encountered `EPERM`.

### Task 4 – Damage reports

- 19 new server tests in `apps/server/test/damage.test.js`.
- 2 new portal tests in `apps/portal/test/damage.test.js`.
- Full suites at that stage: server 44 passed, portal 6 passed, and member app 3 passed.
- GitHub Actions test check passed.
- Manual Chrome walkthroughs of the member and staff screens were reported in PR #5.

### Final validation

- `git diff --check`: passed.

## Limitations and assumptions

- Availability watches are reconciled after new reservations, cancellations, and returns. They are not automatic reservations, holds, SMS, or push notifications.
- The member app uses date text fields in the existing browser-friendly UI rather than adding a new date-picker dependency.
- The staff demand queue shows active requests grouped by exact tool and date range. Staff handling is a manual close/handled action.
- Waitlist offers expire after two hours.
- Offer expiry and promotion are lazy rather than handled by a background worker. A production system could use a scheduled worker for expiry processing.
- Waiting waitlist entries do not reserve or hold capacity until an offer is made.
- Damage report photos are supported in the web app, but the photo button is not available in Expo Go on mobile in the current implementation.

## Demo Recording

[Toolshed Demo Recording](https://drive.google.com/file/d/1tRUGzps66lQuyl-NkU2WiRSrJ668j9G9/view?usp=sharing)
