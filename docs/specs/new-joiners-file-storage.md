# New Joiners: file storage in Google Drive

Builds on `new-joiners-email-templates.md` and `new-joiners-documents.md`. It replaces what those
specs say about Azure Blob storage. Everything else in them stands.

## Intent

The onboarding email's template files and the documents candidates upload move from Azure Blob
containers to Google Drive. The Azure containers were never set up, and People Ops already work in
Google Drive.

## Goals

- Template files and candidate documents are kept in Google Drive. Every Azure setting and all
  Azure code are removed, with no fallback.
- Files stay private:
  - Only the People App backend reads or writes them through the apps.
  - A browser never gets a Drive link or a token.
- One WSO2 and the Careers app work exactly as they do today, with no screen changes.

## Non-goals

- No "Open in Drive" links in any app.
- No clean-up of candidate folders after onboarding.
- No moving of files from Azure, because none were ever stored there.

## Where files live

- **Two Shared Drives**, so access to candidate documents can be kept narrow:
  - **Onboarding Templates:** the system account and People Ops admins.
  - **Onboarding Documents:** the system account and a small People Ops group. These hold IDs,
    passports and bank details.
- **Environments:** each one's configuration names its own pair of drives.
- **The system account** is a non-personal Google account:
  - It is a Content manager on both drives. It can add files and move them to trash, but it can't
    delete them for good or change members.
  - It signs in with an OAuth client ID, a client secret and a refresh token, using the full Drive
    scope (`https://www.googleapis.com/auth/drive`).
  - The full scope is needed because the app reads files people add in Drive themselves. It reaches
    only the drives the account is a member of, plus the account's own files.

## Folders and links

- **Template folders:**
  - Each template has its own folder in the Templates drive, named `<country> - <employment type>`,
    e.g. `LK - Permanent`.
  - The folder is made when the template gets its first file.
  - Its link is saved in `onboarding_email_templates.document_link`, as
    `https://drive.google.com/drive/folders/<id>`.
  - `document_link` is empty (NULL) until then.
  - Saving the link doesn't change the template's version, so an admin with the template open can
    still save it.
- **Candidate folders:**
  - Each candidate has a folder in the Documents drive, named by their candidate vacancy ID only.
    No personal details go in folder names.
  - It is made on their first upload, and its link is saved in a new
    `recruit.documents_folder` column.
- **Finding files:** the backend never searches by name. It opens the folder by its saved link
  and lists what is directly inside it.

## Behaviour

- **What a folder shows:** the apps show whatever is directly in the folder, including files people
  add in Drive themselves.
  - Google Docs, Sheets, Slides and Drawings are shown and sent as PDFs. Their name gets `.pdf`
    added, e.g. `Joining guide` becomes `Joining guide.pdf`. Drive gives no size for them, so
    they count as 0 bytes.
  - Folders, shortcuts and other Google formats, such as Forms, are left out.
- **Names:** file names follow the existing upload rules (no slashes, no control characters, not `.`
  or `..`, and at most 200 characters).
  - Drive allows two files with the same name. When that happens, reading a name gives the most
    recently changed one, and deleting a name trashes all of them.
- **Replacing:** the new file is uploaded first. Only then are the older files with that name
  moved to trash, so a failed upload never loses the old file.
- **Deleting:** removing a file, or a whole template, moves it to Drive's trash. A drive manager
  can restore it for 30 days. A file that's already gone counts as deleted.
- **Uploads:** candidate files are up to 10 MB, and a template's files up to 20 MB in total.
  - Drive's single-request upload stops at 5 MB, so uploads use Drive's resumable upload.
  - The first request carries the name and the folder, so a file never lands anywhere else first.
- **Unconfigured:** with no Drive settings, the People App still starts. Only the file calls fail,
  with "Google Drive is not configured".

## People App changes

- **A new `drive` module** is a plain Google Drive client that knows nothing about onboarding. It:
  - makes a folder
  - lists a folder
  - reads a file, exporting Google formats as PDF
  - uploads a file
  - moves a file or folder to trash
  - converts between a folder link and its ID

  It calls the Drive v3 REST API directly. It doesn't use `ballerinax/googleapis.drive`, because
  that library's upload first lands the file, unnamed, in the account's own My Drive, and its name
  search matches any name that contains the text, across every drive.
- **Where the onboarding rules live:** which drive to use, folder names, saving links and name
  checks stay in the People App's onboarding code.
- **Removed:** the `storage` module goes. Its file-name check moves to the `documents` module.
- **Settings:**

  | Setting | Holds |
  |:--|:--|
  | `[people.drive.driveConfig]` | `clientId`, `clientSecret`, `refreshToken` |
  | `[people.onboarding]` | `templatesDriveId`, `documentsDriveId`, next to `careersAppUrl` |

## Database

- **`onboarding_email_templates.document_link`:**
  - It becomes `VARCHAR(500) NULL`.
  - Its check becomes "NULL, or a link starting with `https://drive.google.com/drive/folders/`".
- **`recruit.documents_folder`:**
  - A new `VARCHAR(500) NULL` column, after `documents_verified_on`.
  - It has the same check.
- **The migration script:**
  - The changes are made in place in `people_app_table_update_v1.6.0.sql` and
    `people_app_creation.sql`. Production hasn't run v1.6.0 yet.
  - Staging already has. It gets a one-off patch that an engineer runs by hand and that isn't
    committed:
    - The patch empties every `document_link`, because those path folders were never created.
    - It does so without moving any template's version.

## Release

- **People App:** set the Drive settings in Choreo, the client and refresh token for the system
  account and the two drive IDs, before promoting. Remove the two Azure storage settings.
- **Database:** run v1.6.0 as before. It now carries these changes.
- **One WSO2 and Careers:** nothing to release for this change.

## Approaches considered

- **Chosen: the Drive REST API from a small module of our own.** It is about the size of the Azure
  code it replaces. It's how the People App scheduler already calls Google, and it controls Shared
  Drive flags, uploads and errors.
- **Rejected: the `ballerinax/googleapis.drive` library.** Its upload and name search don't fit
  private Shared Drives (see above).
- **Rejected: finding folders by name under a root folder.** Drive allows duplicate names, and
  searching costs a call per request. Saving the folder link avoids both.
- **Rejected: a Google Cloud service account.** Nobody on the team uses that pattern yet, and it
  needs admin approval and still needs a Shared Drive.
- **Rejected: one Shared Drive for both stores.** Shared Drive access is set for the whole drive,
  so candidate documents would be open to everyone who edits templates.
