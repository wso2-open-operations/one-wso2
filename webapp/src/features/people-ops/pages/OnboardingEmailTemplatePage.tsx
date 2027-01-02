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

// Master Data → Onboarding Emails → one template: its subject, body, cc,
// recruiter and required documents. `/new` is the first Save of a template that isn't stored yet
// (copied from another, or pasted); `/:id` edits a stored one. Admin only.

import { useRef, useState } from "react";
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from "react-router";
import { Alert, Box, Button, CircularProgress, Link, Menu, MenuItem, Stack, TextField, Typography } from "@wso2/oxygen-ui";
import { PlusIcon } from "@wso2/oxygen-ui-icons-react";
import { HttpError } from "@api/http";
import { describeError } from "@api/errors";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import ConfirmationDialog, { type ConfirmationContent } from "@components/confirmation-dialog/ConfirmationDialog";
import { useNotifications } from "@context/notifications/NotificationsContext";
import { useWarnBeforeUnload } from "@features/marketing-ops/events/lib/useWarnBeforeUnload";
import PeopleOpsShell from "../components/PeopleOpsShell";
import EmployeeEmailPicker from "../components/EmployeeEmailPicker";
import { ONBOARDING_EMAILS_PATH } from "../masterdata/NewTemplateDialog";
import { countryLabel } from "../masterdata/countryLabel";
import {
  useCreateOnboardingEmailTemplate,
  useDeleteOnboardingEmailTemplate,
  useOnboardingEmailTemplate,
  useOnboardingEmailTemplateChoices,
  useSaveOnboardingEmailTemplate,
} from "../api/useOnboardingEmailTemplates";
import type { OnboardingEmailTemplateContent, OnboardingEmailTemplateView, TemplateFile } from "../api/peopleOpsTypes";
import CcField from "../onboarding/CcField";
import RequiredDocumentsField from "../onboarding/RequiredDocumentsField";
import TemplateBodyField from "../onboarding/TemplateBodyField";
import TemplateFilesSection from "../onboarding/TemplateFilesSection";
import { dayLabel } from "../onboarding/onboardingEmail";
import {
  PLACEHOLDERS,
  invalidAddresses,
  placeholder,
  requiredDocumentProblems,
  templateSaveWarnings,
  unknownPlaceholders,
} from "../onboarding/templateBody";

const STALE = "Someone else changed this template. Reload to see their version.";

export default function OnboardingEmailTemplatePage() {
  return (
    <PeopleOpsShell title="Onboarding Email">
      <TemplateRoute />
    </PeopleOpsShell>
  );
}

const WHOLE_NUMBER = /^\d+$/;

function TemplateRoute() {
  const { id } = useParams();
  const [search] = useSearchParams();
  if (id !== undefined) {
    return WHOLE_NUMBER.test(id) ? (
      <Loader key={`edit-${id}`} mode={{ kind: "edit", id: Number(id) }} />
    ) : (
      <BadLink>That link isn&apos;t right: it names no onboarding email.</BadLink>
    );
  }
  const countryCode = search.get("country")?.trim() ?? "";
  const employmentType = search.get("type")?.trim() ?? "";
  const from = search.get("from") ?? "";
  if (!countryCode || !employmentType || !(from === "paste" || WHOLE_NUMBER.test(from))) {
    return <BadLink>That link isn&apos;t right: it needs a country, an employment type and where to start from.</BadLink>;
  }
  const copyOf = from === "paste" ? null : Number(from);
  return (
    <Loader
      key={`new-${countryCode}-${employmentType}-${from}`}
      mode={{ kind: "new", countryCode, employmentType, copyOf }}
    />
  );
}

function BackLink() {
  return (
    <Link component={RouterLink} to={ONBOARDING_EMAILS_PATH}>
      Back to Onboarding Emails
    </Link>
  );
}

function BadLink({ children }: { children: string }) {
  return (
    <Stack spacing={1.5} sx={{ alignItems: "flex-start" }}>
      <Alert severity="error" sx={{ alignSelf: "stretch" }}>
        {children}
      </Alert>
      <BackLink />
    </Stack>
  );
}

type Mode =
  | { kind: "edit"; id: number }
  | { kind: "new"; countryCode: string; employmentType: string; copyOf: number | null };

const BLANK: OnboardingEmailTemplateContent = { subject: "", body: "", cc: [], recruiter: null, requiredDocuments: [] };

// Reads the template the form starts from, once. The form's own state takes
// over from there: a later read of the same template (after a save, say) must
// not reset what is being typed, so only Reload starts the form again.
function Loader({ mode }: { mode: Mode }) {
  const sourceId = mode.kind === "edit" ? mode.id : mode.copyOf;
  const source = useOnboardingEmailTemplate(sourceId);
  const [snapshot, setSnapshot] = useState<OnboardingEmailTemplateView | null>(null);
  const [epoch, setEpoch] = useState(0);
  const [gone, setGone] = useState(false);
  // Cached data is shown by the query at once, but the version must be the
  // latest: wait for the read made since this page opened.
  if (snapshot === null && source.data && source.isFetchedAfterMount && !source.isFetching) setSnapshot(source.data);

  if (gone) return <CircularProgress size={24} aria-label="Going back to the list" />;

  if (sourceId !== null && snapshot === null) {
    if (source.isError) {
      const missing = source.error instanceof HttpError && source.error.status === 404;
      return (
        <Stack spacing={1.5} sx={{ alignItems: "flex-start" }}>
          {missing ? (
            <Alert severity="error" sx={{ alignSelf: "stretch" }}>
              {mode.kind === "edit"
                ? "That onboarding email doesn't exist. It may have been deleted."
                : "The onboarding email to copy doesn't exist. It may have been deleted."}
            </Alert>
          ) : (
            <ErrorNotice error={source.error} onRetry={() => void source.refetch()} sx={{ alignSelf: "stretch" }}>
              Couldn&apos;t load the onboarding email.
            </ErrorNotice>
          )}
          <BackLink />
        </Stack>
      );
    }
    return <CircularProgress size={24} aria-label="Loading the onboarding email" />;
  }

  const reload = async () => {
    const fresh = await source.refetch();
    if (fresh.data) {
      setSnapshot(fresh.data);
      setEpoch((n) => n + 1);
    }
  };

  const initial: OnboardingEmailTemplateContent =
    snapshot === null
      ? BLANK
      : {
          subject: snapshot.subject,
          body: snapshot.body,
          cc: snapshot.cc,
          // A copy starts with no recruiter: that belongs to the pair, not the email.
          recruiter: mode.kind === "edit" ? snapshot.recruiter : null,
          requiredDocuments: snapshot.requiredDocuments,
        };

  return (
    <Editor
      key={epoch}
      mode={mode}
      initial={initial}
      stored={mode.kind === "edit" ? snapshot : null}
      // The files as last read: a file change updates the cached template at
      // once, while the form keeps what is being typed.
      files={mode.kind === "edit" ? (source.data?.files ?? snapshot?.files ?? []) : []}
      onReload={reload}
      onDeleted={() => setGone(true)}
    />
  );
}

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((item, i) => item === b[i]);

const sameContent = (a: OnboardingEmailTemplateContent, b: OnboardingEmailTemplateContent) =>
  a.subject === b.subject &&
  a.body === b.body &&
  (a.recruiter ?? "") === (b.recruiter ?? "") &&
  sameList(a.cc, b.cc) &&
  sameList(a.requiredDocuments, b.requiredDocuments);

type Problem = { kind: "stale" } | { kind: "text"; text: string };

interface Meta {
  version: string;
  updatedBy: string;
  updatedOn: string;
}

function Editor({
  mode,
  initial,
  stored,
  files,
  onReload,
  onDeleted,
}: {
  mode: Mode;
  initial: OnboardingEmailTemplateContent;
  stored: OnboardingEmailTemplateView | null;
  files: TemplateFile[];
  onReload: () => Promise<void>;
  onDeleted: () => void;
}) {
  const navigate = useNavigate();
  const { showSuccess } = useNotifications();
  const create = useCreateOnboardingEmailTemplate();
  const save = useSaveOnboardingEmailTemplate(stored?.id ?? 0);
  const remove = useDeleteOnboardingEmailTemplate();
  // Only for the country's name; until it loads, the code is shown.
  const countries = useOnboardingEmailTemplateChoices().data?.countries;

  // What is stored, as last read or saved: the form is "changed" against it.
  const [baseline, setBaseline] = useState(initial);
  const [meta, setMeta] = useState<Meta | null>(stored);
  const [subject, setSubject] = useState(initial.subject);
  const [body, setBody] = useState(initial.body);
  const [cc, setCc] = useState(initial.cc);
  const [recruiter, setRecruiter] = useState(initial.recruiter ?? "");
  const [requiredDocuments, setRequiredDocuments] = useState(initial.requiredDocuments);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [asking, setAsking] = useState<ConfirmationContent | null>(null);

  const current: OnboardingEmailTemplateContent = {
    subject,
    body,
    cc,
    recruiter: recruiter.trim() || null,
    // The People App stores the names trimmed; sending them so keeps the saved form equal to the stored one.
    requiredDocuments: requiredDocuments.map((name) => name.trim()),
  };
  const dirty = !sameContent(current, baseline);
  useWarnBeforeUnload(dirty);

  const badCc = invalidAddresses(cc).length > 0;
  const badDocuments = requiredDocumentProblems(requiredDocuments).some((p) => p !== null);
  const toList = () => void navigate(ONBOARDING_EMAILS_PATH);

  const store = async () => {
    setBusy(true);
    setProblem(null);
    try {
      if (mode.kind === "new") {
        const made = await create.mutateAsync({
          countryCode: mode.countryCode,
          employmentType: mode.employmentType,
          ...current,
        });
        showSuccess("Onboarding email saved");
        void navigate(`${ONBOARDING_EMAILS_PATH}/${made.id}`, { replace: true });
        return;
      }
      if (!meta || !stored) return;
      const saved = await save.mutateAsync({ version: meta.version, ...current });
      setBaseline(current);
      setMeta({ version: saved.version, updatedBy: saved.updatedBy, updatedOn: saved.updatedOn });
      showSuccess("Onboarding email saved");
    } catch (err) {
      if (err instanceof HttpError && err.status === 409 && mode.kind === "edit") setProblem({ kind: "stale" });
      else setProblem({ kind: "text", text: describeError(err) });
    } finally {
      setBusy(false);
    }
  };

  const onSave = () => {
    const unknown = Array.from(new Set(unknownPlaceholders(`${subject}\n${body}`)));
    if (unknown.length > 0) {
      const names = unknown.map((n) => `[${n}]`).join(", ");
      setProblem({ kind: "text", text: `The email has ${names}, which the People App can't fill in.` });
      return;
    }
    const warnings = templateSaveWarnings(body, current.requiredDocuments);
    if (warnings.length > 0) {
      setAsking({
        title: "Save anyway?",
        text: warnings.join(" "),
        confirmLabel: "Save anyway",
        confirmAction: () => void store(),
      });
      return;
    }
    void store();
  };

  const onCancel = () => {
    if (!dirty) {
      toList();
      return;
    }
    setAsking({
      title: "Discard your changes?",
      text: "Your changes to this onboarding email haven't been saved.",
      confirmLabel: "Discard",
      cancelLabel: "Keep editing",
      confirmAction: toList,
    });
  };

  const doDelete = async () => {
    if (!stored || !meta) return;
    setBusy(true);
    setProblem(null);
    try {
      await remove.mutateAsync({ id: stored.id, version: meta.version });
    } catch (err) {
      setBusy(false);
      if (err instanceof HttpError && err.status === 409) setProblem({ kind: "stale" });
      else setProblem({ kind: "text", text: describeError(err) });
      return;
    }
    // The template's own read is dropped from the page before anything asks
    // the People App for it again: it would answer 404.
    onDeleted();
    showSuccess("Onboarding email deleted");
    toList();
  };

  const onDelete = () => {
    if (!stored) return;
    const n = files.length;
    const listed = n > 0 ? ` Files: ${files.map((f) => f.name).join(", ")}.` : "";
    setAsking({
      title: "Delete onboarding email?",
      text:
        `Delete the ${countryLabel(stored.countryCode, countries)} · ${stored.employmentType} onboarding email and its ${n} ${n === 1 ? "file" : "files"}? ` +
        `New joiners without an email sent yet will show no onboarding email until a new one is created.${listed}`,
      confirmLabel: "Delete",
      confirmColor: "error",
      confirmAction: () => void doDelete(),
    });
  };

  const [reloading, setReloading] = useState(false);
  const reload = async () => {
    setReloading(true);
    try {
      await onReload();
    } finally {
      setReloading(false);
    }
  };

  const pair = stored ?? (mode.kind === "new" ? mode : null);
  return (
    <Stack spacing={2.5}>
      <Box>
        <Typography variant="h6" component="h2">
          {pair && `${countryLabel(pair.countryCode, countries)} · ${pair.employmentType}`}
        </Typography>
        {meta && (
          <Typography variant="body2" color="text.secondary">
            Updated {dayLabel(meta.updatedOn)} by {meta.updatedBy}
          </Typography>
        )}
      </Box>

      {problem && (
        <Alert
          severity="error"
          action={
            problem.kind === "stale" ? (
              <Button color="inherit" size="small" disabled={reloading} onClick={() => void reload()}>
                Reload
              </Button>
            ) : undefined
          }
        >
          {problem.kind === "stale" ? STALE : problem.text}
        </Alert>
      )}

      <SubjectField value={subject} disabled={busy} onChange={setSubject} />

      <TemplateBodyField
        body={body}
        onChange={setBody}
        subject={subject}
        requiredDocuments={current.requiredDocuments}
        disabled={busy}
        initialView={mode.kind === "new" && mode.copyOf === null ? "html" : "visual"}
      />

      <CcField value={cc} disabled={busy} onChange={setCc} />

      <EmployeeEmailPicker
        label="Recruiter"
        value={recruiter}
        onChange={setRecruiter}
        disabled={busy}
        helperText={
          recruiter === "" ? "Only admins handle these new joiners while there's no recruiter." : undefined
        }
      />

      <RequiredDocumentsField value={requiredDocuments} onChange={setRequiredDocuments} disabled={busy} />

      {stored && <TemplateFilesSection templateId={stored.id} files={files} />}

      <Stack direction="row" spacing={1} sx={{ justifyContent: "space-between" }}>
        <Box>
          {mode.kind === "edit" && (
            <Button color="error" disabled={busy} onClick={onDelete}>
              Delete
            </Button>
          )}
        </Box>
        <Stack direction="row" spacing={1}>
          <Button onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button variant="contained" disabled={busy || badCc || badDocuments} onClick={onSave}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </Stack>
      </Stack>

      <ConfirmationDialog content={asking} onClose={() => setAsking(null)} />
    </Stack>
  );
}

// The subject, with an Insert menu for the placeholders that work in it.
function SubjectField({
  value,
  disabled,
  onChange,
}: {
  value: string;
  disabled: boolean;
  onChange: (subject: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  // Where the caret was when the field last had it: the menu takes focus away.
  const caret = useRef<[number, number] | null>(null);
  const [menu, setMenu] = useState<HTMLElement | null>(null);

  const remember = () => {
    const el = input.current;
    if (el) caret.current = [el.selectionStart ?? value.length, el.selectionEnd ?? value.length];
  };

  const insert = (text: string) => {
    setMenu(null);
    const [start, end] = caret.current ?? [value.length, value.length];
    onChange(value.slice(0, start) + text + value.slice(end));
    const after = start + text.length;
    caret.current = [after, after];
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelectionRange(after, after);
    });
  };

  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: "flex-start" }}>
      <TextField
        label="Subject"
        size="small"
        fullWidth
        value={value}
        disabled={disabled}
        inputRef={input}
        onChange={(e) => onChange(e.target.value)}
        onSelect={remember}
        onBlur={remember}
      />
      <Button
        size="small"
        startIcon={<PlusIcon size={16} />}
        disabled={disabled}
        aria-label="Insert into subject"
        onClick={(e) => setMenu(e.currentTarget)}
        sx={{ whiteSpace: "nowrap", mt: 0.5 }}
      >
        Insert
      </Button>
      <Menu anchorEl={menu} open={menu !== null} onClose={() => setMenu(null)}>
        {PLACEHOLDERS.filter((p) => p.inSubject).map((p) => (
          <MenuItem key={p.name} onClick={() => insert(placeholder(p.name))}>
            {p.label}
          </MenuItem>
        ))}
      </Menu>
    </Stack>
  );
}
