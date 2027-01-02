# New Joiners: documents — design

**Status:** built on `feat/new-joiners` (One WSO2's Documents column and dialog included), 2026-12-20. The browser check is still to do.

**Builds on:** [new-joiners.md](new-joiners.md), the New Joiners list and the onboarding email.

File storage moved to Google Drive: see [new-joiners-file-storage.md](new-joiners-file-storage.md), which replaces what this spec says about Azure.

The candidate now uploads one file for each document on their list: see [new-joiners-required-documents.md](new-joiners-required-documents.md), which wins where the two differ.

**Repos:**

- One WSO2: the New Joiners page.
- [people-ops-suite](https://github.com/wso2-open-operations/people-ops-suite): the People App
  backend (`apps/people-app/backend`) and the Careers app (`apps/careers-app`, backend and webapp).

All three changes go on the `feat/new-joiners` branch of their repo.

## Why

After a candidate accepts an offer, People Ops send the onboarding email for their country and
employment type. Today the candidate replies with their forms and documents by email, and People Ops
copy the details into the employee record by hand.

This step moves that into the apps:

1. The candidate fills in their personal details and uploads their documents in the Careers app.
2. The person responsible for that kind of new joiner checks them in One WSO2 and marks them
   verified.

Creating the employee from the verified details is the step after this one.

## Goals, non-goals, anti-goals

**Goals**

- A candidate whose onboarding email was sent can enter their personal details, upload, delete and
  replace files, and mark the whole thing complete, in the Careers app.
- Each onboarding email template (country + employment type) has a responsible recruiter. That
  person sends the email, checks the documents and marks the new joiner verified.
- People Ops see where every new joiner stands, on New Joiners.
- The personal details are collected as data, so the employee record can later be filled in from
  them.

**Non-goals, for now**

- Creating the employee from New Joiners, and linking `recruit` to the employee record.
- A document list kept in the app. The email tells the candidate what to upload, and any file goes.
- A "needs changes" step. Fixes are agreed offline, by email or phone.
- Ticking each file. Verification is one decision about the whole new joiner.
- Notifications beyond the one email to the recruiter when a candidate marks complete (see "The recruiter's
  email" below): nothing to the candidate, no reminders, and no fallback address when a template names no recruiter.
- A screen for setting each template's recruiter in this feature. The Onboarding Emails page in Master Data now
  does it (see [new-joiners-email-templates.md](new-joiners-email-templates.md)).
- Deleting documents automatically.

**Anti-goals: it fails if…**

- a candidate can see or change another candidate's documents
- a request from the Careers app can reach anything in the People App other than the `careers`
  endpoints, or an employee sign-in can reach the `careers` endpoints
- a Google Drive link, file ID or credential ever reaches a browser
- the files and the status disagree, for example a file changes after the new joiner was verified
- a candidate has to type the same detail in both the online form and a location's spreadsheet

## The flow

1. The template's recruiter, or any admin, sends the onboarding email from New Joiners. The
   recruiter is added to its cc. The email carries a link to the Documents step of the candidate's
   application in the Careers app, and asks them to sign in with the address the email was sent to.
2. The candidate signs in to the Careers app and opens their application. Its stepper now ends with
   a sixth **Documents** step, and the form and files show on that same screen. They fill in the
   personal details form, upload the files the email lists, and press **Mark as complete**.
3. The template's recruiter gets an email saying the documents are ready to verify. New Joiners
   shows each new joiner's Documents status.
4. The recruiter or an admin opens the new joiner's Documents dialog, reads the details, looks at each
   file and presses **Mark as verified**. The candidate's Documents section becomes read-only.
5. If something turns out wrong after verifying, **Undo verification** reopens the candidate's
   Documents section.

## Documents status

| Status | Meaning | Shown on New Joiners as |
|:--|:--|:--|
| `NOT_OPEN` | The onboarding email hasn't been sent. The candidate's Documents section says the step isn't open yet. | nothing |
| `NOT_STARTED` | The email was sent; nothing has been saved yet. | Not started |
| `IN_PROGRESS` | The candidate has saved details or files and hasn't marked it complete, or changed something after marking it complete. | In progress |
| `READY` | The candidate marked it complete. | Ready to verify |
| `VERIFIED` | People Ops marked it verified. Nothing can change. | Verified |

`NOT_OPEN` and `NOT_STARTED` aren't stored. They're worked out from the onboarding email's status and
an empty `documents_status`.

| Action | By | From | To |
|:--|:--|:--|:--|
| Save personal details, upload a file, delete a file | candidate | `NOT_STARTED`, `IN_PROGRESS`, `READY` | `IN_PROGRESS` |
| Mark as complete | candidate | `IN_PROGRESS` (`READY` is a no-op) | `READY` |
| Mark as verified | recruiter or admin | `READY` | `VERIFIED` |
| Undo verification | recruiter or admin | `VERIFIED` | `IN_PROGRESS` |

Anything else is refused with `409`, including any candidate change on `VERIFIED`, and verifying
anything that isn't `READY`.

**Mark as complete needs:**

- every required personal details field saved
- a file for every document on the joiner's list

Otherwise it's refused with `400` and a message saying what's missing.

**A change and a verification can't overlap.** Each candidate change, and each verify or undo, locks
the new joiner's `recruit` row while it runs, the way Send does today. So a file can't land after the
new joiner is verified.

**The status changes before the file does.** Under the lock, a candidate change first checks the
status isn't `VERIFIED` and sets it to `IN_PROGRESS`. Then it uploads the file or moves it to Drive's
trash, and commits only if Google Drive succeeded. So no file ever changes under a `READY` or `VERIFIED` status.

## Where things live

The new columns go into the `recruit` and `onboarding_email_templates` definitions in the People App's
committed schema: `resources/people_app_table_update_v1.6.0.sql`, still unreleased, and
`people_app_creation.sql`. The template rows, each template's recruiter and its files are made in One WSO2's
Onboarding Emails page in Master Data, so they aren't set up outside the repo.

**`recruit`**, one row per ATS application, gains:

| Column | Type | Holds |
|:--|:--|:--|
| `personal_details` | `JSON NULL` | The online form, as last saved. |
| `documents_status` | `VARCHAR(12) NULL` | `IN_PROGRESS`, `READY` or `VERIFIED`, with a CHECK. `NULL` means nothing saved yet. |
| `documents_verified_by` | `VARCHAR(254) NULL` | The work email of whoever verified. |
| `documents_verified_on` | `TIMESTAMP(6) NULL` | When. |

A CHECK keeps `documents_verified_by` and `documents_verified_on` set exactly when the status is
`VERIFIED`. An undo clears them and is logged with who did it. Candidate actions create the row if
it's missing, as saving a draft does today.

**`onboarding_email_templates`** gains `recruiter VARCHAR(254) NULL`: the work email of the person
responsible for this country and employment type. If it's `NULL`, only admins can act on those new
joiners, and nobody extra is added to the cc.

**Files** go in the new joiner's own folder inside the Documents folder in Google Drive. The
folder is named by the application ID only, made on the first upload, and its link is saved in
`recruit.documents_folder`; until then the column is `NULL` and there are no files. Only the People
App reads or writes there, signed in as its own Google account; nobody opens the folder in Google
Drive. Replacing a file uploads the new one first, then moves the old one to Drive's trash; a delete
moves it to trash too, and for People Ops that is final.
The Careers app's old `applications/<id>/` folders are left alone.

## The Careers app

### The Documents step, on the application screen

The application screen (`/applications/:id`, `ApplicationDetails.tsx`) is where the documents
step lives. It replaces the switched-off 4-step form and its separate page.

`:id` is the ATS application ID, the People App's `candidateVacancyId`; the Careers backend already
uses it that way for interviews.

```
 ① Applied ─ ② Screening ─ ③ Interview ─ ④ Selected ─ ⑤ Offer ─ ⑥ Documents
 ┌ Congratulations! You've accepted our offer…  [Offer letter] [Onboarding email] ┐

 Onboarding documents                                          [In progress]
   Personal details
     Identity              Title*  First name*  Last name*  NIC/Passport*  Full name*
     Birth & nationality   Date of birth*  Gender*  Nationality*
     Contact               Personal phone  Resident number
     Address               Line 1  Line 2  City  State/province  Postal code  Country
                                                                        [Save]
   Documents
     Upload the documents your onboarding email lists.
     PDF, JPG, PNG, DOCX or XLSX · up to 10 MB each
     [Upload files]
     John Doe - NIC.pdf             1.2 MB   uploaded 20 Dec      [Delete]
     John Doe - Birth cert.jpg      0.8 MB   uploaded 20 Dec      [Delete]
                                                        [Mark as complete]
 Progress history …
```

**The stepper** gains a sixth step, **Documents**, after Offer, in `STAGES` (`applicationHelpers.ts`).

- **Once the offer is accepted,** Offer is ticked and Documents becomes the current step.
- **Once People Ops verify,** Documents is ticked too.
- **Rejected and expired offers** show as they do today.

**The section** sits in the screen's `#documents` anchor, below the Congratulations panel. It shows
only on an accepted offer.

**The onboarding email** can be read again in the Congratulations panel. "View onboarding email" sits
after "View offer letter" in the same row, once the email is sent, and works the same way: a dialog
titled "Your onboarding email" with the subject, then the email in the same locked-down frame. Under it,
one line names the files attached ("Attached to the email: …"), with no downloads. There's no PDF
button. To and cc are left out, since cc names People Ops staff. It's the email as it was sent, as the
People App stored it when sending, so a later change to the template doesn't show here. This is where
the candidate finds the list of what to upload if the email is lost, or went out without its Documents
button.

**On load,** the screen asks the Careers backend for the documents status. That's one extra call,
made only for accepted offers. The answer drives both the stepper and the section.

**Other ways in:**

- **The welcome dialog** shown right after accepting loses its "Submit documents" button. At that
  moment the step is never open. The dialog says instead that the documents step opens when People
  Ops email them.
- **The old `/applications/:id/documents` address** forwards to `/applications/:id#documents`.

**The fields** are the Personal step of One WSO2's Single onboarding wizard
(`PersonalInfoStep.tsx`) without its emergency contacts, with the same required fields and option
lists:

- titles: Mr, Mrs, Miss, Ms, Dr, Prof
- genders: Male, Female, Not Specified
- No emergency contacts. People Ops add them when they create the employee, or the employee adds them in One WSO2 after joining.

The validation rules follow `personalProblems` in One WSO2's `onboarding.ts`. On first open, the form
starts with the first and last name from the ATS. Personal email isn't asked; the ATS has it. The
Careers form's current extra sections (bank, dependants, education, GitHub and so on) are dropped.
Anything else a location needs goes in that location's spreadsheet, attached to the email.

**Files:**

- Each file keeps the name the candidate gives it.
- A name that already exists asks "Replace <name>?" first, then replaces the file.
- Picking several files uploads them one at a time. Each upload locks the new joiner's row, so
  parallel uploads would refuse each other.
- **While files upload,** each picked file shows as a line in the list:
  - The file being sent has a progress bar and its percentage. Once all of it is sent, it says
    "Saving…" until the backend has stored it.
  - The files queued after it say "Waiting".
  - A replacement shows its progress on the line of the file it replaces.
  - Upload files reads "Uploading…", and closing or reloading the page asks first.
- **When an upload fails,** the uploads stop there. That file's line says "Not uploaded" and why,
  and the files queued after it say "Not uploaded". Each of these lines has a button to clear it,
  and picking files again clears them all. A file refused before it's sent (type, size or count) is
  only named in the error message.
- **Mark as complete** stays off until the rules above are met.

**What the section shows:**

| Status | The section |
|:--|:--|
| `NOT_OPEN` | "Your documents step opens when People Ops send your onboarding email." No form. |
| `NOT_STARTED`, `IN_PROGRESS` | The form and files, editable. |
| `READY` | Still editable, with "Sent for review". Any change takes it back to In progress, until they mark it complete again. |
| `VERIFIED` | Read-only, with "People Ops have verified your documents". |

### The Careers backend

- **Its webapp's endpoints.** The existing `applications/{id}/documents` endpoints are replaced by:
  - `GET` the section's data, which the application screen reads for an accepted offer
  - `PUT …/personal-details`
  - `POST …/files`
  - `DELETE …/files/{name}`
  - `POST …/complete`
  - `GET applications/{id}/onboarding-email`, the email as sent, for "View onboarding email"
- **Checks first, then forwards.** Each one first checks, as today, that the application belongs to
  the signed-in email and its offer was accepted (`vacancy:isOfferAccepted`). Then it forwards the
  request to the People App with the signed-in email. It also rejects oversized uploads early
  (`exceeds`), but the People App's checks are the ones that count. An upload's JSON body goes on
  as it is: the Careers backend doesn't decode the base64.
- **Its People App client** uses client credentials: a token URL, client ID and secret, with a cached
  token. It works like the ATS client in `vacancy/client.bal`.
- **Removed:**
  - the `documents` module and its Azure settings
  - `GET documents/requirements`
  - `editableDays`
  - the `documentsEnabled` flag (backend) and the `DOCUMENTS_SUBMISSION_ENABLED` flag (webapp)
  - the `DocumentsNotOpen` route guard and the documents view. The People App's status decides what
    the section shows.
  - the old documents wording in the Congratulations panel ("Submit documents", "Edit submission",
    "You can make changes until …"), and the welcome dialog's "Submit documents" button

## The People App backend

### The Careers app's access

- **The gate.** `JwtInterceptor` gets a client-credentials branch, as the ATS's has
  (`apps/ats/backend/modules/authorization/authorization.bal`, digiops-hr).
- **The client ID.** If a token's `client_id` equals the new `careersAppClientId` setting, the caller
  gets a careers role. Any other client ID is refused.
- **What the careers role reaches.** Only paths starting `careers/`. An employee sign-in on a
  `careers/` path is refused.

### The `careers` endpoints

The Careers backend sends the candidate's signed-in email in an `x-candidate-email` header.

The header already gets through Choreo: the Careers backend sends it to the ATS for the offer letter.

Every endpoint first checks that the email matches the candidate's email in the ATS for that
application (`candidate_personal_email`). That's the address the Careers app finds applications by,
and the one the onboarding email goes to. The People App already reads the ATS. If the email
doesn't match, it returns `404`, so it gives nothing away.

| Endpoint | Does |
|:--|:--|
| `GET careers/new-joiners/{cvId}/documents` | `{status, personalDetails, documents: [{name, file: {name, size, uploadedOn} \| null}]}`. For `NOT_OPEN`, only the status. |
| `PUT careers/new-joiners/{cvId}/documents/personal-details` | Saves the form; required fields may be empty until complete. |
| `POST careers/new-joiners/{cvId}/documents/files` | One file for one listed document, as JSON `{document, name, content}` with the content in base64. If the document has a file, `409` unless `?replace=true`. |
| `DELETE careers/new-joiners/{cvId}/documents/files/{name}` | Deletes one file. |
| `POST careers/new-joiners/{cvId}/documents/complete` | Marks it complete, or explains what's missing. |
| `GET careers/new-joiners/{cvId}/onboarding-email` | The email as sent: `{subject, body, attachments: [name]}`, without to or cc. `404` until it is `SENT`. |

**Writes need the email sent.** Every write needs the onboarding email to be `SENT` (`404` "not open"
otherwise), and follows the status table.

**File checks:**

- Allowed types are PDF, JPEG, PNG, DOCX and XLSX, recognised by the file's first bytes. DOCX and XLSX
  are ZIP files, so they also need the matching extension.
- Up to 10 MB a file, and one file for each listed document. The request limit is the base64 of 10 MB plus
  64 KB for the name and the JSON (14,046,552 bytes).
- File names are checked: no folders, no control characters, and a length limit. So a name can't
  reach outside the candidate's folder.

**An upload is base64 text in JSON, not a multipart file.** Cloudflare in front of `apis.wso2.com`
challenges a request body carrying raw binary (a `403` bot challenge that neither a browser nor a
backend can pass), as the Leave App found with its sick notes. Base64 text in JSON passes. The
per-file limit stays 10 MB, and the request is a third bigger than the file.

**Before building, confirm the gateway allows it.** Choreo's request size limit must let the
request for a 10 MB file (about 14 MB of base64) through both gateways (Careers, then the People
App). If it doesn't, the per-file limit drops to what fits.

### The employee endpoints

**Who can act on a new joiner:**

- an admin, on anyone
- a member of the new recruitment role, on new joiners whose template's `recruiter` is their own
  email (case-insensitive)

This applies to the list, the single new joiner, the four onboarding email endpoints and the documents endpoints
below.
Single, Bulk and everything else stay admin-only.

**The list:**

- `GET new-joiners` gains `documentsStatus` on each row, `null` until the email is sent.
- It gains `mine=true`, which keeps only new joiners whose template's recruiter is the caller.
- For a recruitment member who isn't an admin, the list is always filtered that way.
- `GET new-joiners/{cvId}` is one new joiner as a row of the list, whatever their start date, for a link to their
  documents. It answers 403 to anyone but an admin or the joiner's recruiter, and 404 when the application isn't a
  new joiner.

**The documents endpoints:**

| Endpoint | Does |
|:--|:--|
| `GET new-joiners/{cvId}/documents` | The status, personal details, files, `verifiedBy`, `verifiedOn` and the template's `recruiter`. Times are UTC. |
| `GET new-joiners/{cvId}/documents/files/{name}` | Streams the file, with its checked content type, `nosniff`, and `Content-Disposition: attachment` for DOCX and XLSX. |
| `POST new-joiners/{cvId}/documents/verification` | Mark as verified (`READY` only). |
| `DELETE new-joiners/{cvId}/documents/verification` | Undo verification (`VERIFIED` only). |

### The recruitment role

- `AppRoles` gains `RECRUITMENT_ROLE`: an Asgardeo group set in each environment's settings, like
  `ADMIN_ROLE`.
- `/user-info` returns a new `RECRUITMENT_PRIVILEGE` for its members.

### The onboarding email

- **The link.** A `<!-- [DOCUMENTS_LINK] -->` placeholder is replaced with
  `<careersAppUrl>/applications/<candidateVacancyId>#documents`, where `careersAppUrl` is a new
  `[people.onboarding]` setting. People Ops add a button with that link, and the "sign in with this
  address" line, to each template.
- **The cc.** The template's recruiter is added to the cc the email starts with, without duplicates.
  People Ops can still remove them in the dialog.

## One WSO2

- **The recruitment capability.** A new `recruitment` capability, from `RECRUITMENT_PRIVILEGE`.
- **Who sees the page.** New Joiners is shown to `admin` or `recruitment`: the rail item and
  `PeopleOpsShell` both change. Single and Bulk stay admin-only.
- **The list:**
  - a **Documents** column with the status chip, plus an eye button ("Open documents for …") once the email is sent
  - for admins, a **Mine only** switch, off by default
  - recruiters always see only their own new joiners, with no switch
- **The Documents dialog:**
  - the new joiner's name, position and recruiter
  - the personal details, read-only, grouped as in the Single wizard
  - each file with its size and upload date. PDFs and images open in the dialog; DOCX and XLSX
    download.
  - **Mark as verified** when the status is `READY`
  - **Undo verification** when it's `VERIFIED`
  - "Verified by … on …"
  - Files are fetched through the People App with the user's sign-in, never by a Google Drive link.
- **The Documents dialog's address.** The dialog is a child route of New Joiners:
  `/people-ops/onboarding/new-joiners/{cvId}/documents`. The recruiter's email links to it.
  - The eye button opens it. Close and the browser's Back both return to the list, with its dates and search as
    they were.
  - Opened by its address, the dialog uses the joiner's row when the loaded list has it. Otherwise it asks for
    `GET new-joiners/{cvId}` once the list is in, so the page's dates and "Mine only" never keep it shut. Close
    goes to the list.
  - When the People App refuses (not an admin or the joiner's recruiter) or the application isn't a new joiner, a
    notice above the list gives its reason. An address whose `{cvId}` isn't a number says "That link doesn't name a
    new joiner."

## Access at a glance

| Who | Sees | Can |
|:--|:--|:--|
| Candidate (Careers app) | their own application's page | edit until verified, mark complete |
| Recruitment member | New Joiners for templates where they are the recruiter | send the email, verify, undo |
| People Ops admin | every new joiner | everything above, and create employees (later step) |
| Careers app (client credentials) | only `careers/` endpoints | act for the candidate it names |

### The recruiter's email

When a candidate's **Mark as complete** makes their documents `READY`, the People App emails the recruiter their
template names.

- **When:** only the request that moves the status to `READY`, after it commits. A repeat press while already
  `READY` sends nothing. A candidate who changes something goes back to `IN_PROGRESS`, and marking complete again
  sends it again.
- **To:** the template's `recruiter`, alone, with no cc. A template with no recruiter sends nothing, and the People
  App logs a warning. Debug mode applies, as for every People App email.
- **From:** `[people.onboarding] onboardingEmailFrom`.
- **Subject:** `Documents ready to verify – Jane Doe (Software Engineer)`.
- **Body:** in the Choreo Labs email design the onboarding emails use: the logo bar, a navy "Ready to verify"
  header, a white card and a slim footer, with the same dark-mode handling. The card gives the joiner's name,
  position, employment type, offer country ("Sri Lanka (LK)"), start date ("12 Jan 2027") and "2 of 2 documents
  uploaded". Then a **Review documents** button to that joiner's Documents dialog on New Joiners,
  `<newJoinersUrl>/{cvId}/documents`. When `[people.onboarding] newJoinersUrl` is empty, the email says "Open
  People Ops ▸ Onboarding ▸ New Joiners in One App to review and verify them." instead. No personal details and
  no files.
- **Best-effort:** the documents are already saved as ready, so a failed email is only logged. It's sent in the
  background, so the candidate's answer doesn't wait for it, and the candidate never sees an error because of it.

## Release

**Settings, before each component is promoted:**

- **People App:**
  - `careersAppClientId`
  - `[people.onboarding] careersAppUrl`
  - optional: `[people.onboarding] newJoinersUrl`, the One App's New Joiners page, for the recruiter's email's
    Review documents link
  - the Google Drive settings: `[people.drive.driveConfig]` and `[people.onboarding]
    documentsDriveId` (see [new-joiners-file-storage.md](new-joiners-file-storage.md))
  - `RECRUITMENT_ROLE` in `authorizedRoles`
- **Careers backend:** the People App connection (base URL, token URL, client ID and secret). Its
  old documents Azure settings are removed.
- **Choreo:** the Careers backend connected to the People App backend's API in each environment.
- **Asgardeo:** the recruitment group.

**Data:**

- the new `recruit` and `onboarding_email_templates` columns
- each template's `recruiter` set
- each template given the documents button, **only after** the People App backend that fills
  `[DOCUMENTS_LINK]` is promoted. A placeholder the backend can't fill makes Send fail.

**People Ops** take the profile fields out of the Sri Lanka spreadsheet.

**Versions:**

- People App stays 1.6.0 and One WSO2 stays 0.3.4; both were already bumped on these branches.
- The Careers app goes from 2.0.1 to **2.1.0**, in its webapp `package.json` and backend
  `Ballerina.toml`.

## Build order

1. **The recruiter, the role and the email:**
   - the `recruiter` column
   - `RECRUITMENT_ROLE` and its privilege
   - recruiter-or-admin access on the list and the email endpoints
   - the `[DOCUMENTS_LINK]` placeholder and the recruiter in the cc
   - One WSO2's `recruitment` capability, the page access and **Mine only**
2. **The Careers page:**
   - the People App's client-credentials branch, the `careers` endpoints, the documents folders in
     Google Drive and the `recruit` columns
   - the Careers backend's People App client and new endpoints
   - the sixth Documents step and its section on the application screen, and the welcome dialog
     change
   - removing the old documents step
3. **Verification:**
   - the People App's documents, file and verification endpoints, and `documentsStatus` on the list
   - One WSO2's Documents column and dialog

## Approaches considered

**How the Careers app and the People App work together**

- **Picked: the Careers backend calls the People App with client credentials**, the way it calls the
  ATS. There's one record of files and status, and the People App's existing gate pattern extends to
  it.
- **Rejected: no connection, with both apps using the candidate's folder and marker files for each
  status.** It needs no new credentials, but the status would be passed back and forth through
  files.
- **Rejected: the Careers webapp calls the People App with the candidate's own sign-in.** Candidates
  would have to pass the employee gate.

**Who writes the files**

- **Picked: the People App**, with the Careers backend passing uploads through. With one writer, a
  file change and its status change happen together, and the file checks live in one place.
- **Rejected: the Careers backend writes to its own container**, then tells the People App each time.
  It reuses existing code, but two writers can disagree.

**What People Ops verify**

- **Picked: one Mark as verified per new joiner.** With free uploads there's no list for per-file
  ticks to complete, so the decision that matters is about the whole set. Per-file ticks can come
  later.
- **Rejected: a needs-changes loop in the app.** Fixes are agreed offline.

**Where the candidate does it**

- **Picked: a sixth Documents step on the application screen**, with the form and files on that
  screen. Candidates have one screen for their whole journey, and the stepper shows where they are.
  It costs one extra call per visit to an accepted offer.
- **Rejected: a separate page**, with a button on the Congratulations panel. It needs no extra call,
  but it's one more place to find.

**Which documents a candidate uploads**

- **Picked: the email lists them and any file goes.**
- **Rejected: a document list per template in the app.** It's more setup, and the lists differ by
  location.

## Left to the builder

- Module and file names, JSON field names, and the next free privilege number.
- The file name length limit, and exact wording on both pages.
- Whether the Careers backend shares one token cache between its ATS and People App clients.
- The dialogs' layout within the rules above.
- Tests, following each repo's patterns.

## Calls made in writing this design (to check)

- The candidate's email goes to the People App in an `x-candidate-email` header, not the URL.
- A page that isn't open yet gets `200` with `NOT_OPEN`, not a `404`. A wrong email gets `404`.
- **Mine only** is off by default for admins.
- New Joiners gets no Recruiter column; the recruiter shows in the Documents dialog.
- The recruiter is added to the cc the email starts with, and can be removed in the dialog.
- Send doesn't check that a template contains `[DOCUMENTS_LINK]`.
- A template with no recruiter can be handled only by admins.
- Undo verification goes back to In progress, not Ready to verify.
- The Careers app's old `applications/<id>/` folders are left as they are.
- The sixth step is labelled "Documents", and the old `/documents` address forwards to
  `#documents` on the application screen.
- If the documents status can't be read, the Documents section shows a retry, as the old panel did.
  The rest of the application screen still works.
- The Careers app goes to 2.1.0 (minor), as the Documents step is a new capability.
- Several picked files upload one at a time.
- The form starts with the first and last name from the ATS.
- An undo is recorded in the app log and `updated_by`, not in a separate audit table.
- A candidate change sets the status to In progress before touching the file.
