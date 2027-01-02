# New Joiners: required documents — design

Status: agreed 2026-12-27. Builds on [onboarding email templates](new-joiners-email-templates.md) and
[documents](new-joiners-documents.md); where those say otherwise, this wins.

## Why

The documents a candidate must upload were only text in the onboarding email. Nothing checked them:
a candidate could mark the documents step complete after uploading one file, and People Ops compared
the uploads with the email by hand. Each template now holds the list, the email shows it, and the
Careers app asks for exactly those documents, one file each.

## Goals, non-goals, anti-goals

- **Goal:** the email, the candidate's upload page and People Ops' check all use one list.
- **Goal:** "Mark as complete" means every listed document has a file.
- **Non-goal:** optional documents. Every listed document is required.
- **Non-goal:** several files per document, or files outside the list.
- **Anti-goal:** matching documents by the names candidates give their files. The app names the
  files itself.

## The list on the template

- **Where:** a **Required documents** section on the template page (People Ops ▸ Master Data ▸
  Onboarding Emails ▸ a template), between Cc/Recruiter and Files.
- **Editing:** add, rename, remove, and drag to reorder. The order is the order in the email and on
  the Careers page. "Copy from…" copies the list with the email.
- **Rules**, checked by One WSO2 as you type and by the People App on save:
  - a name is 1 to 100 characters after trimming;
  - no slash, backslash or control characters, and not `.` or `..` (each name becomes a file name);
  - unique within the template, ignoring case;
  - at most 20 documents ("List up to 20 required documents.").
- **Save warns, but saves,** when the body has no Required documents chip, or the list is empty
  (such a template can't be sent). The warnings join the existing "no Documents button" one in a
  single "Save anyway?" confirmation.

## In the email

- A fifth placeholder, `<!-- [REQUIRED_DOCUMENTS] -->`, labelled **Required documents** in the Insert
  menu. It goes in the body only.
- In the body it becomes a bulleted list in the list's order, each name HTML-escaped:
  `<ul data-required-documents="" class="dm-text" style="…">` then `<li>Birth certificate</li>…</ul>`.
  - `data-required-documents` marks the list, so the email dialog can rewrite its bullets.
  - The style is the email's body text (Sora, 16px, 27px line height, #3F465C), written on the list
    itself: a list can't sit inside the paragraph that holds the chip, so browsers move it out, away
    from that paragraph's style. `dm-text` is the template's dark-mode class for body text.
  - With an empty list it becomes an empty marked list, so the dialog has a list to fill.
- Preview fills it from the list as it stands on the page, saved or not.
- The two existing templates' typed lists are replaced by the chip by hand, once.

## The onboarding email dialog (One WSO2)

People Ops ▸ Onboarding ▸ New Joiners ▸ a joiner's onboarding email.

- **Unsent:** a **Required documents** editor under Attachments, the same as the template page's, with
  the same rules. It starts with the template's list; changes apply to this joiner only.
  - The email's bullets follow the list as it changes (the body editor rewrites the marked list).
  - A list change is an unsaved change: the "Unsaved changes" chip, the Discard prompt, Save draft,
    and Send saving first all cover it. Save draft and Send are off while a name needs fixing.
  - Empty list: "No documents listed. Add at least one before sending.", and Send is off.
  - A saved draft shows "Saved with the draft. Reset to template to use the template's current list."
  - When a listed name doesn't appear in the email's text (ignoring case and spacing), a warning
    above the email says "The email doesn't mention SSN, ID. The joiner still sees every document
    when they upload in Careers." It doesn't block Send; the Send confirmation repeats "The email
    doesn't mention SSN, ID."
  - Discarding changes, or resetting a draft, reloads the list and the email, bullets and all.
- **Sent:** the list it went out with, read-only, or "No documents were asked for." No warning.

## Sending

- **Send refuses an empty list:** `400` "List at least one required document before sending."
- **The joiner's list has its own column, `recruit.required_documents`,** the only copy. Save draft
  writes the list from the dialog; Send writes the list it sent; "Reset to template" clears it, and
  the email shows the template's list again. Before a draft or a send it is `NULL`, and the email
  shows the template's list. Later template changes don't move a saved list.
- `recruit.onboarding_email` keeps the draft `{subject, body, cc}` and the sent email
  `{candidateVacancyId, to, cc, subject, body, attachments}`, without the list.

## The candidate's page (Careers app)

```
 Documents
   Upload each document your onboarding email lists, one file for each.
   PDF, JPG, PNG, DOCX or XLSX · up to 10 MB each
   NIC or passport      NIC or passport.pdf · 1.2 MB · uploaded Dec 20, 2026     [Replace] [Delete]
   Birth certificate    Not uploaded                                       [Upload]
   Police report        ████████░░ 62%
                                                        [Mark as complete]
   Upload your Birth certificate and Police report to mark your documents as complete.
```

- One row per document, in the list's order. Each row takes one file.
- **Upload** picks one file and uploads it. **Replace** asks "Replace the file for Birth
  certificate?" first. **Delete** removes the file and the row goes back to "Not uploaded".
- The row shows the existing progress bar while sending, then "Saving…".
- **Mark as complete** needs every required personal detail saved and a file for every document.
  Its hint names what's missing ("Upload your Birth certificate and Police report to mark your
  documents as complete.").
- The 30-file limit goes; the list caps the files at 20.

## People Ops' view (One WSO2)

The New Joiners documents dialog lists each document in order under "Required documents", with its
file (size, upload time, and View or Download as today) or "Not uploaded", under a line such as
"4 of 5 uploaded". Mark as verified is
unchanged: it needs the candidate to have marked the documents complete.

## The People App backend

- **Data:** `onboarding_email_templates.required_documents`, a JSON array of names, `NOT NULL`, and
  `recruit.required_documents`, the joiner's own list, a JSON array of names or `NULL`. Every check of
  a joiner's documents reads the `recruit` column: the documents views, the upload check, "Replace?"
  and "Mark as complete". Drive stays the record of the files, matched by name.
- **Files:** each file is stored in the joiner's Drive folder as `<document>.<extension>`, the
  extension from the file's checked type (`pdf`, `jpg`, `png`, `docx`, `xlsx`). A file belongs to a
  document when its name is that document's name plus one of those extensions. Uploading for a
  document that has a file needs `?replace=true` (otherwise `409` "Birth certificate already has a
  file. Replace it?"); the new file goes in first, then the old one goes to trash.
- **Endpoints:**
  - templates carry `requiredDocuments: string[]` when read, created and changed, and preview takes
    it;
  - the onboarding email view carries `requiredDocuments`, and saving a draft takes it
    (`PUT new-joiners/{cvId}/onboarding-email` with `{subject, body, cc, requiredDocuments}`, checked
    with the template's rules);
  - `POST careers/new-joiners/{cvId}/documents/files` takes `{document, name, content}`; `document`
    must be on the joiner's list (`400` otherwise); `name` is only used to check the file's type;
  - `DELETE …/documents/files/{name}` is unchanged (the name is the stored one);
  - both documents views return `documents: [{name, file: {name, size, uploadedOn} | null}]` in place
    of `files`.
- **Emails sent before this change** have no list in `recruit.required_documents` and read as an empty one. None were sent in
  production; on staging, a reset block in the patch clears those test joiners so they can be sent
  again.

## Release

- No version bump: People App 1.6.0, Careers 2.1.0 and One WSO2 0.3.4 already carry this PR's bump.
- v1.6.0's migration creates both columns; staging, which already ran an earlier v1.6.0, gets a
  one-off patch, run by hand: add the template column, fill it with `[]`, make it `NOT NULL`; add the
  `recruit` column, empty; and optionally reset the test joiners whose email went out before this
  change (their `recruit.required_documents` is `NULL`).
- After deploying, fill in each template's list and swap its typed list for the chip.
