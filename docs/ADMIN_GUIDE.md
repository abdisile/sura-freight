# Staff guide: the admin website

**For:** the operations staff who review drivers, handle bookings and money. The admin area is on the website only: `https://<domain>/en/admin` (also in Afaan Oromo `/om/admin` and Amharic `/am/admin`).

## Signing in

1. Open the admin sign-in page and enter your email and password (the first password comes from the operator).
2. The first time, set up an **authenticator app** on your phone (Google Authenticator, Microsoft Authenticator or similar) by scanning the code. After that, every sign-in asks for the 6-digit code.
3. Lost your phone? Tell the operator. They confirm it is you, in person or by phone, and reset it. Never share codes or passwords, including with colleagues.

You only see the parts of the admin area your permissions allow:
- `review_shipments`: requests, notes, delivery confirmation.
- `manage_jobs`: publishing jobs, choosing drivers, quotes.
- `verify_documents`: drivers and their documents.
- `verify_payments`: checking customer payments.
- `record_payouts`: paying drivers.
- `manage_staff`, `manage_settings`: staff and settings.

## The rules that protect customers and drivers

- **No contact details between them.** Customers and drivers never get each other's phone numbers, names or addresses through you. If they must talk, you pass the message on. The system releases the exact pickup and delivery places to the driver only after the payment is verified.
- **Every action is recorded** with your name, the time and your reason (**Activity** page). Nothing can be deleted or changed afterwards.
- **Opening a driver document is logged** each time (licences, health certificates). Open them only to review the driver.
- **Money is in birr; the system calculates.** Customer total = driver price + business fee. Driver balance = driver price − advance. You never type a total.
- **Pressing a button twice is safe.** A repeated click does not record a payment or payout twice.

## Daily work

**Dashboard.** Counts of what is waiting: requests to review, drivers to check, payments to verify, payouts to make. It updates by itself.

### Drivers (permission `verify_documents`)

1. **Drivers** → *Under review* → open a driver.
2. Open each document with **View**. The link works for 2 minutes. Choose **Accept** or **Not accepted**; if not accepted, give the reason, which the driver sees.
3. Work through the **Checks before approval**: licence valid, licence matches the name, vehicle details plausible, phone number confirmed by a call.
4. Decide:
   - **Approve:** the driver can bid on jobs.
   - **Request changes:** needs a note, which the driver sees.
   - **Reject.**
   - **Suspend:** later, e.g. a document expired or a complaint.

### Bookings (Shipments)

1. **Shipments** → *Received* → open the oldest first.
2. **Start review.** Check the goods, photos, receipt, the two places and the date.
3. **Internal note:** only staff ever see it. Never paste a customer's or driver's phone number into anything drivers can see.
4. **Publish job** (`manage_jobs`). Write a short goods summary, choose the vehicle type and the bidding deadline. Drivers see only this plus the towns, weight, size and date: never the customer, address, coordinates or photos.
5. **Bids** appear live. Choose one with **Select**. You can still select after the deadline.
6. **Send quote:** enter the **Business fee** and the **Driver advance** in birr. The customer sees only the total; the driver sees the agreed price and the advance.

### Payments (permission `verify_payments`)

1. **Payments** lists payments waiting to be checked, oldest first. Open the booking.
2. Compare the proof and the transaction reference with **your bank or mobile-money statement**, not with the proof alone.
3. Enter the **amount actually received** and press **Payment received**.
   - Less than the total: the payment stays in review, flagged *Less than the total*. Follow up with the customer.
   - More than the total: it is verified and flagged *More than the total*.
4. **Reject** if no matching transfer arrived. The reason is shown to the customer, e.g. "no transfer with this reference arrived". The customer can pay again.
5. **Reference used before** means another payment carries the same transaction reference. Check the statement before verifying either one.

A customer uploading a proof never marks a booking paid. Only your verification does.

### Paying drivers (permission `record_payouts`)

1. After the payment is verified, pay the **advance** with the business's own bank or mobile money, then press **Record advance** with the method and reference. No driver bank details are stored in the system.
2. The driver can collect the goods only once the payment is verified **and** the advance is recorded.
3. After the delivery is confirmed, pay the **balance**, then press **Record balance payment**. Each can be recorded only once per job.

### Delivery (permission `review_shipments`)

1. The driver submits delivery photos and the recipient's name. The booking shows *Confirming delivery*.
2. Check the photos, then **Confirm delivery**, or **Send back to driver** with a reason (e.g. the photo does not show the goods).
3. While the truck is on the way, the booking shows its latest position and how old it is. A position older than 10 minutes is marked as not recent.

### Activity

Everything that changed, who did it, when and why, newest first. Filter by area, action or date. Use it to answer "who changed this?" questions. It cannot be edited.

## When something looks wrong

- A customer or driver asks for the other's phone number: do not give it. Pass messages yourself.
- A payment proof looks edited, or the reference was used before: do not verify. Check the bank statement, and ask a colleague with `verify_payments` to look too.
- A driver's licence or health certificate has expired: the system stops them from bidding. Suspend them if they hold an active job and you are not sure they may continue (decision D-61).
- You think your account was used by someone else: tell the operator at once. They follow the security steps in `docs/RUNBOOK.md`.
