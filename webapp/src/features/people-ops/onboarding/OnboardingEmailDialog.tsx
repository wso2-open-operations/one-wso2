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
// under the License.

// A new joiner's onboarding email, exactly as the People App would send it,
// and what HR can do before it goes: change the cc, the subject, the documents
// the joiner is asked for and the email itself, save that as a draft, reset it
// to the template, and send it — once. A sent email is shown as it went out,
// with who sent it and when, and can't be changed.
//
// The email's bullets of required documents follow the list as HR changes it:
// the People App marks the list it writes, and the body editor rewrites it.
//
// The body is the template's HTML. Unsent, HR edits it where it stands
// (OnboardingEmailBodyEditor). Sent, it is shown in a frame with every sandbox
// restriction on: it renders, but can't run scripts, reach this app's origin
// or navigate it.

import { useRef, useState, type ReactNode } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from "@wso2/oxygen-ui";
import { PaperclipIcon } from "@wso2/oxygen-ui-icons-react";
import { HttpError } from "@api/http";
import { serverMessage } from "@api/errors";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import ConfirmationDialog, { type ConfirmationContent } from "@components/confirmation-dialog/ConfirmationDialog";
import { dialogPaperSx } from "@components/confirmation-dialog/dialogPaperSx";
import {
  useOnboardingEmail,
  useResetOnboardingEmail,
  useSaveOnboardingEmail,
  useSendOnboardingEmail,
} from "../api/useOnboardingEmail";
import type { NewJoiner, OnboardingAttachment, OnboardingEmail, OnboardingEmailDraft } from "../api/peopleOpsTypes";
import { newJoinerName } from "./newJoiners";
import { emailChanged, fileSize, missingDocuments, sentOnLabel } from "./onboardingEmail";
import { requiredDocumentProblems } from "./templateBody";
import CcField from "./CcField";
import OnboardingEmailBodyEditor, { type BodyEditorHandle } from "./OnboardingEmailBodyEditor";
import RequiredDocumentsField from "./RequiredDocumentsField";

const NO_EMAIL = "This new joiner has no onboarding email.";

// How the People App's answer starts when the email went out but recording it
// failed. Sending again would send it twice, so Send stays off.
const SENT_NOT_RECORDED = "The onboarding email was sent, but";

const STATUS_LABEL = { TEMPLATE: "Template", DRAFT: "Draft", SENT: "Sent" } as const;

const draftOf = ({ subject, body, cc, requiredDocuments }: OnboardingEmail): OnboardingEmailDraft => ({
  subject,
  body,
  cc,
  requiredDocuments,
});

export default function OnboardingEmailDialog({
  joiner,
  onClose,
}: {
  /** Whose onboarding email to show; null keeps the dialog closed. */
  joiner: NewJoiner | null;
  onClose: () => void;
}) {
  // Keep showing the last joiner while the dialog fades out.
  const [last, setLast] = useState(joiner);
  if (joiner !== null && joiner !== last) setLast(joiner);
  const shown = joiner ?? last;
  // One panel per joiner, so nothing typed for one shows up for another.
  return (
    <OnboardingEmailPanel
      key={shown?.candidateVacancyId ?? "none"}
      joiner={shown}
      open={joiner !== null}
      onClose={onClose}
    />
  );
}

function OnboardingEmailPanel({
  joiner,
  open,
  onClose,
}: {
  joiner: NewJoiner | null;
  open: boolean;
  onClose: () => void;
}) {
  const id = joiner?.candidateVacancyId ?? null;
  const email = useOnboardingEmail(id);
  const save = useSaveOnboardingEmail(id);
  const reset = useResetOnboardingEmail(id);
  const send = useSendOnboardingEmail(id);
  // HR's changes, kept only against the email they were made to: once it is
  // saved, reset or read again, the dialog shows it as it now is.
  const [edits, setEdits] = useState<{ base: OnboardingEmail; draft: OnboardingEmailDraft } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notRecorded, setNotRecorded] = useState(false);
  const [asking, setAsking] = useState<ConfirmationContent | null>(null);
  // Bumped when HR's changes are thrown away, so the email and the list load
  // afresh: the editor's frame keeps what was typed until it is reloaded.
  const [loads, setLoads] = useState(0);
  const bodyEditor = useRef<BodyEditorHandle>(null);

  const saved = email.data;
  const draft = saved ? (edits?.base === saved ? edits.draft : draftOf(saved)) : null;
  const changed = saved && draft ? emailChanged(draft, draftOf(saved)) : false;
  const busy = save.isPending || reset.isPending || send.isPending;
  const unsent = saved && draft && saved.status !== "SENT" ? { saved, draft } : null;
  const listProblem = unsent ? requiredDocumentProblems(unsent.draft.requiredDocuments).some((p) => p !== null) : false;
  const noDocuments = unsent ? unsent.draft.requiredDocuments.length === 0 : false;
  const missing = unsent ? missingDocuments(unsent.draft.body, unsent.draft.requiredDocuments) : [];

  // Built on the latest edits, as a list change and the bullets it rewrites
  // arrive one after the other.
  const edit = (change: Partial<OnboardingEmailDraft>) => {
    if (!saved) return;
    setEdits((prev) => ({
      base: saved,
      draft: { ...(prev?.base === saved ? prev.draft : draftOf(saved)), ...change },
    }));
  };

  function changeDocuments(requiredDocuments: string[]) {
    edit({ requiredDocuments });
    bodyEditor.current?.setRequiredDocuments(requiredDocuments);
  }

  function discard() {
    setEdits(null);
    setLoads((n) => n + 1);
  }

  function finish() {
    setEdits(null);
    setProblem(null);
    onClose();
  }

  function close() {
    if (!changed) return finish();
    setAsking({
      title: "Discard your changes?",
      text: "Your changes to this onboarding email haven't been saved.",
      confirmLabel: "Discard",
      cancelLabel: "Keep editing",
      confirmColor: "error",
      confirmAction: finish,
    });
  }

  async function saveDraft(current: OnboardingEmailDraft) {
    setProblem(null);
    try {
      await save.mutateAsync(current);
    } catch (err) {
      setProblem(serverMessage(err) ?? "Couldn't save the draft.");
    }
  }

  function askReset(current: OnboardingEmail) {
    if (current.status === "DRAFT") {
      setAsking({
        title: "Reset to the template?",
        text: `This throws away the saved draft${changed ? " and your unsaved changes" : ""}. The email goes back to the template.`,
        confirmLabel: "Reset",
        confirmColor: "error",
        confirmAction: () => void resetDraft(),
      });
    } else {
      setAsking({
        title: "Discard your changes?",
        text: "The email goes back to the template.",
        confirmLabel: "Discard",
        cancelLabel: "Keep editing",
        confirmColor: "error",
        confirmAction: discard,
      });
    }
  }

  async function resetDraft() {
    setProblem(null);
    try {
      await reset.mutateAsync();
      setLoads((n) => n + 1);
    } catch (err) {
      setProblem(serverMessage(err) ?? "Couldn't reset the email.");
    }
  }

  function askSend(current: OnboardingEmail, currentDraft: OnboardingEmailDraft) {
    const copied = currentDraft.cc.length > 0;
    const who =
      current.debugRecipients.length > 0
        ? `Debug mode is on, so it goes only to ${current.debugRecipients.join(", ")}, not to ${current.to}${copied ? " or anyone copied" : ""}.`
        : `It goes to ${current.to}${copied ? `, with ${currentDraft.cc.join(", ")} copied` : ""}.`;
    const unmentioned = missing.length > 0 ? ` The email doesn't mention ${missing.join(", ")}.` : "";
    setAsking({
      title: "Send the onboarding email?",
      text: `${who}${unmentioned}${changed ? " Your changes are saved first." : ""} It can be sent only once, and can't be changed afterwards.`,
      confirmLabel: "Send",
      confirmColor: "primary",
      confirmAction: () => void sendEmail(currentDraft, changed),
    });
  }

  // Sends what the People App has saved, so unsaved changes are saved first.
  async function sendEmail(currentDraft: OnboardingEmailDraft, saveFirst: boolean) {
    setProblem(null);
    if (saveFirst) {
      try {
        await save.mutateAsync(currentDraft);
      } catch (err) {
        setProblem(`${serverMessage(err) ?? "Couldn't save your changes."} The email wasn't sent.`);
        return;
      }
    }
    try {
      await send.mutateAsync();
    } catch (err) {
      const message = serverMessage(err);
      if (message?.startsWith(SENT_NOT_RECORDED)) setNotRecorded(true);
      setProblem(message ?? "Couldn't send the onboarding email.");
    }
  }

  let content: ReactNode;
  if (email.isError) {
    content =
      email.error instanceof HttpError && email.error.status === 404 ? (
        <Alert severity="info">{serverMessage(email.error) ?? NO_EMAIL}</Alert>
      ) : (
        <ErrorNotice error={email.error} onRetry={() => void email.refetch()}>
          Couldn't load the onboarding email.
        </ErrorNotice>
      );
  } else if (email.isPending || !saved || !draft) {
    content = (
      <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", py: 2 }}>
        <CircularProgress size={16} aria-label="Loading the onboarding email" />
        <Typography variant="body2" color="text.secondary">
          Loading the onboarding email…
        </Typography>
      </Stack>
    );
  } else if (saved.status === "SENT") {
    content = <SentEmail email={saved} />;
  } else {
    content = (
      <Stack spacing={2}>
        {saved.debugRecipients.length > 0 && (
          <Alert severity="warning">
            Debug mode is on: this email goes only to {saved.debugRecipients.join(", ")}, not to the new joiner or
            anyone copied.
          </Alert>
        )}
        <HeaderFields>
          <Field label="To">
            <Recipient to={saved.to} />
          </Field>
        </HeaderFields>
        <CcField value={draft.cc} disabled={busy} onChange={(cc) => edit({ cc })} />
        <TextField
          label="Subject"
          size="small"
          fullWidth
          value={draft.subject}
          disabled={busy}
          onChange={(event) => edit({ subject: event.target.value })}
        />
        <Attachments files={saved.attachments} />
        <Box>
          <RequiredDocumentsField
            key={loads}
            value={draft.requiredDocuments}
            onChange={changeDocuments}
            disabled={busy}
          />
          {noDocuments && (
            <Typography variant="body2" color="warning.main" sx={{ mt: 0.5 }}>
              No documents listed. Add at least one before sending.
            </Typography>
          )}
          {saved.status === "DRAFT" && (
            <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.5 }}>
              Saved with the draft. Reset to template to use the template&apos;s current list.
            </Typography>
          )}
        </Box>
        <Box>
          {missing.length > 0 && (
            <Alert severity="warning" sx={{ mb: 1 }}>
              {`The email doesn't mention ${missing.join(", ")}. The joiner still sees every document when they upload in Careers.`}
            </Alert>
          )}
          <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 0.75 }}>
            Click into the email to change its words. Pasted text comes in plain.
          </Typography>
          <OnboardingEmailBodyEditor
            key={loads}
            html={saved.body}
            editable={!busy}
            onChange={(body) => edit({ body })}
            handle={bodyEditor}
          />
        </Box>
      </Stack>
    );
  }

  return (
    <>
      <Dialog open={open} onClose={close} fullWidth maxWidth="md" slotProps={{ paper: { sx: dialogPaperSx } }}>
        <DialogTitle sx={{ display: "flex", alignItems: "flex-start", gap: 1 }}>
          <Box sx={{ flex: 1 }}>
            Onboarding email
            {joiner && (
              <Typography component="span" variant="body2" color="text.secondary" sx={{ display: "block" }}>
                {newJoinerName(joiner) || "—"}
              </Typography>
            )}
          </Box>
          {saved && !email.isError && (
            <Stack direction="row" spacing={0.75}>
              {unsent && changed && <Chip label="Unsaved changes" size="small" color="warning" variant="outlined" />}
              <Chip label={STATUS_LABEL[saved.status]} size="small" variant="outlined" />
            </Stack>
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
        <DialogActions sx={{ justifyContent: "space-between", gap: 1 }}>
          <Box>
            {unsent && (unsent.saved.status === "DRAFT" || changed) && (
              <Button color="error" disabled={busy} onClick={() => askReset(unsent.saved)}>
                Reset to template
              </Button>
            )}
          </Box>
          <Stack direction="row" spacing={1}>
            <Button onClick={close}>Close</Button>
            {unsent && (
              <>
                <Button
                  variant="outlined"
                  disabled={!changed || busy || listProblem}
                  onClick={() => void saveDraft(unsent.draft)}
                >
                  {save.isPending && !send.isPending ? "Saving…" : "Save draft"}
                </Button>
                <Button
                  variant="contained"
                  disabled={busy || notRecorded || unsent.saved.to === "" || listProblem || noDocuments}
                  onClick={() => askSend(unsent.saved, unsent.draft)}
                >
                  {send.isPending ? "Sending…" : "Send"}
                </Button>
              </>
            )}
          </Stack>
        </DialogActions>
      </Dialog>
      <ConfirmationDialog content={asking} onClose={() => setAsking(null)} />
    </>
  );
}

function SentEmail({ email }: { email: OnboardingEmail }) {
  const sentBy = email.sentBy ? ` by ${email.sentBy}` : "";
  return (
    <Stack spacing={2}>
      <Alert severity="success">
        Sent on {sentOnLabel(email.sentOn)}
        {sentBy}.
      </Alert>
      <HeaderFields>
        <Field label="To">{email.to}</Field>
        <Field label="Cc">{email.cc.length > 0 ? email.cc.join(", ") : "—"}</Field>
        <Field label="Subject">
          <Box component="span" sx={{ fontWeight: 600 }}>
            {email.subject}
          </Box>
        </Field>
      </HeaderFields>
      <Attachments files={email.attachments} />
      <SentDocuments names={email.requiredDocuments} />
      <Box
        component="iframe"
        title="Onboarding email as sent"
        srcDoc={email.body}
        sandbox=""
        sx={{ width: "100%", height: 520, border: 1, borderColor: "divider", borderRadius: 1, bgcolor: "#fff" }}
      />
    </Stack>
  );
}

function Recipient({ to }: { to: string }) {
  if (to) return <>{to}</>;
  return (
    <Box component="span" sx={{ color: "warning.main" }}>
      No personal email in the ATS, so this email can't be sent yet.
    </Box>
  );
}

function Attachments({ files }: { files: OnboardingAttachment[] }) {
  return (
    <Box>
      <Typography variant="subtitle2" sx={{ mb: 0.75 }}>
        Attachments
      </Typography>
      {files.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No files to attach.
        </Typography>
      ) : (
        <Box
          component="ul"
          role="list"
          aria-label="Attachments"
          sx={{ listStyle: "none", p: 0, m: 0, display: "flex", flexWrap: "wrap", gap: 1 }}
        >
          {files.map((file) => (
            <Box
              component="li"
              key={file.name}
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 0.75,
                px: 1.25,
                py: 0.5,
                border: 1,
                borderColor: "divider",
                borderRadius: 1,
                fontSize: 13,
              }}
            >
              <PaperclipIcon size={14} aria-hidden />
              <span>{file.name}</span>
              <Typography component="span" variant="caption" color="text.secondary">
                {fileSize(file.size)}
              </Typography>
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}

// The documents a sent email asked for, as it went out.
function SentDocuments({ names }: { names: string[] }) {
  return (
    <Box>
      <Typography variant="subtitle2" sx={{ mb: 0.75 }}>
        Required documents
      </Typography>
      {names.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No documents were asked for.
        </Typography>
      ) : (
        <Box
          component="ul"
          role="list"
          aria-label="Required documents"
          sx={{ listStyle: "none", p: 0, m: 0, display: "flex", flexWrap: "wrap", gap: 1 }}
        >
          {names.map((name) => (
            <Box
              component="li"
              key={name}
              sx={{ px: 1.25, py: 0.5, border: 1, borderColor: "divider", borderRadius: 1, fontSize: 13 }}
            >
              {name}
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}

function HeaderFields({ children }: { children: ReactNode }) {
  return (
    <Box
      component="dl"
      sx={{ display: "grid", gridTemplateColumns: "max-content 1fr", columnGap: 2, rowGap: 0.75, m: 0, fontSize: 14 }}
    >
      {children}
    </Box>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <Box component="dt" sx={{ color: "text.secondary" }}>
        {label}
      </Box>
      <Box component="dd" sx={{ m: 0, overflowWrap: "anywhere" }}>
        {children}
      </Box>
    </>
  );
}
