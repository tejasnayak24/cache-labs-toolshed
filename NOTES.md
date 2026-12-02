# Notes

## Task 3 decisions

The proposal on [Issue #3](https://github.com/tejasnayak24/cache-labs-toolshed/issues/3) selects in-app availability watches with a staff demand queue. The six-month analysis showed concentrated demand for the Carpet Cleaner, Pressure Washer and ladders, plus repeated member requests for availability alerts. The MVP records a member's tool/date request, shows its status in the app, groups active demand in the portal, and lets members or staff close it. It does not automatically reserve or hold a tool.

## AI use

AI assistance was used to inspect the repository, calculate the dataset findings, draft the Issue #3 proposal, implement the server routes and screens, and add tests. The proposal numbers were checked against the CSV and comments before posting. The implementation was kept within the existing Node/SQLite, React Native and React/Vite architecture.

## Limitations and assumptions

- Availability watches are updated after reservation cancellation and return. They are not an automatic reservation, hold, SMS, or push notification.
- The member app uses date text fields in the existing browser-friendly UI rather than adding a new date-picker dependency.
- The staff demand queue shows active requests grouped by exact tool and date range. Staff handling is a manual close/handled action.

## Testing

- `node --test apps/server/test/availability-watches.test.js`: 7 passed, 0 failed.
- `npm test` from the repository root: server 51 passed, portal 6 passed, member app 3 passed.
- The E2E journey assertion passed, but the existing Windows cleanup hook failed with `EPERM` while removing its temporary directory. This is a test-environment cleanup error, not an application assertion failure.
- `git diff --check`: passed.
