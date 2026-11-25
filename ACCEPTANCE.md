# Damage reports: acceptance items

Branch: `damage-reports`. Please test each item and write pass or fail, with the steps you used.

1. A member can file a damage report (a note, plus an optional photo) on a reservation they have collected. A reservation that is only booked, or cancelled, cannot be reported, and there is one report per reservation.
2. A member sees their own reports in the app, with the status and, once settled, the charge.
3. A member can never read another member's report, in the list or by id.
4. Staff see every report in the portal and can settle one with a charge of zero or more, once.
5. A settled charge is added to the member's balance and shows in the fee list on the server, in the portal and in the app.
6. A member can dispute a charge from the app within 7 days of settlement
7. Everything charged on one reservation (the late fee plus the damage charge, leaving out waived fees) never exceeds that reservation's deposit.
8. Photos are removed 30 days after settlement. A report that is not settled keeps its photo.
