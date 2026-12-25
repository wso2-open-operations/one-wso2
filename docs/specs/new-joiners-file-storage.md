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

- **Two folders in Google Drive:** one for template files, and one for candidate documents, which
  hold IDs, passports and bank details.
- **Only the People App opens them.** Both folders belong to the People App's own Google account and
  are shared with nobody. Nobody signs in to that account or works in the folders through Google
  Drive, so every file goes in and out through the apps and their checks.
- **Environments:** each one has its own Google account and its own pair of folders, named in its
  configuration.
- **The Google account** is a non-personal account kept for the People App alone:
  - It owns both folders and every file the app puts in them.
  - It signs in with an OAuth client ID, a client secret and a refresh token, using the full Drive
    scope (`https://www.googleapis.com/auth/drive`).
  - The full scope is needed because the two folders are made once, by hand, when an environment is
    set up, and the narrower `drive.file` scope reaches only files the app made itself. The full
    scope reaches every file the account owns or can edit, which is why the account holds nothing
    else.
  - The code also works in a Shared Drive. There the account needs the Content manager role.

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

- **What a folder shows:** the apps show whatever is directly in the folder. Only the apps put files
  there.
  - A Google Doc, Sheet, Slide or Drawing, should one ever be there, is shown and sent as a PDF. Its
    name gets `.pdf` added, e.g. `Joining guide` becomes `Joining guide.pdf`. Drive gives no size for them, so
    they count as 0 bytes.
  - Folders, shortcuts and other Google formats, such as Forms, are left out.
- **Names:** file names follow the existing upload rules (no slashes, no control characters, not `.`
  or `..`, and at most 200 characters).
  - Drive allows two files with the same name. When that happens, reading a name gives the most
    recently changed one, and deleting a name trashes all of them.
- **Replacing:** the new file is uploaded first. Only then are the older files with that name
  moved to trash, so a failed upload never loses the old file.
- **Deleting:** removing a file, or a whole template, moves it to the trash of the People App's
  Google account. A file that's already gone counts as deleted.
  - Nobody works in that account, so for People Ops a delete is final. Whoever holds the account can
    still restore it for 30 days, after which Drive deletes it for good.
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

- **People App:** set the Drive settings in Choreo, the client and refresh token for the People
  App's Google account and the two folder IDs, before promoting. Production uses its own account,
  kept for the People App alone. Remove the two Azure storage settings.
- **Database:** run v1.6.0 as before. It now carries these changes.
- **One WSO2 and Careers:** nothing to release for this change.

## Approaches considered

- **Chosen: the Drive REST API from a small module of our own.** It is about the size of the Azure
  code it replaces. It's how the People App scheduler already calls Google, and it controls Drive's
  flags, uploads and errors.
- **Rejected: the `ballerinax/googleapis.drive` library.** Its upload and name search don't fit
  private folders (see above).
- **Rejected: finding folders by name under a root folder.** Drive allows duplicate names, and
  searching costs a call per request. Saving the folder link avoids both.
- **Rejected: a Google Cloud service account.** Nobody on the team uses that pattern yet, and it
  needs admin approval and still needs a Shared Drive.
- **Rejected: Shared Drives that People Ops open in Google Drive.** Files added there would skip
  the apps' type, size and name checks. People Ops work with the files only through the apps.
