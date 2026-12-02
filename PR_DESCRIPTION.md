# Damage reports for members and staff

Hi all! This adds damage reports to the server, the staff portal and the member app. It is done and ready for review. All tests pass (19 new ones on the server, 2 new ones in the portal; the existing suites are untouched and green).

## What members can do
- On the new Damage tab in the app, pick a reservation they have collected, write a note and add a photo (optional), and send it.
- See their own reports there, with the status and the charge once staff have settled it.
- On the web version the photo is shrunk to about 640 pixels before it is sent, so it stays small. On a phone through Expo Go the photo button is not shown for now (no extra packages in this PR).

## What staff can do
- New Damage reports tab in the portal: open reports on top, each with the note and photo, a field for the charge and a Settle button.
- Settling writes the charge as a fee on the member's balance (a new `kind` column on `fees`, either `late` or `damage`), so waiving it works like any other fee.
- A charge of 0 closes the report without a fee. A charge above the reservation's deposit is refused.

## Notes for review
- Photos are stored as small data URLs in SQLite (150 KB limit), so there is no file storage to set up. Photos are removed 30 days after settlement.
- The portal's `balance.js` now knows that a damage charge is a fixed amount. I did not touch the late fee maths.
- `GET /api/me/balance` and the staff member view now include `kind` on each fee.
- Settling and filing are done inside one transaction each, so a double click or two tabs cannot create two reports or two charges.

## Tests
`npm test` from the repo root: all green. New tests are in `apps/server/test/damage.test.js` and `apps/portal/test/damage.test.js`. I also clicked through both screens by hand on Chrome.

Happy to change anything. Thanks for reviewing!

Kavya
