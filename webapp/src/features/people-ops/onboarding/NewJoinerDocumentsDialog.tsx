// Copyright (c) 2026 WSO2 LLC. (https://www.wso2.com).
//
// WSO2 LLC. licenses this file to you under the Apache License,
// Version 2.0 (the "License"); you may not use this file except
// in compliance with the License.
// You may obtain a copy of the License at
//
// http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing,
// software distributed under the License is distributed on an
// "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
// KIND, either express or implied.  See the License for the
// specific language governing permissions and limitations

// A new joiner's documents, as People Ops see them: the personal details they
// saved, each document the onboarding email asked for with the file uploaded
// for it, and where it all stands. The recruiter or an
// admin marks the documents verified once they've looked, and can take that
// back. Files come through the People App with the user's sign-in: PDFs and
// images open in a viewer, anything else is downloaded. The dialog always
// shows what the People App says the documents now are.

import { useMemo, useState, type ReactNode } from "react";
import { Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from "@wso2/oxygen-ui";
import { serverMessage } from "@api/errors";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import ConfirmationDialog, { type ConfirmationContent } from "@components/confirmation-dialog/ConfirmationDialog";
import { dialogPaperSx } from "@components/confirmation-dialog/dialogPaperSx";
import { peopleServiceUrls } from "@config/apiConfig";
import { ReceiptViewer } from "@features/finance/components/ReceiptViewer";
import { formatProfileDate } from "@features/my/api/derive";
import FieldGrid, { type FieldDef } from "@features/my/components/FieldGrid";
import { useAccessToken } from "@hooks/useAccessToken";
import { useNewJoinerDocuments, useUndoVerification, useVerifyDocuments } from "../api/useNewJoinerDocuments";
import type { CandidatePersonalDetails, NewJoiner, NewJoinerRequiredDocument } from "../api/peopleOpsTypes";
import { DOCUMENTS_STATUS_CHIP, newJoinerName } from "./newJoiners";
import { downloadDocumentFile, fetchDocumentPreview } from "./documentFiles";
import { fileSize, sentOnLabel } from "./onboardingEmail";

const DASH = "—";
const show = (value: string | null | undefined) => (value && value.trim() ? value.trim() : DASH);

// What the viewer can show inline: the same PDF, JPEG and PNG as the finance
// receipts. Judged by the file's name, as that is all the list has.
const VIEWABLE = /\.(pdf|jpe?g|png)$/i;

export default function NewJoinerDocumentsDialog({
  joiner,
  onClose,
}: {
  /** Whose documents to show; null keeps the dialog closed. */
  joiner: NewJoiner | null;
  onClose: () => void;
}) {
  // Keep showing the last joiner while the dialog fades out.
  const [last, setLast] = useState(joiner);
  if (joiner !== null && joiner !== last) setLast(joiner);
  const shown = joiner ?? last;
  // Each opening gets its own panel, so a reopened dialog starts clean: no old
  // error, viewer or question, and the documents are asked for again.
  const [opening, setOpening] = useState({ open: joiner !== null, count: 0 });
  if ((joiner !== null) !== opening.open) {
    setOpening({ open: joiner !== null, count: opening.count + (joiner !== null ? 1 : 0) });
  }
  return (
    <NewJoinerDocumentsPanel
      key={`${shown?.candidateVacancyId ?? "none"}-${opening.count}`}
      joiner={shown}
      open={joiner !== null}
      onClose={onClose}
    />
  );
}

function NewJoinerDocumentsPanel({
  joiner,
  open,
  onClose,
}: {
  joiner: NewJoiner | null;
  open: boolean;
  onClose: () => void;
}) {
  // Nothing is asked for while the dialog is closed, even if it still shows a joiner.
  const id = open ? (joiner?.candidateVacancyId ?? null) : null;
  const documents = useNewJoinerDocuments(id);
  const verify = useVerifyDocuments(id);
  const undo = useUndoVerification(id);
  const getAccessToken = useAccessToken();
  const [problem, setProblem] = useState<string | null>(null);
  const [asking, setAsking] = useState<ConfirmationContent | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);

  const data = documents.data;
  const busy = verify.isPending || undo.isPending;

  // A new function only when the picked file changes: the viewer loads again
  // whenever it gets a new one.
  const load = useMemo(() => {
    if (viewing === null || id === null) return null;
    const url = peopleServiceUrls.newJoinerDocumentFile(id, viewing);
    return async () => fetchDocumentPreview(url, await getAccessToken());
  }, [viewing, id, getAccessToken]);

  async function change(run: () => Promise<unknown>, failed: string) {
    setProblem(null);
    try {
      await run();
    } catch (err) {
      setProblem(serverMessage(err) ?? failed);
    }
  }

  function download(name: string) {
    if (id === null) return;
    void change(
      async () => downloadDocumentFile(peopleServiceUrls.newJoinerDocumentFile(id, name), await getAccessToken(), name),
      `Couldn't download ${name}.`,
    );
  }

  function askUndo() {
    setAsking({
      title: "Undo the verification?",
      text: "The documents go back to in progress, and the new joiner can change them again.",
      confirmLabel: "Undo verification",
      confirmColor: "error",
      confirmAction: () => void change(() => undo.mutateAsync(), "Couldn't undo the verification."),
    });
  }

  let content: ReactNode;
  if (documents.isError) {
    content = (
      <ErrorNotice error={documents.error} onRetry={() => void documents.refetch()}>
        Couldn't load the documents.
      </ErrorNotice>
    );
  } else if (documents.isPending || !data) {
    content = (
      <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", py: 2 }}>
        <CircularProgress size={16} aria-label="Loading the documents" />
        <Typography variant="body2" color="text.secondary">
          Loading the documents…
        </Typography>
      </Stack>
    );
  } else if (data.status === "NOT_OPEN") {
    content = <Alert severity="info">The onboarding email hasn't been sent yet</Alert>;
  } else {
    content = (
      <Stack spacing={2.5}>
        {data.status === "VERIFIED" && (
          <Alert severity="success">
            Verified by {show(data.verifiedBy)} on {sentOnLabel(data.verifiedOn)}
          </Alert>
        )}
        <PersonalDetails details={data.personalDetails} />
        <Documents documents={data.documents} onView={setViewing} onDownload={download} />
      </Stack>
    );
  }

  return (
    <>
      <Dialog open={open} onClose={onClose} fullWidth maxWidth="md" slotProps={{ paper: { sx: dialogPaperSx } }}>
        <DialogTitle sx={{ display: "flex", alignItems: "flex-start", gap: 1 }}>
          <Box sx={{ flex: 1 }}>
            Documents
            {joiner && (
              <Typography component="span" variant="body2" color="text.secondary" sx={{ display: "block" }}>
                {newJoinerName(joiner) || DASH}
              </Typography>
            )}
            {data && (
              <Typography component="span" variant="caption" color="text.secondary" sx={{ display: "block" }}>
                {data.recruiter ?? "No recruiter"}
              </Typography>
            )}
          </Box>
          {data && !documents.isError && (
            <Chip
              label={DOCUMENTS_STATUS_CHIP[data.status].label}
              color={DOCUMENTS_STATUS_CHIP[data.status].color}
              size="small"
              variant="outlined"
            />
          )}
        </DialogTitle>
        <DialogContent dividers>
          {problem && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {problem}
            </Alert>
          )}
          {content}
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Close</Button>
          {data?.status === "READY" && (
            <Button
              variant="contained"
              disabled={busy}
              onClick={() => void change(() => verify.mutateAsync(), "Couldn't verify the documents.")}
            >
              Mark as verified
            </Button>
          )}
          {data?.status === "VERIFIED" && (
            <Button variant="outlined" color="error" disabled={busy} onClick={askUndo}>
              Undo verification
            </Button>
          )}
        </DialogActions>
      </Dialog>
      <ConfirmationDialog content={asking} onClose={() => setAsking(null)} />
      <ReceiptViewer title={viewing ?? "Document"} load={load} onClose={() => setViewing(null)} />
    </>
  );
}

function PersonalDetails({ details }: { details: CandidatePersonalDetails | null }) {
  if (!details) {
    return (
      <Typography variant="body2" color="text.secondary">
        No personal details saved yet.
      </Typography>
    );
  }
  const groups: { title: string; fields: FieldDef[] }[] = [
    {
      title: "Name",
      fields: [
        { label: "Title", value: show(details.title) },
        { label: "First name", value: show(details.firstName) },
        { label: "Last name", value: show(details.lastName) },
        { label: "Full name", value: show(details.fullName) },
      ],
    },
    {
      title: "Identity",
      fields: [
        { label: "NIC/Passport", value: show(details.nicOrPassport) },
        { label: "Date of birth", value: formatProfileDate(details.dob, DASH) },
        { label: "Gender", value: show(details.gender) },
        { label: "Nationality", value: show(details.nationality) },
      ],
    },
    {
      title: "Contact",
      fields: [
        { label: "Personal phone", value: show(details.personalPhone) },
        { label: "Resident number", value: show(details.residentNumber) },
      ],
    },
    {
      title: "Address",
      fields: [
        { label: "Address line 1", value: show(details.addressLine1), span: 2 },
        { label: "Address line 2", value: show(details.addressLine2), span: 2 },
        { label: "City", value: show(details.city) },
        { label: "State / province", value: show(details.stateOrProvince) },
        { label: "Postal code", value: show(details.postalCode) },
        { label: "Country", value: show(details.country) },
      ],
    },
  ];
  return (
    <Stack spacing={2}>
      {groups.map(({ title, fields }) => (
        <Box key={title}>
          <Typography variant="subtitle2" component="h3" sx={{ mb: 1 }}>
            {title}
          </Typography>
          <FieldGrid fields={fields} />
        </Box>
      ))}
    </Stack>
  );
}

function Documents({
  documents,
  onView,
  onDownload,
}: {
  documents: NewJoinerRequiredDocument[];
  onView: (name: string) => void;
  onDownload: (name: string) => void;
}) {
  const uploaded = documents.filter((document) => document.file !== null).length;
  return (
    <Box>
      <Typography variant="subtitle2" component="h3">
        Required documents
      </Typography>
      {documents.length === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          No documents were asked for.
        </Typography>
      ) : (
        <>
          <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1 }}>
            {uploaded} of {documents.length} uploaded
          </Typography>
          <Box component="ul" role="list" aria-label="Documents" sx={{ listStyle: "none", p: 0, m: 0 }}>
            {documents.map(({ name, file }) => (
              <Stack
                component="li"
                key={name}
                aria-label={name}
                direction="row"
                spacing={1.5}
                sx={{ alignItems: "center", py: 0.75, borderBottom: 1, borderColor: "divider", fontSize: 14 }}
              >
                <Box sx={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
                  <Box sx={{ fontWeight: 600 }}>{name}</Box>
                  {file ? (
                    <Typography component="span" variant="caption" color="text.secondary">
                      {file.name}
                    </Typography>
                  ) : (
                    <Typography component="span" variant="caption" color="text.secondary">
                      Not uploaded
                    </Typography>
                  )}
                </Box>
                {file && (
                  <>
                    <Typography component="span" variant="caption" color="text.secondary">
                      {fileSize(file.size)}
                    </Typography>
                    <Typography component="span" variant="caption" color="text.secondary" sx={{ whiteSpace: "nowrap" }}>
                      {sentOnLabel(file.uploadedOn)}
                    </Typography>
                    {VIEWABLE.test(file.name) ? (
                      <Button size="small" onClick={() => onView(file.name)} aria-label={`View ${file.name}`}>
                        View
                      </Button>
                    ) : (
                      <Button size="small" onClick={() => onDownload(file.name)} aria-label={`Download ${file.name}`}>
                        Download
                      </Button>
                    )}
                  </>
                )}
              </Stack>
            ))}
          </Box>
        </>
      )}
    </Box>
  );
}
