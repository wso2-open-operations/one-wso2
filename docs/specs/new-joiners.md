# New Joiners — functional specification

**Status:** built on `feat/new-joiners`, 2026-12-14. On 2026-12-15 a start-date range replaced
"Upcoming starts only"; that change is being built.

**Issue:** pending. The Feature and Tasks are not filed yet.

**Repos:** the page is in One WSO2. The data comes from a new People App backend endpoint in
[people-ops-suite](https://github.com/wso2-open-operations/people-ops-suite) (`apps/people-app/backend`).

## Why

When a candidate accepts an offer in the ATS, People Ops start onboarding them. Today they learn
about it from the ATS's "Offer accepted" email. New Joiners gives them one list of everyone who has
accepted, inside One WSO2, next to the screens they use to create employees.

This is the first step of moving post-acceptance work out of the ATS and into the People App. The
next step is sending each new joiner the onboarding documents email for their hiring location. It
builds on this list, and this spec covers the email's dialog: preview, edit, save, reset and send.

## In and out of scope

**In:** a read-only list of accepted offers for a range of start dates, with search, sorting and
paging, and each new joiner's onboarding email, which HR can change, save as a draft, reset to the
template and send once. The list marks which onboarding emails are drafts and which were sent.

**Out, for later steps:**

- the per-location document lists
- picking a People App hiring location (`companies_allowed_locations`) for a new joiner
- turning a new joiner into an employee
- changing anything in the ATS
- the same screen in the People App webapp: One WSO2 only

## Where it lives

- **Menu:** People Ops ▸ Onboarding ▸ Single · Bulk · **New Joiners**.
- **Route:** `/people-ops/onboarding/new-joiners`.
- **Access:** People Ops admins and the recruitment team. The page uses
  `PeopleOpsShell access="newJoiners"`, so the gate ladder (not configured, resolving, failed,
  denied) works as on the other People Ops pages. The backend re-checks the role. A recruiter who
  isn't an admin sees only the new joiners whose onboarding email template names them as the
  recruiter; admins see everyone, and get a **Mine only** switch (below).
- **No preview flag.** The page shows as soon as it is merged.

## Who is listed

One row per ATS application (`hris_candidate_vacancy`) when both of these hold:

- the application's status is `HIRED`
- its **latest** offer (the highest `offer_id` for that application) has `offer_status = 'ACCEPTED'`

This is the same "latest offer per hired application" rule the ATS uses for its own hired list
(`hiredOffersFromQuery` in `apps/ats/backend/modules/db/db_queries.bal`, digiops-hr). So a candidate
whose offer was resent appears once, with the latest offer. A candidate whose application moves
away from `HIRED` drops off the list.

## The screen

```
New Joiners
Everyone who has accepted an offer in the ATS.

[Search name, email or position]   Start date from [11/14/2026]  Start date to [ MM/DD/YYYY ]  (o) Mine only  [Reset]

Candidate   Personal email     Position            Employment type  Type      Country  Location  Start date  Accepted on  Onboarding email  Documents
Jane Doe    jane@example.com   Software Engineer   Permanent        General   LK       Colombo   2027-01-05  2026-12-10   [✉ Preview] Sent  [Documents] Ready to verify
                                                                                                                 ◂ 1–25 of 40 ▸
```

### Columns

| Column | ATS source |
|---|---|
| Candidate | `hris_candidate.candidate_firstname` + `candidate_lastname` |
| Personal email | `hris_candidate.candidate_personal_email` |
| Position | `hris_vacancy.vacancy_title` |
| Employment type | `hris_job_requisition.jr_employment_type`, through the vacancy's `jr_id`: Internship, Permanent or Consultancy. It picks the onboarding email and always wins over the offer's own type. |
| Country | `hris_offer.offer_country`: the ATS code, as stored (for example `LK`), shown with its hiring location's name, "Sri Lanka (LK)", like the Onboarding Emails pages. The People App adds the name (`offerCountryName`) from the active `companies_allowed_locations`; with no name, or a name that is the code, the column shows just the code. |
| Location | `hris_offer.offer_location`: free text from the offer |
| Start date | `hris_offer.offer_start_date` |
| Accepted on | the date of `hris_offer.offer_updated_on` |
| Onboarding email | An eye icon button (named "Preview onboarding email for Jane Doe", tooltip "Preview onboarding email") that opens the joiner's onboarding email; see below. Before it, a **Sent** chip (green) once the email was sent, or a **Draft** chip once HR has saved a draft: the status first, then the button. With nothing saved there is no chip: a "Template" chip would be wrong for joiners whose country and type have no template. From the People App's `recruit` table, not the ATS. |
| Documents | Empty until the onboarding email is sent (`documentsStatus` is `null`). Then an eye icon button (named "Open documents for Jane Doe", tooltip "View documents") that opens the Documents dialog, after a chip: **Not started**, **In progress**, **Ready to verify** (warning) or **Verified** (success). From the People App's `recruit` table. See [new-joiners-documents.md](new-joiners-documents.md). |

An empty value shows as "—".

**Accepted on.** The ATS has no acceptance-date column. The acceptance is the last update an
accepted offer gets: every `UPDATE hris_offer` in the ATS is limited to `DRAFT`, `READY`, `VERIFIED`
or `SENT` offers, so nothing changes an `ACCEPTED` row afterwards. Its `offer_updated_on` is
therefore the moment it was accepted.

### Start dates, search, sort and paging

The page loads only the new joiners whose start date falls in a range, so it never downloads the
whole history. The backend filters by date. Search, sort and paging then happen in the browser,
on the rows loaded.

- **Start dates:** two date pickers, **Start date from** and **Start date to**, both inclusive. They
  use Oxygen UI's `DatePickers.DatePicker` with `AdapterDateFns`, as the Promotion archive tab
  (`promotion/pages/PeopleHrArchiveTab.tsx`) does.
  - **On load:** "from" is 30 days before today, where the viewer is (`localIsoDateOffset(-30)`).
    "To" is empty, meaning no end. That covers everyone who started in the last month or starts
    later.
  - An empty date means no limit on that side. With both empty, the page loads everyone. That's how
    People Ops find someone who started long ago. Each picker has a Clear (×) button
    (`field: { clearable: true }`), so a date can be emptied with the mouse.
  - A date counts only once it is complete and between 1900-01-01 and 2099-12-31, the pickers' own
    default limits. So a half-typed date, or a year still being typed, such as 0002, never loads
    anything.
  - While either date is incomplete, or "to" is before "from", nothing is loaded. In place of the
    table the page shows "Enter full dates, with “to” on or after “from”." The "to" picker has
    `minDate` set to "from", so it is marked in error too.
  - A change loads after a 300 ms pause (`useDebouncedValue`), so typing a date doesn't send a
    request for each keystroke.
- **Mine only:** a switch for admins, off by default, after the second date picker. On, the page
  asks for `mine=true` and lists only the new joiners whose onboarding email template names the
  admin as recruiter. A recruiter who isn't an admin has no switch: the page always asks for
  `mine=true`. Turning it on or off goes back to the first page.
- **Reset:** a button, shown when the dates differ from the on-load ones or Mine only is on. It puts
  both dates back, clears the search and turns Mine only off.
- **Search:** case-insensitive "contains" on the candidate's full name, personal email and position.
  It searches only the rows loaded for the dates.
- **Sort:** earliest start date first, like a calendar. Ties are sorted by name. A row with no start
  date comes last. Only a load with no dates can include such a row.
- **Paging:** 25 rows a page, with `TablePagination`, as the client-side list in
  `masterdata/OrgEntityTab.tsx` does. Changing the dates or the search goes back to the first
  page. If the list shrinks under the current page, show the last page that has rows
  (`lastRealPage`).
- Rows are not clickable in this version. The two eye buttons, for the onboarding email and the documents, are the only ways in. They are icons rather than labelled buttons to keep the table narrow; the column headers say which is which.

### States

- **Loading:** a spinner named "Loading new joiners".
- **Failed:** the server's message (`describeError`) with **Retry**. Never shown as an empty list.
- **Dates not usable:** "Enter full dates, with “to” on or after “from”." Shown in place of the
  table, with no spinner, while nothing can be loaded (see Start dates).
- **Nobody yet:** "No one has accepted an offer yet." Only when both dates are empty and nothing
  comes back.
- **Nobody in these dates:** "No new joiners start in these dates."
- **Nothing matches:** "No new joiners match your search." Shown when rows were loaded but the
  search hides them all.
- When either date is set, "Nobody in these dates" and "Nothing matches" add: "Widen the start
  dates to see more."

### Documents

**Documents** opens a dialog titled "Documents", with the joiner's name and the template's recruiter (or "No recruiter") under it and a status chip. It reads `GET new-joiners/{cvId}/documents` fresh every time it opens. The dialog has its own address, `/people-ops/onboarding/new-joiners/{cvId}/documents`, which opens it whatever dates the page shows (see [new-joiners-documents.md](new-joiners-documents.md)).

- **Personal details,** read-only, in four groups: Name, Identity, Contact and Address. A blank shows as "—".
- **Files:** each with its size and upload date. **View** opens PDFs and images in the finance receipt viewer; **Download** saves DOCX and XLSX under their own name. Both fetch through the People App with the user's sign-in.
- **Mark as verified** shows only when the status is `READY`. **Undo verification** shows only when it is `VERIFIED`, and asks first. Both are disabled while their request is pending, so a double-click can't send two. After any failure the dialog reads the documents again, and shows the server's message (a `409`, say) in an error alert.
- **Verified:** "Verified by … on …", in the same format as the onboarding email's sent time.
- **Not open:** "The onboarding email hasn't been sent yet", with nothing to verify.
- **Loading / failed:** a spinner named "Loading the documents"; "Couldn't load the documents." with **Retry**.
- A verify or undo reads the New Joiners list again, so the chip behind the dialog updates.

### Onboarding email

The preview button opens a dialog, "Onboarding email" with the joiner's name under it and a chip for where
the email stands: **Template**, **Draft** or **Sent**, plus **Unsaved changes** while HR has
changed something since it was loaded or saved. It is loaded fresh each time it opens, as the
template and its files can change.

**Not sent yet:**

- **Debug mode:** while the People App's `debugRecipients` is set, a warning says "Debug mode is
  on: this email goes only to …, not to the new joiner or anyone copied."
- **To:** the joiner's personal email, from the ATS; it can't be changed. With none, it reads "No
  personal email in the ATS, so this email can't be sent yet." and Send is off.
- **Cc:** the addresses as chips. It starts with the template's cc and the template's recruiter,
  and the recruiter can be removed like any other address. Typing a comma, semicolon or space, pressing Enter, or leaving the
  box adds what was typed; an address already there isn't added twice.
- **Subject:** a one-line text box.
- **Attachments:** each file in the template's storage folder, with its size ("979 B", "1.6 KB").
  An empty folder shows "No files to attach." They can't be changed here.
- **Documents link:** a template can hold a `<!-- [DOCUMENTS_LINK] -->` placeholder. It becomes
  `<careersAppUrl>/applications/<candidateVacancyId>#documents`, and is filled only when the
  backend's `careersAppUrl` setting is set; otherwise Send refuses. The documents step itself is in
  `new-joiners-documents.md`.
- **The email:** HR edits it where it stands, so the template's layout, colours, images and tables
  stay as designed. It is the template's HTML in an `iframe` with `sandbox="allow-same-origin"` and
  `designMode` on: without `allow-scripts` nothing in the template can run, and `allow-same-origin`
  only lets One WSO2 read the edited HTML back. Pasting puts in plain text, and dropping is refused,
  so no outside HTML gets in. What is saved is the whole document, doctype and head included, less
  anything browser extensions put into the page: writing checkers such as Grammarly are asked to stay
  out, and their elements and `data-gr…`, `data-gramm…` and `data-lt-…` markers are left out of what
  is saved. A note above it says "Click into the email to change its words. Pasted text comes in
  plain."
- **Buttons:**
  - **Reset to template**, shown for a saved draft or unsaved changes. It asks first. For a draft,
    "Reset to the template?" throws the draft away in the People App (`DELETE`). For unsaved changes
    to the template, "Discard your changes?" just puts the fields back.
  - **Close.** With unsaved changes it asks "Discard your changes?", with **Keep editing** and
    **Discard**.
  - **Save draft**, on once something has changed (`PUT`).
  - **Send** asks "Send the onboarding email?", naming who gets it: "It goes to …, with … copied."
    In debug mode: "Debug mode is on, so it goes only to …, not to … or anyone copied." With unsaved
    changes it adds "Your changes are saved first." It always ends "It can be sent only once, and
    can't be changed afterwards." **Send** then saves any changes and sends (`POST …/send`). If the
    save fails, nothing is sent and the dialog says why, ending "The email wasn't sent."
- While a save, reset or send runs, nothing can be changed or sent.
- **Refusals:** the People App's message shows above the email, for example "Keep the subject on
  one line." A `409` (sent meanwhile) reads the email again, so the dialog shows it as sent. After a
  failed send the email is read again too. When the People App says the email went out but couldn't
  be recorded, its message shows and Send stays off, so it isn't sent twice.

**Sent:** "Sent on 19 Dec 2026, 21:50 by …", with To, Cc and Subject as text, the attachments, and
the email as it went out in an `iframe` with `sandbox=""` (every restriction on). Nothing can be
changed, reset or sent again; the only button is **Close**. The People App sends the time in UTC,
and it shows on the viewer's own clock.

**Loading and errors:**

- **Loading:** a spinner named "Loading the onboarding email".
- **No onboarding email (`404`):** the server's reason as an info notice, with no Retry. For
  example "There's no onboarding email for BR Internship offers yet."
- **Failed:** "Couldn't load the onboarding email." with the server's message and **Retry**.

## People App backend (people-ops-suite)

### Endpoint

`GET new-joiners?startFrom=yyyy-MM-dd&startTo=yyyy-MM-dd&mine=true`

- **Parameters:** all are optional, and either date can be left out. The dates are inclusive.
  - `mine=true` keeps only the new joiners whose onboarding email template names the caller as
    recruiter. A recruiter who isn't an admin always gets this filter, whatever is sent.
  - `startFrom` keeps rows with `offer_start_date >= startFrom`.
  - `startTo` keeps rows with `offer_start_date <= startTo`.
  - A row with no start date matches only when neither is given. With neither, every listed row
    comes back.
- **Admins and the recruitment team:** other callers get `403`. The role check runs before the
  parameters are checked.
- **Bad parameters:** `400` with one of these messages:
  - `{"message": "startFrom must be a date, yyyy-MM-dd"}`: not a real calendar date, including an
    empty value
  - `{"message": "startTo must be a date, yyyy-MM-dd"}`
  - `{"message": "startFrom must be on or before startTo"}`
- **Response:** `200` with the matching rows, sorted by start date (soonest first):

```json
[
  {
    "offerId": 12,
    "candidateVacancyId": 7,
    "firstName": "Jane",
    "lastName": "Doe",
    "personalEmail": "jane@example.com",
    "position": "Software Engineer",
    "offerType": "General",
    "employmentType": "Permanent",
    "offerCountry": "LK",
    "offerCountryName": "Sri Lanka",
    "offerLocation": "Colombo",
    "startDate": "2027-01-05",
    "acceptedOn": "2026-12-10",
    "onboardingEmailStatus": "SENT",
    "documentsStatus": "READY"
  }
]
```

  `offerCountry`, `offerLocation` and `startDate` can be `null`. An empty list is `[]`, not `404`.
  `onboardingEmailStatus` is `"DRAFT"` or `"SENT"` from the People App's `recruit` table, or `null`
  when nothing is saved. The ATS rows come from another database server, so they can't be joined
  with `recruit`: one query reads the statuses of all the returned joiners
  (`database:getOnboardingEmailStatuses`), and none is made for an empty list.
  `documentsStatus` is `"NOT_STARTED"`, `"IN_PROGRESS"`, `"READY"` or `"VERIFIED"`, or `null` until the
  onboarding email is sent. The documents endpoints are in [new-joiners-documents.md](new-joiners-documents.md):
  `GET new-joiners/{cvId}/documents`, `GET .../documents/files/{name}`, and `POST` / `DELETE`
  `.../documents/verification`.
  `candidateVacancyId` is the ATS application, which keeps its ID when an offer is resent, so what
  the People App keeps about a joiner hangs off it rather than the offer.
- **Errors:** a database failure is logged with context and returns `500` with
  `{"message": "Error getting new joiners"}`. The raw error is never returned. A failure reading
  the statuses fails the whole list the same way, rather than show a sent email as not sent.

#### Onboarding email

Four endpoints on `new-joiners/{candidateVacancyId}/onboarding-email`, open to People Ops admins and to the recruiter named on that new joiner's template. Any other recruitment member gets `403` "You are not this new joiner's recruiter", and an ID that isn't a new joiner gets `404`.
Each finds the joiner with the list's own query plus the application (`ats:getNewJoiner`), then
the `onboarding_email_templates` row for `offerCountry` + `employmentType`, then the files in its
`document_link` folder (the `storage` module). `[FIRST_NAME]`, `[LAST_NAME]` and `[YEAR]` are filled
in: names are HTML-escaped in the body and kept on one line in the subject.

Each success returns the email as the screen shows it:

```json
{
  "candidateVacancyId": 7,
  "to": "jane@example.com",
  "cc": ["offers@choreolabs.com"],
  "subject": "Welcome Aboard - Jane Doe",
  "body": "<html>…</html>",
  "attachments": [{"name": "New Joinee Information.xlsx", "size": 1637}],
  "status": "TEMPLATE",
  "sentBy": null,
  "sentOn": null,
  "debugRecipients": []
}
```

- `status` is `TEMPLATE` (built from the template; nothing saved), `DRAFT` (HR's saved draft) or
  `SENT`. `sentBy` and `sentOn` (`yyyy-MM-dd HH:mm:ss`, UTC) are set once it is sent.
- `to` is `""` when the ATS has no personal email.
- `debugRecipients` is non-empty when the People App's debug mode is on: every email it sends then
  goes only to those addresses, with no cc. The dialog shows a banner saying so.

| Call | Does | Refuses |
|---|---|---|
| `GET` | Shows what was sent once it is sent, otherwise HR's draft over the template, otherwise the template. Saves and sends nothing. | — |
| `PUT` with `{subject, body, cc[]}` | Saves HR's draft. To and the attachments always come from the ATS and the template's folder. The subject and each cc address are trimmed and blank cc entries dropped. | `400`: "The subject can't be empty.", "Keep the subject on one line.", "The email can't be empty." or "\"…\" isn't an email address." `409` once sent. |
| `DELETE` | Throws the draft away: back to the template. | `409` once sent. |
| `POST …/send` | Sends it from the People App's `onboardingEmailFrom`, with every file in the template's folder attached, and records it as sent. Returns `200`. | `400` when the ATS has no personal email. `409` "This onboarding email has already been sent" or "…is already being sent". |

- **Send is once-only.** It locks the joiner's `recruit` row (`FOR UPDATE NOWAIT`), so a second Send
  made meanwhile gets `409` at once instead of waiting and sending a second email. Any failure rolls
  back and nothing is recorded. If the email went out but recording it failed, the `500` says so and
  asks HR not to send it again.
- **`404`** with the reason: "This application isn't a new joiner", "The offer has no country, so no
  onboarding email can be chosen.", "The job requisition has no employment type, so no onboarding
  email can be chosen." or "There's no onboarding email for BR Internship offers yet."
- **`500`** when the database, storage or email service fails, or the template has a placeholder the
  People App can't fill (the message names it).
- **Storage:** `recruit` keeps one row per ATS application. The email is `onboarding_email` (JSON: a
  draft's `{subject, body, cc}`, or the email as sent), with `onboarding_email_status`
  (`DRAFT`/`SENT`), `onboarding_email_sent_by` and `onboarding_email_sent_on`.

### The ATS connection

A new module, `modules/ats/`, laid out like `modules/promotion/`:

- `client.bal`: its own `configurable AtsDatabaseConfig atsDbConfig = ?` and client
- `types.bal`
- `queries.bal`
- `functions.bal`

The config section `[people.ats.atsDbConfig]` is added to `Config.toml.local` with empty values,
including the pool-lifetime note from `promotionDbConfig`.

The People App already reads the HRIS database: the promotion module reads `hris_promotion_*`
there. So the server should already be reachable. The ATS gets **its own read-only database user**
instead of widening the promotion user's grants:

```sql
GRANT SELECT ON hris.hris_offer             TO '<people-app-ats-reader>'@'%';
GRANT SELECT ON hris.hris_candidate_vacancy TO '<people-app-ats-reader>'@'%';
GRANT SELECT ON hris.hris_candidate         TO '<people-app-ats-reader>'@'%';
GRANT SELECT ON hris.hris_vacancy           TO '<people-app-ats-reader>'@'%';
```

The DB owners create that user and confirm the server is reachable. This is a release prerequisite.

### The query

A `sql:ParameterizedQuery`. The statuses and the dates are parameters, not string literals. Each
date that is given adds its condition after the status conditions, with `sql:queryConcat`:
`AND o.offer_start_date >= ?` for `startFrom` and `AND o.offer_start_date <= ?` for `startTo`.
`offer_start_date` is a `DATE` column, so it compares directly with a `yyyy-MM-dd` value.

```sql
SELECT o.offer_id AS offerId,
       cv.candidate_vacancy_id AS candidateVacancyId,
       COALESCE(CAST(c.candidate_firstname AS CHAR), '')      AS firstName,
       COALESCE(CAST(c.candidate_lastname AS CHAR), '')       AS lastName,
       COALESCE(CAST(c.candidate_personal_email AS CHAR), '') AS personalEmail,
       COALESCE(v.vacancy_title, '')                          AS position,
       COALESCE(o.offer_type, '')                             AS offerType,
       COALESCE(jr.jr_employment_type, '')                    AS employmentType,
       o.offer_country  AS offerCountry,
       o.offer_location AS offerLocation,
       DATE_FORMAT(o.offer_start_date, '%Y-%m-%d') AS startDate,
       DATE_FORMAT(o.offer_updated_on, '%Y-%m-%d') AS acceptedOn
FROM hris_candidate_vacancy cv
JOIN hris_candidate c ON c.candidate_id = cv.candidate_id
JOIN hris_vacancy v   ON v.vacancy_id = cv.vacancy_id
JOIN hris_job_requisition jr ON jr.jr_id = v.jr_id
JOIN hris_offer o     ON o.offer_id = (SELECT MAX(latest.offer_id) FROM hris_offer latest
                                       WHERE latest.candidate_vacancy_id = cv.candidate_vacancy_id)
WHERE cv.candidate_vacancy_status = 'HIRED'
  AND o.offer_status = 'ACCEPTED'
ORDER BY o.offer_start_date
```

It **never** selects the encrypted compensation columns (`offer_monthly_salary` and the rest) or
`offer_letter`.

The ATS asks for a job requisition on every vacancy, and for an employment type on every
requisition, so the requisition JOIN is a plain one: a LEFT JOIN would only hide a broken row.
The ATS read-only user needs `SELECT` on `hris_job_requisition` as well.

The ATS's name, email and title columns are nullable. They are read through `COALESCE(…, '')`,
because one `NULL` read into a non-nullable record field would fail the whole list. The People
App's promotion module hit exactly this.

### Tests

These are query tests in `modules/ats/tests/`, written like the ones in `modules/database/tests/`.
They check that the query:

- keeps only `HIRED` applications and their latest offer
- keeps only `ACCEPTED` offers
- selects no compensation or offer letter column
- reads the employment type from the requisition with a plain JOIN, and returns the application ID
- adds a start-date condition only for each date given, with the date bound as a value

The statuses query has its tests in `modules/database/tests/`: one query for all the joiners,
bound as values; only rows with a saved or sent email; and no query for an empty list.

Country names come from the same hiring-countries query as the template choices. They are only for
display, so if that query fails the list still loads, with `offerCountryName` empty. `onboarding:countryNames`
and `onboarding:offerCountryName` have their tests in `modules/onboarding/tests/`: names keyed by code and
trimmed, a blank name left out, the offer country matched whatever its case and spaces, and no name for an
offer country with no active hiring location or for a joiner with no offer country.

`ats:startRangeError` checks the parameters, and its tests cover:
- each date being a real calendar date
- an empty value
- "from" after "to"
- the same day on both sides, which is allowed

## One WSO2 changes

| File | Change |
|---|---|
| `src/constants/perspectives.ts` | Add a child `people-onboarding-new-joiners` under Onboarding: "New Joiners", the path above, `requires: ["admin", "recruitment"]`. |
| `src/App.tsx` | Add the route `people-ops/onboarding/new-joiners`, which renders `NewJoinersPage`. |
| `src/config/apiConfig.ts` | Add `newJoiners: ${peopleBackendUrl}/new-joiners` to `peopleServiceUrls`, in the Onboarding block. |
| `src/features/people-ops/api/peopleOpsTypes.ts` | Add the `NewJoiner` type. |
| `src/features/people-ops/api/useNewJoiners.ts` | Add a TanStack Query hook that GETs through `fetchWithReauth`, for a start-date range, and sends nothing while the range is unusable. It doesn't retry 4xx. |
| `src/features/people-ops/onboarding/newJoiners.ts` | Add the start-range, search and sort rules as pure functions. |
| `src/features/people-ops/pages/NewJoinersPage.tsx` | Add the page. |
| Tests | Unit tests for `newJoiners.ts`, page tests for each state, a hook test for `useNewJoiners` (one cache entry per range, nothing requested or stored while the range is unusable), and the rail test (`peopleOpsRail.test.ts`) gets the new item. |
| `src/config/apiConfig.ts` | Add `newJoinerOnboardingEmail(candidateVacancyId)`. |
| `src/features/people-ops/api/peopleOpsTypes.ts` | Add `OnboardingEmail` and `OnboardingAttachment`. |
| `src/features/people-ops/api/useOnboardingEmail.ts` | A hook that GETs one joiner's onboarding email, asks nothing until a joiner is picked, never caches it as fresh and doesn't retry 4xx. |
| `src/features/people-ops/onboarding/OnboardingEmailDialog.tsx` | The preview dialog, with `fileSize` in `onboardingEmail.ts`. |
| `src/features/people-ops/pages/NewJoinersPage.tsx` | The Onboarding email column and its Preview button. |
| Tests | `onboardingEmail.test.ts`, `useOnboardingEmail.test.tsx`, a dialog test for each state (including the sandboxed frame) and a page test that opens and closes it. |
| `src/config/apiConfig.ts` | Add `newJoinerOnboardingEmailSend(candidateVacancyId)`. |
| `src/features/people-ops/api/peopleOpsTypes.ts` | Add `status`, `sentBy`, `sentOn` and `debugRecipients` to `OnboardingEmail`, and the `OnboardingEmailDraft` type. |
| `src/features/people-ops/api/useOnboardingEmail.ts` | Add `useSaveOnboardingEmail` (PUT; shows the returned email), `useResetOnboardingEmail` (DELETE, then reads the email again) and `useSendOnboardingEmail` (POST; shows the returned email, and reads it again after any failure). A `409` on save or reset reads it again. |
| `src/features/people-ops/onboarding/OnboardingEmailBodyEditor.tsx` | The in-place body editor. |
| `src/features/people-ops/onboarding/OnboardingEmailDialog.tsx` | Editing, Save draft, Reset to template, Send, the debug warning and the sent view; `serializeDocument`, `emailChanged`, `sentOnLabel` and `splitAddresses` in `onboardingEmail.ts`. |
| Tests | The helpers (including leaving out extension markup), the three mutation hooks, the body editor (sandbox, editing on and off, plain-text paste, refused drop, an undone edit reported as no change, Grammarly asked to stay out) and a dialog test for each control and refusal. |
| `src/features/people-ops/api/peopleOpsTypes.ts` | Add `onboardingEmailStatus` (`"DRAFT"`, `"SENT"` or `null`) to `NewJoiner`. |
| `src/features/people-ops/pages/NewJoinersPage.tsx` | The Sent and Draft chips beside Preview. |
| `src/features/people-ops/onboarding/newJoiners.ts`, `api/useNewJoiners.ts`, `pages/NewJoinersPage.tsx` | `newJoinersQueryString` and `useNewJoiners` take `mine`, which is part of the query key. The page adds the admin-only Mine only switch (`FormControlLabel` + `Switch`), which joins the paging key and which Reset turns off; a non-admin always sends `mine=true`. |
| `src/features/people-ops/api/useOnboardingEmail.ts` | Mark the New Joiners list stale after a save, a reset, a send, a failed send and a `409`, so its chips update while it is open behind the dialog. A save the People App refuses (`400`) leaves it alone. |
| Tests | The chips on the page, and the list read again (or not) after each change. |
| `src/features/people-ops/api/useNewJoinerDocuments.ts`, `onboarding/documentFiles.ts`, `apiConfig.ts`, `peopleOpsTypes.ts` | The documents query, the verify and undo mutations, opening and saving a file, the three URLs and the documents types. |
| `src/features/people-ops/onboarding/NewJoinerDocumentsDialog.tsx`, `NewJoinersPage.tsx`, `onboarding/newJoiners.ts` | The Documents dialog; the Documents column with its button and status chip (`DOCUMENTS_STATUS_CHIP`). |
| Tests | The dialog (details, files, view and download, verify, undo, 409, not open) and the page column. |

Nothing else lists the Onboarding pages one by one: the rail gate reads `requires`, and the Novera
catalog has no per-page entries. The rail test is the only other place to update.

## Release

- **People App:** version 1.5.0 → **1.6.0**, a new capability, in `backend/Ballerina.toml`,
  `people-scheduler/Ballerina.toml` and `webapp/package.json`. The PR goes to `main` in
  people-ops-suite: "People App - New Joiners endpoint from accepted ATS offers".
- **One WSO2:** version 0.3.3 → **0.3.4**. The PR goes to `feat/employee-onboarding`: "One App -
  New Joiners under People Ops Onboarding".
- **Order:**
  1. The DB owners create the read-only ATS user.
  2. `[people.ats.atsDbConfig]` is added to the People App backend config **before** the backend
     is promoted. The config is required, so the backend won't start without it.
  3. The People App backend is promoted. Sending onboarding emails also needs, before it is promoted:
     the `[people.email]` settings (the email module was switched off in June 2026 and is required
     again), `[people.onboarding] onboardingEmailFrom`, `[people.storage.onboardingStorageConfig]`,
     and on staging `debugRecipients`. The templates and their files are made in One WSO2's
     Master Data page, Onboarding Emails, once both are promoted (see
     [new-joiners-email-templates.md](new-joiners-email-templates.md)), not set up outside the repo.
  4. The One WSO2 page ships when `feat/employee-onboarding` is merged and promoted.
  5. For the Documents column: the People App backend with the documents endpoints is promoted
     first. Only then do People Ops add the documents button to each template, because a
     `[DOCUMENTS_LINK]` the backend can't fill makes Send fail.

## Approaches considered

- **The People App reads the ATS database directly.** This is the one picked: the user asked for
  the data to come from `hris_offer`. It needs only a read-only user and one query, and the People
  App already connects to the HRIS server.
- **Through the HR entity service** (digiops-hr `entity/`), which already connects to `hris`. This
  was rejected: it adds a hop and a private-repo change, and gains nothing for a read-only list.
- **The ATS hands each acceptance to the People App**, which stores it in its own table. This is
  deferred. It needs ATS changes and a new People App table. It becomes worth it when the onboarding
  email needs to record its own status per new joiner.

## Calls made in writing this spec (to check)

- "Accepted on" is the date of `offer_updated_on`. This is safe because no ATS update touches an
  accepted offer (see above).
- The page opens on start dates from 30 days ago, with no end, using the viewer's local date. This
  replaced the "Upcoming starts only" checkbox on 2026-12-15.
- Sorting is earliest start date first.
- Search covers only the rows loaded for the dates.
- Reset shows only when the dates differ from the on-load ones, and it also clears the search.
- There are 25 rows a page, and rows aren't clickable.
- The ATS gets its own read-only database user, separate from the promotion user.
- The email body is edited in place, not in a rich-text editor: Quill would flatten the template's
  tables, images and inline styles. Picked by the user on 2026-12-19.
- Send saves unsaved changes first instead of refusing until they are saved.
- The documents button appears for any joiner whose `documentsStatus` isn't `null`, and the chip
  names the status; there is no chip for `null`, as with the onboarding email.
- Undo verification asks first; Mark as verified doesn't.
- Resetting unsaved changes to the template doesn't call the People App; there is nothing saved to
  throw away.
- "Went out but couldn't be recorded" is recognised by the start of the People App's message ("The
  onboarding email was sent, but"), as the endpoint gives it the same `500` as other failures.
- Every People App time (sent, verified, uploaded, updated) comes in UTC and shows on the viewer's
  own clock, with no time zone label.
- The list shows no chip when nothing is saved, rather than "Template".
- The list has no filter or sort by onboarding email status, and the Sent chip has no tooltip with
  the date; both can come later.
- `atsDbConfig` is required, as `promotionDbConfig` is, rather than optional.
- Mine only is off by default and admin-only: a recruiter who isn't an admin is always narrowed to
  their own, so a switch would do nothing for them.
- People App goes to 1.6.0 (minor) and One WSO2 to 0.3.4 (patch).
