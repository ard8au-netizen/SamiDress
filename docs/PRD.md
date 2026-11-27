# SamiDress Job Tracker: Product Requirements Document

| | |
|---|---|
| Version | 1.0 |
| Date | 27 November 2026 |
| Owner | Samira Shaikh (SamiDress) |
| Builder and maintainer | ARD |
| Status | Ready for build. Section 16 lists decisions to confirm before go-live. |
| Platform | Cloudflare Workers, D1 database, Cloudflare Access, custom domain |
| Build tool | Claude Code |

---

## 0. How to use this document

- Save this file in the repository as `docs/PRD.md`.
- Add this line to `CLAUDE.md`: "Read docs/PRD.md before making any change. Every change must pass the tests in section 12. If a change alters behaviour covered by a test, update the test first."
- Requirement IDs (FR, NFR, TC) are stable. Reference them in commit messages and pull requests.

---

## 1. Summary

SamiDress Job Tracker is a private, phone-first web app. Samira uses it to log alteration and suit jobs, send each customer a clear WhatsApp message, and track cash payment once each garment is finished. It runs on Cloudflare under ARD's domain. Only Samira can sign in.

---

## 2. Goals

| ID | Goal | Measure of success |
|---|---|---|
| G1 | Every customer message comes from a saved job | No WhatsApp link can be built without a saved job |
| G2 | Sending a customer message takes three taps or fewer | Open job, tap "Send to customer", WhatsApp opens |
| G3 | No unpaid job is missed after its due date | Every job past its due date appears in Overdue on the next load |
| G4 | Samira finds any job in under 10 seconds | Search by name, phone or reference returns the job on the first screen |
| G5 | The full app works on Samira's phone in portrait | All acceptance tests pass on her device |
| G6 | Only Samira can access customer data | Sign-in restricted to one email address and verified on every request |
| G7 | Running costs stay at or near zero | Single user stays within Cloudflare free-tier limits |

---

## 3. Non-goals

These are deliberately out of scope for v1. Section 15 holds the backlog.

- Automatic WhatsApp sending (requires the WhatsApp Business API and approved templates)
- Customer accounts, customer log-in, or self-service booking
- Online payments, card payments or bank transfers. Payment is cash only.
- Partial payments, deposits or instalments
- Offline use. The app needs an internet connection.
- Multiple staff accounts, roles or permissions
- Stock, inventory or supplier management
- Garment photos
- Accounting, VAT or tax reporting
- Automatic reminders, push notifications or email notifications
- Languages other than English
- Dark mode
- A layout designed for desktop. It should work on desktop but is not optimised for it.

---

## 4. Users and access

| Who | Access | Notes |
|---|---|---|
| Samira | Full access to all jobs, customers and settings. The only app user. | Signs in with a one-time code sent to her email |
| ARD | Builds, deploys and maintains the app through the Cloudflare account | Account access also allows reading the database. Keep it to what maintenance requires, and state it in the privacy notice (section 16). |
| Customers | No access to the app. They receive WhatsApp messages only. | |

### Assumptions

- One shop, one owner, one payment method (cash), one drop-off address (32 Stratton Road, GL1 4HB).
- Customers are in the UK, so phone numbers are UK numbers.
- Samira works in UK English and pounds sterling.
- The app is used on Samira's phone. The tracker is online only.

---

## 5. Terms

| Term | Meaning |
|---|---|
| Job | One customer's order. Holds one or more items, one total and one payment. |
| Item | One garment line in a job: garment type, quantity, service, line price and optional fitting notes. |
| Job reference | A unique code such as SD-0042. Used on screen and in messages. |
| Finished | The date Samira marks the garment as finished. Starts the payment clock. |
| Requested completion deadline | The date the customer asked for the work to be finished. Stored as `deadline_date`. Shown in the app and in messages as "Requested completion deadline". |
| Due date | Finished date plus the days to pay (20 calendar days by default, set in Message settings). |
| Overdue | Unpaid, finished, and today is after the due date. |
| Message link | A WhatsApp link that opens a chat with the customer and fills in the message. Samira presses send. |
| Rework | A new job linked to an original job, for work redone for the customer. |

---

## 6. Job lifecycle

### 6.1 Statuses

| Status | Meaning | How it is entered | Can move to |
|---|---|---|---|
| Active | Saved and in progress. Counts as active as soon as it is saved, whether or not the message has been sent. | Save job | Completed, Cancelled |
| Completed | Garment finished. Payment clock running. | Mark finished | Cancelled (if unpaid), Refunded (if paid) |
| Cancelled | Job will not go ahead. | Cancel | None |
| Refunded | Paid job returned in full. | Refund | None |

Payment is a separate record, not a status. A job is paid when it has a payment date.

### 6.2 Rules

- A job can be marked paid while Active or Completed.
- Full payment only. The amount recorded is the job total.
- Cancel is available only for unpaid jobs.
- Refund is available only for paid jobs. It is full refund only.
- Rework creates a new job. The original job is not changed.

### 6.3 Views (derived from status and payment)

| View | Includes |
|---|---|
| Active | Status is Active |
| Awaiting payment | Status is Completed and not paid |
| Overdue | Awaiting payment, and today is after the due date |
| History | Completed and paid, Cancelled, or Refunded |

Active jobs that are already paid stay in Active until they are marked finished.

---

## 7. Functional requirements

### 7.1 Sign-in and access

- **FR-001** Only the email address in the Cloudflare Access policy can sign in. Every other visitor sees the sign-in page and gets no app data.
- **FR-002** Sign-in uses a one-time code sent to Samira's email (Cloudflare Access one-time PIN). The app stores no passwords.
- **FR-003** The Worker verifies the Access token on every request: signature, audience and expiry. Requests without a valid token are rejected, even if they reach the Worker directly.
- **FR-004** The menu includes a Sign out option that ends the session.
- **FR-005** The app is served only on the custom domain. The workers.dev address is disabled or protected by the same Access policy.

### 7.2 Creating and editing jobs

- **FR-010** Job form fields:
  - Customer name (required)
  - Contact number (required, UK)
  - Requested completion deadline (required). The date the customer asked for the work to be finished.
  - Cost status: Approximate or Confirmed (default Approximate)
  - Job notes (optional, internal only, never sent to the customer)
- **FR-011** A job must have at least one item. A job can have up to 20 items.
- **FR-012** Item fields:
  - Garment type (required, list in section 9)
  - Quantity (required, whole number 1 to 20)
  - Service (required): Minor alteration, Major alteration, or Full suit design and production
  - Line price (required, £0.00 or more, entered as the total for that line)
  - Description (optional, up to 200 characters)
  - Fitting and measurement notes (optional, up to 500 characters, internal only)
- **FR-013** Job total is the sum of line prices, calculated from the items and never typed in separately.
- **FR-014** Each job gets a unique reference: SD-0001, SD-0002 and so on. References are never reused, even after deletion.
- **FR-015** Saving a job makes it Active immediately.
- **FR-016** If there is no connection, saving fails with a plain message. Everything typed stays on screen so nothing is lost. Retrying saves the job.
- **FR-017** Edits save directly. Every edit is logged. There is no lock after a message has been sent.
- **FR-018** Phone numbers are stored in E.164 format (for example, +447700900123). Entries such as 07700 900123 or +44 7700 900123 are converted. Invalid numbers are rejected with a message.
- **FR-019** Customers are matched by phone number. If a phone number already exists with a different name, Samira is asked which name to keep. Nothing is overwritten silently.
- **FR-020** A requested completion deadline in the past shows a warning. Samira can still save, which allows late logging.

### 7.3 Customer messages

- **FR-030** "Send to customer" builds a WhatsApp link with the customer's number and the filled-in message. Tapping it opens WhatsApp. Samira presses send.
- **FR-031** The app logs "WhatsApp opened" with the date and time. It cannot confirm that the message was sent, so the interface must never say "Sent" on this basis.
- **FR-032** Samira can tick "Message sent" after she has pressed send in WhatsApp. The tick is logged with the date and time.
- **FR-033** Messages can be sent again at any time. Each opening is logged.
- **FR-034** From the Awaiting payment or Overdue view, one tap opens the payment reminder in WhatsApp. The reminder is logged.
- **FR-035** Message text uses the templates in section 11. Item lines appear in the order they were entered. Job notes and fitting notes are never included.

### 7.4 Lifecycle and payment

- **FR-040** "Mark finished" sets the status to Completed and records the finished date. The date defaults to today and can be backdated up to 7 days. Future dates are rejected.
- **FR-041** The due date is the finished date plus the days to pay (default 20 calendar days, FR-085). The number of days is saved on the job when it is marked finished, so a later settings change does not move an existing due date. It is shown on the job and on the Awaiting payment card, for example "Pay by Thu 21 Jan 2027".
- **FR-042** "Record payment" records the job total as paid on a chosen date (default today). There is no field for a partial amount.
- **FR-043** "Unmark paid" is available with a confirmation.
- **FR-044** "Cancel" is available for unpaid Active and Completed jobs. It needs a confirmation. An optional reason can be entered.
- **FR-045** "Refund" is available only for paid jobs. It records a full refund on a chosen date. The job moves to History.
- **FR-046** "Create rework" makes a new job for the same customer, linked to the original. It has its own reference and can have a total of £0.00.
- **FR-047** A job appears in Overdue when it is Completed, unpaid, and today is after its due date.
- **FR-048** If items are edited after payment and the total changes, the job shows a warning: "Paid £X. Job total is now £Y." The payment is not changed automatically.

### 7.5 Views, menu and search

- **FR-050** The menu lists: Active, Awaiting payment, Overdue, History, Monthly totals and Message settings. Opening the app shows Active.
- **FR-051** Sorting:
  - Active: by requested completion deadline, soonest first
  - Awaiting payment: by due date, soonest first
  - Overdue: by days overdue, most first
  - History: by most recent closing date
- **FR-052** Each list has a search box. It matches customer name, phone number (digits) or job reference, ignoring case and matching partial text.
- **FR-053** The menu shows the Overdue count beside the Overdue label.
- **FR-054** Monthly totals show money received in the month (payments dated in that month, minus refunds dated in that month), with counts. A month picker defaults to the current month.
- **FR-055** The customer history page lists all of a customer's jobs. Open jobs (Active and Awaiting payment) show by default. Paid, cancelled and refunded jobs appear behind a "Show closed jobs" toggle.

### 7.6 Deletion and data

- **FR-060** Samira can delete an individual job. The confirmation names the job reference and says it cannot be undone. If the job is paid, the confirmation says the payment record will also be removed. Deleting removes the job, its items and its log entries.
- **FR-061** When the last job for a customer is deleted, the customer record is removed too.
- **FR-062** Jobs are kept indefinitely unless Samira deletes them.
- **FR-063** Deleting a whole customer record is not in v1. Requests from customers are handled by deleting their jobs under FR-060.

### 7.7 Activity log

- **FR-070** The app logs these events for each job: created, edited, finished, payment recorded, payment unmarked, cancelled, refunded, rework created, WhatsApp opened, message marked sent, reminder opened, and deleted.

### 7.8 Message settings

- **FR-080** The menu includes "Message settings". It lists every detail that the message templates in section 11 fill in, other than the details that come from each job.
- **FR-081** Samira can edit these fields. Each one is required.
  - Business name (up to 40 characters, default "SamiDress"). First line of every message.
  - Opening line (up to 200 characters, default "thank you for choosing SamiDress. Here are the details of your order:"). Follows "Hi {first_name}," in the order message.
  - Drop-off and collection hours (up to 120 characters, default "Monday to Friday, 11am to 1pm and 5pm to 7pm")
  - Address (up to 120 characters, default "32 Stratton Road, GL1 4HB")
  - Payment method (up to 60 characters, default "cash only")
  - Days to pay after finishing (whole number 1 to 90, default 20)
  - Sign-off name (up to 40 characters, default "Samira")
- **FR-082** The settings screen shows a live preview of the order message and the payment reminder, using a real job, and updates as Samira types.
- **FR-083** Nothing changes until Samira taps "Save settings". Saved settings apply to every message opened after saving. Messages already opened are not changed.
- **FR-084** "Reset to original wording" fills the fields with the defaults in FR-081 after a confirmation. It is not saved until Samira taps "Save settings".
- **FR-085** Days to pay sets the due date for jobs marked finished after saving (FR-041). Jobs already finished keep their due date.
- **FR-086** Saving settings is logged in `settings_events` with the date and time and the fields that changed.

---

## 8. Non-functional requirements

| ID | Area | Requirement |
|---|---|---|
| NFR-001 | Performance | First screen usable within 2 seconds on a 4G connection. Lists respond within 500 ms with 2,000 jobs in the database. |
| NFR-002 | Availability | Hosted on Cloudflare. No uptime commitment is needed. The app is not safety-critical. |
| NFR-003 | Security | HTTPS only with HSTS. Security headers on every HTML response (see section 8.1). Parameterised SQL only. Escaped output. POST requests check the origin. No third-party scripts, fonts or trackers. |
| NFR-004 | Privacy | No analytics or tracking tools. Customer names and phone numbers do not appear in application logs or in the app's own URLs. The WhatsApp link is the one deliberate exception, because it carries the number and message to WhatsApp. |
| NFR-005 | Backup | Cloudflare D1 Time Travel is used for point-in-time recovery. Any additional export is an open decision (section 16). |
| NFR-006 | Accessibility | WCAG 2.2 AA. Touch targets at least 44 × 44 px. Every input has a visible label. Focus is always visible. Status uses text as well as colour. |
| NFR-007 | Browsers | Latest two versions of Safari on iOS and Chrome on Android. Samira's exact device is an open item (section 16). |
| NFR-008 | Time | All business dates use Europe/London. Timestamps are stored in UTC. Dates are shown in local time. |
| NFR-009 | Money | Amounts are stored as whole pence (integers). Floating-point arithmetic is never used for money. |
| NFR-010 | Cost | Stays within Cloudflare free-tier limits for one user. Current limits must be checked before launch. |
| NFR-011 | Maintainability | TypeScript. One command runs the test suite. Database migrations are versioned in the repository. No secrets in the repository. |

### 8.1 Required security headers

- `Strict-Transport-Security: max-age=31536000; includeSubDomains`
- `Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `X-Frame-Options: DENY`

---

## 9. Data model

Dates are stored as ISO dates (YYYY-MM-DD). Money is stored as integer pence.

### 9.1 Tables

**customers**
- `id` (primary key)
- `phone_e164` (unique, required)
- `name` (required)
- `created_at`, `updated_at`

**jobs**
- `id` (primary key)
- `reference` (unique, required, for example SD-0042)
- `customer_id` (foreign key to customers, required)
- `kind` (standard or rework)
- `parent_job_id` (foreign key to jobs, nullable, used for rework)
- `status` (active, completed, cancelled or refunded)
- `cost_status` (approximate or confirmed)
- `deadline_date` (required)
- `notes` (internal, optional)
- `finished_on` (nullable)
- `due_days` (nullable, copied from settings when the job is marked finished)
- `paid_on` (nullable)
- `cancelled_on` (nullable)
- `cancel_reason` (nullable)
- `refunded_on` (nullable)
- `refund_pence` (nullable)
- `message_marked_sent_at` (nullable)
- `created_at`, `updated_at`

**items**
- `id` (primary key)
- `job_id` (foreign key to jobs, cascade delete)
- `position` (integer, keeps entry order)
- `garment_type` (from the list below)
- `quantity` (integer, 1 to 20)
- `service` (one of the three services)
- `description` (optional, up to 200 characters)
- `line_pence` (integer, 0 or more)
- `fitting_notes` (optional, up to 500 characters)

**settings** (a single row)
- `business_name`, `opening_line`, `hours`, `address`, `payment_method`, `sign_off` (text, required)
- `due_days` (integer, 1 to 90, default 20)
- `updated_at`

**settings_events**
- `id` (primary key)
- `changed_fields` (JSON: field names with old and new values)
- `created_at`

**job_events**
- `id` (primary key)
- `job_id` (foreign key to jobs, cascade delete)
- `type` (one of the events in FR-070)
- `detail` (JSON, optional)
- `created_at`

### 9.2 Derived values (calculated, not stored)

- Job total: sum of `items.line_pence`
- Due date: `finished_on` plus `due_days`
- Days overdue: today minus due date, when positive

### 9.3 Indexes

- `jobs(status)`
- `jobs(customer_id)`
- `jobs(finished_on)`
- `jobs(deadline_date)`
- `customers(phone_e164)`

### 9.4 Garment types (proposed, to confirm)

Trousers, Skirt, Dress, Jacket, Coat, Shirt, Blouse, Suit, Other

---

## 10. Design system

### 10.1 Principles

1. **Calm.** Plain layouts, no clutter, no decoration that does not help.
2. **Quick.** The common actions are one or two taps away.
3. **One hand.** Primary actions sit at the bottom of the screen and within thumb reach.
4. **Clear.** Status is always written in words. Copy is short and in UK English.

### 10.2 Colour tokens

Source: the UI UX Pro Max design system, "Minimalism & Swiss Style", saved in `design-system/samidress/` (`MASTER.md`, `tokens.css`, `tokens.json`). The values below are the ones the app uses. Where they differ from the generated tokens, the reason is given in the Use column.

Every text colour must reach a contrast ratio of at least 4.5:1 against its background. Input borders and other component edges must reach at least 3:1 (WCAG 1.4.11). The ratios below were checked against white (#FFFFFF) unless stated.

| Token | Hex | Contrast | Use |
|---|---|---|---|
| `--bg` | #F8FAFC | | Page background |
| `--surface` | #FFFFFF | | Cards, forms, sheets |
| `--text` | #0F172A | 17.85:1 | Body text |
| `--text-muted` | #475569 | 7.58:1 | Secondary text, helper text |
| `--border` | #DCE4F2 | | Dividers and card edges. Slightly darker than the generated #E4ECFC so cards stay visible on `--bg`. |
| `--input-border` | #64748B | 4.76:1 | Borders of text inputs, selects and the cost toggle. Added because the generated border colour is too faint for a field edge. |
| `--primary` | #2563EB | 5.17:1 | Primary buttons (white text), links, focus ring |
| `--primary-hover` | #1D4ED8 | 6.70:1 | Hover state of primary buttons and links |
| `--accent` | #059669 | 5.57:1 with black text | "Send to customer", "Send reminder" and "Open in WhatsApp" buttons. Text on this colour is black (#000000). |
| `--danger` | #DC2626 | 4.83:1 with white text | Delete, refund and cancel buttons in confirmation dialogs |
| `--success` | #047857 | 5.48:1 | Paid. Darker than the generated accent so it reads as text. |
| `--warning` | #B45309 | 5.02:1 | Awaiting payment. Not in the generated system. |

Surfaces are flat. Use borders to separate cards and panels, not shadows.

### 10.3 Status badges

Each badge uses a tinted background and dark text. The text is always shown. The generated design system has no status colours, so these are derived from the palette in section 10.2. Each pair reaches at least 4.5:1.

| Status | Text colour | Background | Contrast | Label |
|---|---|---|---|---|
| Active | #1D4ED8 | #EFF4FF | 6.08:1 | Active |
| Awaiting payment | #B45309 | #FEF3C7 | 4.51:1 | Awaiting payment |
| Overdue | #B91C1C | #FEE2E2 | 5.30:1 | Overdue, N days |
| Paid | #047857 | #D1FAE5 | 4.84:1 | Paid |
| Cancelled | #475569 | #F1F5F9 | 6.92:1 | Cancelled |
| Refunded | #6D28D9 | #EDE9FE | 5.98:1 | Refunded |
| Rework | #1D4ED8 | White, 1px #1D4ED8 outline | 6.70:1 | Rework |
| Message sent | #047857 | White, 1px #047857 outline | 5.48:1 | Message sent |

Rework is a job type, not a status, so it is shown as a tag beside the status badge. "Message sent" is shown on the job screen once Samira ticks it (FR-032).

### 10.4 Typography

- Font: system UI stack: `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
- Scale:
  - 14px: metadata, helper text
  - 16px: body text and all inputs (16px stops iOS zooming when a field is focused)
  - 18px: list titles
  - 22px: screen titles
  - 28px: monthly totals
- Weights: 400 (regular), 600 (emphasis)
- Line height: 1.5

### 10.5 Spacing, shape and elevation

- Spacing scale: 4, 8, 12, 16, 24, 32px
- Screen padding: 16px
- Content maximum width: 480px, centred
- Radius: 10px for cards, 8px for inputs and buttons
- Card shadow: `0 1px 2px rgba(0, 0, 0, 0.06)`. No other shadows.

### 10.6 Components

- **Primary button:** 48px high, full width on mobile, `--primary` background, white text.
- **Secondary button:** 48px high, outlined, `--primary` text.
- **Danger button:** 48px high, `--danger` background, white text. Used only in confirmation dialogs.
- **Text button:** 44px minimum touch target. Used for "Remove item" and similar actions.
- **Text input:** 48px high, label above, helper text in `--text-muted` below, error text in `--danger` below that.
- **Money input:** £ prefix, numeric keypad (`inputmode="decimal"`), two decimal places.
- **Phone input:** `inputmode="tel"`, `autocomplete="tel"`.
- **Date input:** native date picker. Displayed as "Fri 27 Nov 2026".
- **Item card:** stacked fields, "Remove item" text button at the bottom. "Add another item" button below the last item.
- **Job card:** line 1 is reference and customer name. Line 2 is the first item's service and "+N more" if there are more items. Line 3 is the requested completion deadline or due date and the total. The status badge sits at the top right.
- **Action bar:** fixed at the bottom of the job screen. Shows up to two primary actions for the job's current state. Other actions sit under "More".
- **Menu:** opens a full-height sheet from the header. Lists views with counts. Sign out is at the bottom.
- **Confirmation dialog:** a title, one sentence explaining the consequence, and two buttons. "Cancel" on the left, the action on the right. Destructive actions use the danger button.
- **Toast:** appears at the bottom for four seconds. Used for "Saved" and "WhatsApp opened".
- **Empty state:** one line and one action. Example: "No active jobs. Tap Add job to start one."
- **Loading:** a spinner inside the button that was pressed. Skeleton lines for lists.
- **Error:** plain language with no error codes. Example: "No connection. Your changes are still on screen. Try again."

### 10.7 Layout

- Header (56px, sticky): menu button on the left, screen title in the centre, "Add job" on the right.
- Single column, maximum width 480px.
- Lists use the job card component.
- Forms use full-width inputs and end with the primary action in the action bar.

### 10.8 Motion

- No animation beyond a 150ms fade for sheets and toasts.
- Respect `prefers-reduced-motion`.

### 10.9 Copy

- UK English. Sentence case. Short sentences.
- Currency: £12.50 (always two decimal places).
- Dates: Fri 27 Nov 2026. Times in 24-hour format (14:30).
- Days of the week: "Monday to Friday", not "Mon-Fri".
- No exclamation marks in the interface.
- No em dashes or en dashes in any copy, messages or documentation.
- No Oxford commas.

---

## 11. Message templates

Variables appear in curly brackets. Line breaks are part of the message. The templates below show the default wording. `{business_name}`, `{opening_line}`, `{hours}`, `{address}`, `{payment_method}`, `{due_days}` and `{sign_off}` come from Message settings (section 7.8). Everything else comes from the job.

### 11.1 Confirmation (sent with "Send to customer")

```
{business_name}
Ref: {reference}

Hi {first_name}, {opening_line}

{item_lines}

Total ({cost_status}): £{total}
Requested completion deadline: {deadline_long}

Drop-off and collection: {hours}
Address: {address}
Payment: {payment_method}, due within {due_days} days of your garment being finished.

{sign_off}
```

- `{item_lines}`: one line per item, in entry order, formatted as `{quantity} x {garment_type}: {service}, £{line_total}`.
- `{cost_status}`: "approximate" or "confirmed".
- `{deadline_long}`: for example "Friday 15 January 2027".

### 11.2 Payment reminder (from Awaiting payment or Overdue)

Before the due date:

```
{business_name}
Ref: {reference}

Hi {first_name}, a reminder that payment of £{total} for your order is due by {due_long}.
Payment is {payment_method}, at {address}, {hours}.

Thank you,
{sign_off}
```

After the due date, replace "is due by {due_long}" with "was due on {due_long}".

### 11.3 WhatsApp link

- Format: `https://wa.me/{number}?text={url_encoded_message}`
- `{number}` is the E.164 number without the leading "+" (for example, 447700900123).
- The message is URL-encoded in full, including line breaks, £, &, # and apostrophes.

---

## 12. Test cases

Each test is marked **A** (automated), **M** (manual, on Samira's phone) or **S** (security check). Tests marked **A** run in CI on every change.

### 12.1 Access and security

| ID | Type | Scenario | Expected result |
|---|---|---|---|
| TC-A01 | S | Open the app URL with no session | Cloudflare sign-in page is shown. No app data is returned. |
| TC-A02 | S | Sign in with an email that is not in the policy | Access denies access. The app is not reached. |
| TC-A03 | S | Send a request to the Worker with no Access token | 403 response. No data returned. |
| TC-A04 | S | Send a request with an expired or altered token | 403 response. |
| TC-A05 | S | Open the workers.dev address | Not reachable, or sign-in is required. |
| TC-A06 | A | Request any HTML page and inspect headers | All headers in section 8.1 are present. |
| TC-A07 | S | POST a form from a different origin | Request rejected. Nothing saved. |
| TC-A08 | M | Sign out, then open the app | Sign-in is required again. |

### 12.2 Customers and phone numbers

| ID | Type | Scenario | Expected result |
|---|---|---|---|
| TC-B01 | A | Enter 07700 900123 | Stored as +447700900123 |
| TC-B02 | A | Enter +44 7700 900123 | Stored as +447700900123 |
| TC-B03 | A | Enter 0770 0900 12 (too short) | Rejected with a message. Nothing saved. |
| TC-B04 | A | Two jobs with the same phone number | One customer record, two jobs |
| TC-B05 | A | Same phone number, different name | Samira is asked which name to keep. No silent overwrite. |
| TC-B06 | A | Enter a non-UK number (for example +1 555 0100) | Rejected with a message (UK numbers only in v1) |

### 12.3 Jobs and items

| ID | Type | Scenario | Expected result |
|---|---|---|---|
| TC-C01 | M | Save a job with one item | Job appears in Active straight away with reference SD-0001. The next job is SD-0002. |
| TC-C02 | A | Add a second item, remove the first, save | Job has one item. Total equals the second item's line price. |
| TC-C03 | A | Save with no items | Blocked with "Add at least one item." |
| TC-C04 | A | Quantity of 0 or 21 | Rejected. Quantity of 1 and 20 accepted. |
| TC-C05 | A | Enter "£12.5" | Stored as £12.50 |
| TC-C06 | A | Enter "12.345" | Rejected. Only two decimal places allowed. |
| TC-C07 | A | Line price of £0.00 | Accepted (needed for rework) |
| TC-C08 | A | Negative line price | Rejected |
| TC-C09 | A | Items priced 0.10, 0.20 and 0.70 | Total is exactly £1.00 (integer pence) |
| TC-C10 | A | Save with customer name missing | Field error shown. Typed values kept. |
| TC-C11 | M | Save with no connection | Plain error. Typed values kept. Retry succeeds. |
| TC-C12 | A | Edit a job after the message was opened | Edit saved. Event logged. No lock. A new link reflects the new content. |
| TC-C13 | A | Fitting notes and job notes are entered | Neither appears in the message text. |
| TC-C14 | A | Switch cost status from Approximate to Confirmed | Message shows "Total (confirmed)" |
| TC-C15 | A | Requested completion deadline in the past | Warning shown. Save allowed after confirmation. |
| TC-C16 | A | 21st item added | Rejected, with a message that the limit is 20 |

### 12.4 Customer messages

| ID | Type | Scenario | Expected result |
|---|---|---|---|
| TC-D01 | A | Build the link for +447700900123 | Starts `https://wa.me/447700900123?text=` |
| TC-D02 | A | Build the confirmation message | Starts with "SamiDress". Includes reference, every item in order, total, requested completion deadline, hours, address and payment term. |
| TC-D03 | A | Decode the link text | Line breaks, £, &, #, apostrophes and accented characters survive unchanged |
| TC-D04 | M | Tap "Send to customer" | WhatsApp opens with the customer selected. Log shows "WhatsApp opened" with time. The app shows "WhatsApp opened", not "Sent". |
| TC-D05 | M | Tick "Message sent" | Timestamp saved. Badge shows "Message sent" with the date. |
| TC-D06 | M | Tap the link on iPhone and on Android | WhatsApp opens the correct chat with the message filled in. |
| TC-D07 | A | Reminder before the due date | Uses "is due by" wording |
| TC-D08 | A | Reminder after the due date | Uses "was due on" wording |
| TC-D09 | A | Send the same message twice | Two log entries. No duplicate job or item created. |

### 12.5 Lifecycle and payment

| ID | Type | Scenario | Expected result |
|---|---|---|---|
| TC-E01 | A | Mark finished on 1 Jan 2027 | Status Completed. Due date 21 Jan 2027. |
| TC-E02 | A | Mark finished on 15 Dec 2026 | Due date 4 Jan 2027 |
| TC-E03 | A | Mark finished on 15 Feb 2028 | Due date 6 Mar 2028 (leap year) |
| TC-E04 | A | Mark finished on 20 Mar 2027 | Due date 9 Apr 2027 (crosses British Summer Time) |
| TC-E05 | A | Today is the due date | Shown in Awaiting payment, not Overdue |
| TC-E06 | A | Today is the due date plus one day | Shown in Overdue, "1 day" |
| TC-E07 | M | Record payment on a Completed job | Paid date set. Job leaves Awaiting payment. Appears in History. |
| TC-E08 | A | Record payment on an Active job | Stays in Active with a Paid badge. Not in Awaiting payment. |
| TC-E09 | M | Look for a partial payment field | None exists. Only the full total can be recorded. |
| TC-E10 | M | Unmark paid | Confirmation shown. After confirming, job returns to Awaiting payment or Overdue, depending on today's date. |
| TC-E11 | M | Cancel an unpaid Active job | Confirmation shown. Job becomes Cancelled, appears in History, and leaves Active. |
| TC-E12 | A | Cancel a paid job | Cancel is not offered. Refund is offered instead. |
| TC-E13 | M | Refund a paid job | Status Refunded. Refund date and amount set (equal to total). Job appears in History. Monthly totals drop by that amount in the refund month. |
| TC-E14 | A | Refund an unpaid job | Refund is not offered |
| TC-E15 | A | Create a rework from SD-0042 | New job with kind Rework, same customer, own reference, linked to SD-0042. Total can be £0.00. |
| TC-E16 | A | Edit items on a paid job so the total changes | Warning: "Paid £X. Job total is now £Y." Payment unchanged. |
| TC-E17 | A | Mark finished with a date five days back | Due date is calculated from that backdated date |
| TC-E18 | A | Mark finished with a future date | Rejected |

### 12.6 Views, menu and search

| ID | Type | Scenario | Expected result |
|---|---|---|---|
| TC-F01 | M | Open the app | Active list shown, sorted by requested completion deadline, soonest first |
| TC-F02 | A | Awaiting payment list | Sorted by due date, soonest first |
| TC-F03 | A | Overdue list | Sorted by days overdue, most first. Each row shows "N days overdue". |
| TC-F04 | A | Menu count for Overdue | Matches the number of rows in the Overdue view |
| TC-F05 | A | Search "smi" | Returns "Samira Smith" |
| TC-F06 | A | Search the last four digits of a phone number | Returns the matching customer's jobs |
| TC-F07 | A | Search "sd-0042" | Returns SD-0042 (case-insensitive) |
| TC-F08 | M | Search with no matches | Empty state text shown |
| TC-F09 | A | Monthly totals: payments of £45.50 and £120.00, refund of £20.00 in the same month | Money received £145.50 (£165.50 minus £20.00). Two payments and one refund counted. |
| TC-F10 | A | Payment at 00:30 BST on 1 December | Counted in December, not November |
| TC-F11 | A | Customer history with open and closed jobs | Open jobs shown. Closed jobs hidden until "Show closed jobs" is tapped. |
| TC-F12 | A | History view includes Cancelled and Refunded jobs | Yes, both appear |

### 12.7 Deletion, data and logging

| ID | Type | Scenario | Expected result |
|---|---|---|---|
| TC-G01 | M | Delete a job and confirm | Job, items and log entries removed. Reference no longer appears in search. |
| TC-G02 | M | Delete a job and cancel the dialog | Nothing changes |
| TC-G03 | A | Delete the last job for a customer | Customer record removed |
| TC-G04 | M | Delete a paid job | Confirmation warns that the payment record will be removed |
| TC-G05 | A | Completed job from three years ago | Still present. No automatic deletion job exists. |
| TC-G06 | A | Delete a job, then create a new job | New reference is the next number, not the deleted one |
| TC-G07 | A | Perform each action in FR-070 | Each produces one log entry with the correct type |

### 12.8 Message settings

| ID | Type | Scenario | Expected result |
|---|---|---|---|
| TC-J01 | A | Change the address and save | The next order message and reminder use the new address |
| TC-J02 | A | Clear any field and save | Rejected with a field error. Saved settings unchanged. |
| TC-J03 | A | Days to pay of 0, 91 or 7.5 | Rejected. 1 and 90 accepted. |
| TC-J04 | A | Change days to pay from 20 to 14, then mark a job finished | New job's due date is 14 days after finishing. Jobs finished earlier keep 20 days. |
| TC-J05 | A | Edit fields without saving, then leave the screen | Saved settings unchanged |
| TC-J06 | A | Reset to original wording and save | Every field matches the defaults in FR-081 |
| TC-J07 | M | Type in a field | Both previews update as you type |
| TC-J08 | A | Save settings | One log entry with the changed fields |

### 12.9 Layout, accessibility and performance

| ID | Type | Scenario | Expected result |
|---|---|---|---|
| TC-H01 | M | At 375px width, open every screen | No horizontal scrolling on any screen |
| TC-H02 | A | At 320px width, check primary buttons | Visible and tappable |
| TC-H03 | A | Measure every interactive element | Each is at least 44 × 44 px |
| TC-H04 | M | Add a job using VoiceOver on iPhone | The flow can be completed |
| TC-H05 | M | Set text size to 200% | Text remains readable. Badges still show their words. |
| TC-H06 | A | Check every text and background token pair | Body text at least 4.5:1 |
| TC-H07 | A | Check input font size | 16px or larger |
| TC-H08 | A | Seed 2,000 jobs and load the Active list | Server response within 500 ms |
| TC-H09 | A | Load the first screen on a simulated 4G connection | Usable within 2 seconds |
| TC-H10 | M | Enable reduced motion | Sheets and toasts appear without the fade |

### 12.10 Time and copy

| ID | Type | Scenario | Expected result |
|---|---|---|---|
| TC-I01 | A | Current time 23:30 BST | "Today" is the London date, not UTC |
| TC-I02 | A | Format a date | Displays as "Fri 27 Nov 2026" |
| TC-I03 | A | Scan all copy strings and templates | No em dashes, en dashes or exclamation marks |
| TC-I04 | M | Review every screen's copy | No Oxford commas. UK English spelling. |

---

## 13. Definition of done

- All **A** tests pass in CI.
- All **M** tests are signed off on Samira's phone, with a note of the device and OS version.
- All **S** checks are completed and recorded.
- Migrations run without errors on an empty D1 database and produce the schema in section 9.
- A second email address that is not in the policy is confirmed to be denied.
- Samira uses the app for one week alongside her current method, with real jobs, before cutover.
- Two handover documents exist:
  - **For Samira:** a one-page guide covering adding a job, sending a message, marking finished, recording payment, checking overdue jobs and changing message settings.
  - **For ARD:** a runbook covering deployment, rotating secrets, changing message wording beyond what Message settings covers, and restoring from D1 Time Travel.

---

## 14. Build milestones

| Milestone | Scope | Tests |
|---|---|---|
| M1: Foundation | Worker project in TypeScript, Wrangler configuration, custom domain, Cloudflare Access application, token verification, security headers | TC-A01 to TC-A07 |
| M2: Data | D1 schema and migrations, customer and job create, read, update, items | TC-B01 to TC-B06, TC-C01 to TC-C16 |
| M3: Lifecycle and views | Finished, payment, cancel, refund, rework, due-date logic, views, menu counts, search, monthly totals, customer history | TC-E01 to TC-E18, TC-F01 to TC-F12 |
| M4: Messages | Confirmation and reminder templates, link builder, activity log, message-marked-sent, message settings | TC-D01 to TC-D09, TC-I03, TC-J01 to TC-J08 |
| M5: Deletion and polish | Job deletion, customer cleanup, layout, accessibility, performance | TC-G01 to TC-G07, TC-H01 to TC-H10, TC-I01, TC-I02, TC-I04 |
| M6: Trial and handover | Device testing, one-week parallel use, documentation | Definition of done (section 13) |

---

## 15. Backlog (after v1)

- Automatic WhatsApp sending through the WhatsApp Business API, with approved templates
- Partial payments and deposits
- Partial refunds
- Garment photos
- Customer collection slot booking, and closure dates
- CSV export or accounting export
- Overdue notifications
- Additional users
- Customer-facing pages (for example, order status)

---

## 16. Open decisions

Each item has a recommended default. Confirm or change before build or go-live.

| # | Decision | Default in this PRD |
|---|---|---|
| 1 | Garment types list | Section 9.4 |
| 2 | Should marking a job finished send the customer a "ready to collect" message? | No. Samira sends it manually, if needed. |
| 3 | Are fitting notes shown to the customer? | No. They are internal. |
| 4 | When exactly does a job become overdue? | After the due date, so from day 21 |
| 5 | When the last job for a customer is deleted, is the customer removed? | Yes (FR-061) |
| 6 | Can a rework cost £0.00? | Yes |
| 7 | Are partial refunds needed? | No |
| 8 | Brand colours and logo | The palette in section 10.2 |
| 9 | Backup beyond D1 Time Travel? | None in v1. A monthly CSV export would be a simple addition. |
| 10 | Does Samira need a CSV export of her own records? | Not in v1 |
| 11 | Customer privacy notice | ARD to draft a short notice covering what is stored and why. Check the wording with a professional before use. |
| 12 | App address | For example, jobs.[your domain]. Confirm the subdomain. |
| 13 | How long does a sign-in last before Samira has to enter a code again? | Seven days |
| 14 | UK numbers only? | Yes |
| 15 | Samira's phone model and operating system | Needed for device testing |
| 16 | Who holds the Cloudflare account? | ARD. Consider giving Samira her own Cloudflare login for recovery and billing. |
| 17 | Maximum items per job | 20 |
| 18 | Should the Awaiting payment view show a "Days since finished" count alongside the due date? | Yes |

---

*End of document.*
