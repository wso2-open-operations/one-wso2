# New Joiners: onboarding email templates — design

**Status:** built on `feat/new-joiners`. Builds on [new-joiners.md](new-joiners.md) (the onboarding
email) and [new-joiners-documents.md](new-joiners-documents.md) (the documents button). Everything
here goes on `feat/new-joiners` in the people-ops-suite and one-wso2 repos.

File storage moved to Google Drive: see [new-joiners-file-storage.md](new-joiners-file-storage.md), which replaces what this spec says about Azure.

Each template also lists the documents a new joiner must upload: see [new-joiners-required-documents.md](new-joiners-required-documents.md), which wins where the two differ.

People Ops admins get a Master Data page in One WSO2 for the onboarding email templates: one per
country and employment type, each with its subject, body, Cc, recruiter and attached files. Today,
adding or changing any of that needs a developer.

## Why

- **Templates are set up by hand.** Each row of `onboarding_email_templates` is inserted on each
  environment from SQL kept outside the repo. Nothing in the People App or One WSO2 can add, change or
  delete one.
- **Attached files are set up by hand too.** The forms each email attaches lived in the template's
  folder in the `onboarding-templates` Azure container, which the People App could only read and
  list. They now live in Google Drive.
- **What breaks.** When the ATS starts hiring in a new country, or uses a new employment type, those
  new joiners show "There's no onboarding email for BR Internship offers yet." People Ops can't fix it
  themselves. They also can't reword an email, change who's copied, swap a form, or set a recruiter
  without a developer.

## Goals, non-goals, anti-goals

**Goals**

- Admins can create, edit and delete templates, and upload, replace and delete their files, from
  People Ops ▸ Master Data in One WSO2.
- The page shows which country and employment type pairs current new joiners need but no template
  covers.
- A new country or employment type needs no developer and no SQL.
- No template HTML goes into the public people-ops-suite repo.

**Non-goals**

- Managing hiring locations (`companies_allowed_locations`). Their country codes feed the country
  drop-down, but adding or editing locations is separate work.
- A country the ATS makes offers in that isn't an active hiring location yet. The drop-down lists
  active locations only. People Ops will handle new countries separately, later.
- A structured list of the documents a candidate must upload. That list stays as text in the email
  body, and editing the template is how People Ops change it.
- Recruiters editing templates. They keep their rights on their own new joiners' emails.
- Version history. A template shows who last changed it and when.
- Changing a template's country or employment type after it's created. Delete it and create it again.
- A built-in starter template. A new template starts as a copy of an existing one or as pasted HTML.

**Anti-goals** (failures even if everything else works)

- A template change alters an email that was already sent.
- One admin's save silently overwrites another admin's edit.
- Template rows or HTML get committed to people-ops-suite. That repo is public, and the HTML reuses
  the private ATS repo's email layout.
- The People App attaches, writes or deletes a file outside the template's own folder.

## What admins do

1. **Open People Ops ▸ Master Data ▸ Onboarding Emails.** A "Waiting on a template" panel sits above the
   list of templates.
2. **Create a template.** Use "New template", or "Create" on a missing pair. Pick the country and the
   employment type, then start from "Copy from…" or "Paste HTML". The editor opens.
3. **Edit it.** Change the subject, the body, the Cc and the recruiter, then Save. Upload, replace or
   delete its files.
4. **Delete it**, behind a confirmation that names its files.

## The page

### Missing templates (the "Waiting on a template" panel)

- **The pairs.** Each country and employment type pair that new joiners need, from the New Joiners
  list's default view (start date from 30 days ago, onward), with no template covering it. Joiners
  whose onboarding email is already sent don't count; joiners with a saved draft do. The sent status
  comes from the `recruit` table, merged in code the same way the New Joiners list does it.
- **Each row.** For example, "BR · Internship — 1 new joiner waiting", with a **Create** button. The
  button opens New template with the pair filled in.
- **A country with no hiring location.** If the pair's country isn't an active hiring location, the
  row still shows, but Create is disabled with "PL isn't a hiring location in the People App yet."
- **Joiners the ATS can't place.** Joiners whose offer has no country, or whose requisition has no
  employment type, can never match a template. A line under the panel counts them, e.g. "2 new joiners
  have no country or employment type in the ATS", so People Ops know to fix those in the ATS.
- **When nothing's missing,** the panel says "Every new joiner has an onboarding email template."

### The list

- **Columns:** Country, Employment type, Subject, Recruiter (blank shows "—"), Files (a count), and
  Updated (the date on the viewer's own clock, and the name).
- **Order:** by country, then employment type.
- **Clicking a row** opens its editor.

### New template

A dialog with:

- **Country:** a drop-down of the countries of active hiring locations, i.e. the distinct, non-empty
  `companies_allowed_locations.country_code` of active rows, each shown with its location's name
  (`allowed_location`) as "Sri Lanka (LK)" and sorted by name. A code with several active rows
  (India under two companies) appears once. A location named by its code (US, UK, UAE) shows the
  code alone. The Onboarding Emails pages show a country the same way everywhere: the list, the
  waiting pairs, the dialog and the template's title.
- **Employment type:** a drop-down of the employment types the ATS's requisitions actually use (the
  distinct, non-empty `hris_job_requisition.jr_employment_type`), read live. A type appears once any
  requisition uses it.
- **Pairs already taken.** A pair that already has a template can't be picked. The dialog points to
  its editor instead.
- **Start from:**
  - **Copy from…** lists the existing templates, offered only when there is one. It copies the
    subject, body and Cc. It doesn't copy the recruiter or the files, because those belong to one
    country and type.
  - **Paste HTML** opens the editor's HTML view, empty.

The template is created on its first Save in the editor. Until then nothing is stored, so files can
only be added after that first Save.

### The editor

A page at `/people-ops/master-data/onboarding-emails/:id` (and `/new`):

- **Subject:** a text field with an **Insert** menu for the placeholders.
- **Body,** in three views:
  - **Visual.** The in-place editor the send dialog uses (`OnboardingEmailBodyEditor`). Text is
    editable in place. Each placeholder shows as a labelled chip that can't be typed into, and the
    Insert menu adds one at the caret.
  - **Edit HTML.** The raw HTML in a code box, with a live preview beside it. Pasting a full template
    goes here.
  - **Preview.** The People App fills the placeholders with sample data, the same way it does for a
    real email, so what's shown is what would be sent.
- **Cc:** email addresses as chips, the same input as the send dialog. Each one must be a valid email
  address. Outside addresses, such as offers@choreolabs.com, are allowed. Duplicates, in any case, are
  dropped. The recruiter may be in the Cc too; sending already copies each address once.
- **Recruiter:** People Ops' `EmployeeEmailPicker`, which searches employees and can be cleared. With
  no recruiter, only admins handle those new joiners. The backend checks only that it's a valid email
  address; the picker is what makes it an employee.
- **Files:** the template's files with their size and upload date, each with View and Delete, plus
  **Upload files**. The section shows once the template exists.
- **Updated:** "Updated 20 Dec 2026 by jane@example.com".
- **Save** and **Cancel**. Reloading the page, closing the tab and Cancel ask first when there are unsaved
  changes. Sidebar links and the browser's Back don't, because the app's router has no blocker; this
  matches the rest of One WSO2.

**Placeholders.** Each is an HTML comment in the template.

| Insert menu label | Placeholder | Filled with |
|:--|:--|:--|
| First name | `<!-- [FIRST_NAME] -->` | the new joiner's first name, from the ATS |
| Last name | `<!-- [LAST_NAME] -->` | their last name, from the ATS |
| Year | `<!-- [YEAR] -->` | the current year |
| Documents button | a link whose `href` is `<!-- [DOCUMENTS_LINK] -->` | the Careers documents step for that application |
| Required documents | `<!-- [REQUIRED_DOCUMENTS] -->` | the template's list of required documents, as bullets (body only) |

- **Where they work.** The subject's Insert menu offers First name, Last name and Year, and the body's
  offers all five. Saving accepts any of the five in either, the same as sending does.
- **The Documents button** is inserted as a ready-made button: a styled link with the text "Upload
  your documents". The Visual view shows it as a button and keeps its link as the placeholder.

**Save checks** (the People App checks the same on every save):

- **Subject:** not empty, one line, at most 255 characters.
- **Body:** not empty, at most 1 MB, and no placeholder other than the five above.
- **Missing Documents button.** If the body has no `[DOCUMENTS_LINK]` placeholder anywhere, Save asks "This email has no
  Documents button, so new joiners won't get a link to upload their documents. Save anyway?" It
  doesn't block.
- **Edited by someone else.** If the template changed since it was opened, Save refuses with "Someone
  else changed this template. Reload to see their version." Nothing is overwritten.

### Files

- **Types:** PDF, JPG, PNG, DOCX or XLSX, checked by content and extension, the same rule as candidate
  uploads (`documents:fileTypeOf`).
- **Size:** up to 10 MB each, and 20 MB in total per template, so the email stays under mail servers'
  limits.
- **Same name.** Uploading a name that's already there asks "Replace <name>?" first. Replacing
  uploads the new file first, then moves every older file of that name to Drive's trash.
- **Names** follow the candidate-upload rules (`documents:documentNameProblem`).
- **Uploads go one at a time,** as base64 JSON `{name, content}`, the same as candidate uploads. That
  gets past Cloudflare in front of `apis.wso2.com`.
- **Upload progress,** as in the Careers app. Every picked file gets a row saying "Waiting". The one
  being sent shows a filling bar and its percentage, then a moving bar and "Saving…" while the People
  App puts it in Drive. A replacement shows on the file it replaces. A file that fails its checks, or
  whose replacement is cancelled, leaves the rows and its reason shows at once. The button reads
  "Uploading 2 of 3…", or "Uploading…" for one file.
- **Everything in the folder shows.** The Files section lists every file in the template's Drive
  folder, so nothing is attached unseen. Only the People App puts files there.
- **No version on files.** A file change doesn't change the template's version, so an upload never
  makes someone's open edit stale. If two admins change the same file, the last one wins.

### Deleting a template

- **The confirmation:** "Delete the BR · Internship onboarding email and its 2 files? New joiners
  without an email sent yet will show no onboarding email until a new one is created." It lists the
  files.
- **Order.** The version check comes first, so a stale delete gets `409` before any file is touched.
  Then the template's Drive folder goes to trash, then the row. Moving the folder to trash is safe to
  repeat, so a failure part-way leaves the template in place to retry.

## What a change does to new joiners

- **Sent emails** never change.
- **Saved drafts** keep their subject, body and Cc until "Reset to template".
- **Unsaved emails.** Joiners with nothing saved see the new template straight away.
- **Files** are read from the template's folder each time the email is built, so a file change
  reaches every unsent email, drafts included.
- **New templates.** A new template, or a deleted one, changes which joiners have an onboarding email
  on their next load.
- **Recruiters.** A recruiter change moves those joiners to the new recruiter at once. Drafts keep the
  Cc they were saved with.

## The People App backend

### Endpoints

All of these are admin only, with the inline `ADMIN_ROLE` check each Master Data resource uses. A
template's version travels as `version` (an opaque string): PATCH sends it in the body and DELETE as
`?version=…`, and a stale one gets `409`. `updatedOn` is only the display value: to the second, in UTC.

| Method and path | Does |
|:--|:--|
| `GET onboarding-email-templates` | The list: id, country, type, subject, recruiter, Cc, file count, updated by and on |
| `GET onboarding-email-templates/choices` | The hiring countries (`{code, name}`, sorted by name), the employment types, the missing pairs with counts, and the count of joiners the ATS can't place |
| `GET onboarding-email-templates/[id]` | One template with its HTML, files, `updatedOn` and `version` |
| `POST onboarding-email-templates` | Create. `409` if the pair exists; `400` with the problem if a check fails |
| `PATCH onboarding-email-templates/[id]` | Save subject, body, Cc and recruiter, with `version`. `409` if stale, `404` if gone |
| `DELETE onboarding-email-templates/[id]?version=…` | Move the template's folder to Drive's trash, then delete the row |
| `POST onboarding-email-templates/preview` | Fill a subject and body with sample data. `400` naming any unknown placeholder |
| `GET onboarding-email-templates/[id]/files/[name]` | Download one file |
| `PUT onboarding-email-templates/[id]/files` | Upload `{name, content}` as base64 JSON. An existing name needs `?replace=true`, otherwise `409` |
| `DELETE onboarding-email-templates/[id]/files/[name]` | Delete one file |

- **Errors** follow the Master Data endpoints: `400` with the first problem as `message`, `404`, `409`,
  `500` with a general message. Logs carry no email bodies.
- **Sample data.** Preview fills First name "Jane", Last name "Doe", the current year, and a Documents
  link to application `0`. It uses the same filler as sending (`onboarding:composeEmail`), so a
  placeholder that works in Preview works when sending.
- **No Careers URL.** Where `careersAppUrl` isn't set, Preview uses `https://careers.example.com` for
  the Documents link, so Preview still works. Saving never depends on it; sending still refuses a
  Documents button it can't fill, as today.

### Data

- **One new column**, `required_documents` (see [new-joiners-required-documents.md](new-joiners-required-documents.md)).
  Otherwise `onboarding_email_templates` already has every field the page edits, plus
  `created_by/on` and `updated_by/on`, set from the admin's token.
- **The folder.** A template's Google Drive folder, named `<country_code> - <employment_type>` in the
  Templates folder, is made by the People App when the template gets its first file. Its link
  is saved in `document_link`, which is `NULL` until then, without moving the template's version. It
  is never shown or edited.
- **Matching** stays as it is: the template query compares country and type with `=`.
- **The version** is `updated_on` to the microsecond (`%Y-%m-%d %H:%i:%s.%f`), handed to the webapp as
  an opaque string. A seconds-only value would miss two saves in the same second.
- **Stale saves.** `UPDATE … WHERE id = ? AND updated_on = ?`. No row changed means stale, or gone if
  the id no longer exists.
- **Where the choices come from.** Countries and their names come from People App data. Employment types and the
  missing pairs come from the ATS, through the `ats` module's read-only user. Its existing grant on
  `hris_job_requisition` covers them.

### Google Drive

- **The `drive` module** lists, reads, uploads and trashes the template's files, and makes its
  folder. See [new-joiners-file-storage.md](new-joiners-file-storage.md) for the folders, the
  Google account and the behaviour.

## One WSO2

- **Navigation.** Master Data gets an **Onboarding Emails** item after the existing ones. Its routes
  sit under `/people-ops/master-data/onboarding-emails`, with `access="admin"` like the rest of Master
  Data.
- **Data.** A `useOnboardingEmailTemplates` hook family in `features/people-ops/api`, with TanStack
  Query, like `useOnboardingEmail`. Saving or deleting a template refreshes the template list and the
  New Joiners list, because whether a joiner has a template can change.
- **Reused pieces:** `OnboardingEmailBodyEditor` (extended with placeholder chips and the Insert menu),
  the send dialog's `CcField` (today local to `OnboardingEmailDialog.tsx`, moved out to be shared),
  `EmployeeEmailPicker`, and the Documents dialog's PDF/image viewer.

## Access at a glance

| Who | Onboarding Emails page | Templates and files |
|:--|:--|:--|
| People Ops admin | Yes | Create, edit, delete |
| Recruiter | No | None (unchanged rights on their joiners' emails) |
| Other employees | No | None |

## Release

**Choreo, before the People App is promoted:**

- The Google Drive settings: `[people.drive.driveConfig]` (the system account's client and refresh
  token) and `[people.onboarding] templatesDriveId`. See
  [new-joiners-file-storage.md](new-joiners-file-storage.md).

**Data:** v1.6.0 carries the `document_link` change; staging gets a one-off patch (see
[new-joiners-file-storage.md](new-joiners-file-storage.md)). After this, new templates and files are
made in the page, not by SQL.

**Versions:** People App 1.6.0, One WSO2 0.3.4. Both were already bumped on these branches, so this
ships in the same PR with no new bump.

## Build order

1. **People App:**
   - the `drive` module
   - the template queries (create, update with the version check, delete, choices, missing pairs)
   - the endpoints
2. **One WSO2:**
   - the list page with the missing panel
   - the New template dialog
   - the editor: the three body views, Cc, recruiter, save checks
   - the files section
   - delete
3. **Spec status and the browser check**, against the local stack.

## Approaches considered

**Where templates are managed**

- **Picked: a Master Data page in One WSO2,** next to the other People Ops reference data, for admins.
- **Rejected: an Onboarding tab next to New Joiners.** Templates are set up once and rarely changed,
  like other Master Data.
- **Rejected: keep SQL, and give People Ops a script.** It still needs database access on each
  environment.

**How the body is edited**

- **Picked: Visual plus Edit HTML,** with Preview. The visual editor keeps the branded layout safe for
  wording changes, and Edit HTML covers new rows, links and pasted templates.
- **Rejected: Visual only.** Admins couldn't add a link or a row, or paste a template.
- **Rejected: HTML only.** Every wording change would mean editing raw HTML.
- **Rejected: a rich-text library (Quill).** The send dialog's design already turned it down, because
  it flattens the template's tables, images and inline styles.

**How a new template starts**

- **Picked: copy an existing template, or paste HTML.** No template HTML has to live in the public
  repo.
- **Rejected: a built-in starter.** It would put a template in the repo, and admins would still
  replace it with the branded one.

**Picking country and employment type**

- **Picked: drop-downs from the hiring locations' ATS codes and the ATS's own requisition types,**
  fixed once created. A typo can't create a template that matches nobody.
- **Rejected: free text.** One wrong letter and the template silently never matches.

## Left to the builder

- The look of the Missing panel, the list and the editor, following the Master Data pages.
- The Documents button's exact markup and inline style. It should be a plain, email-safe link styled
  as a button.
- Whether the list's file counts come from one Drive query or one listing per template.
- The code box for Edit HTML: a plain monospace text area is enough.

## Calls made in writing this design (to check)

- **What "Copy from…" brings.** It copies the subject, body and Cc, not the recruiter or the files.
- **When a template is created.** Only on its first Save, so files can be added only after that.
- **Which joiners count as missing.** The New Joiners list's default window (start date from 30 days
  ago), leaving out joiners whose email is sent. Joiners with no country or employment type in the ATS
  are counted separately.
- **Size limits.** The body is capped at 1 MB. Files are capped at 20 MB in total per template.
- **The missing-Documents-button warning** asks and doesn't block.
- **Deleting a template moves its Drive folder to trash first, then deletes the row.**
- **Recruiter changes** move joiners at once. Drafts keep their saved Cc.
- **One storage key** gets write and delete, rather than adding a second key for the same container.
  (Superseded: files now live in Google Drive, under one Google account for both folders.)
- **Preview without a Careers URL** fills the Documents link with `https://careers.example.com`.
- **Placeholders.** The subject's Insert menu leaves out the Documents button, but Saving accepts all
  four placeholders anywhere, because sending does. The Documents button is detected by its placeholder.
- **Versions.** The version is `updated_on` to the microsecond. File changes don't change it, and the
  last write to a file wins.
- **Delete order.** The version check runs first, then the folder goes to trash, then the row.
- **Folder names.** A template's Drive folder is named `<country> - <type>`. The app finds it by its
  saved link, so the name is only for people browsing the drive. The Files section shows everything
  in the folder.
- **Missing pairs** count joiners with a draft, and leave out only those already sent.
- **A missing pair whose country has no hiring location** shows with Create disabled and the reason.
- **Recruiter and Cc.** The backend checks the recruiter is a valid email only. Cc drops duplicates and
  may include the recruiter.
