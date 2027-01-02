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

// A template's files on its editor page: what is attached, with View or
// Download, Delete, and Upload. Files change at once, apart from the form's
// Save, and one at a time, each as its own request. PDFs and images open in
// the viewer; anything else is downloaded. While files upload, each picked
// file has a row saying how far it is, as the Careers app does.

import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, Box, Button, CircularProgress, LinearProgress, Stack, Typography } from "@wso2/oxygen-ui";
import { serverMessage } from "@api/errors";
import { HttpError } from "@api/http";
import ConfirmationDialog, { type ConfirmationContent } from "@components/confirmation-dialog/ConfirmationDialog";
import { peopleServiceUrls } from "@config/apiConfig";
import { ReceiptViewer } from "@features/finance/components/ReceiptViewer";
import { useAccessToken } from "@hooks/useAccessToken";
import { ONBOARDING_EMAIL_TEMPLATES_KEY, useDeleteTemplateFile, useUploadTemplateFile } from "../api/useOnboardingEmailTemplates";
import type { TemplateFile } from "../api/peopleOpsTypes";
import { downloadDocumentFile, fetchDocumentPreview } from "./documentFiles";
import { fileSize, sentOnLabel } from "./onboardingEmail";
import { TEMPLATE_FILE_ACCEPT, templateFileProblem } from "./templateFiles";
import {
  fileListItems,
  sendingState,
  uploadingLabel,
  type UploadRow,
  type UploadState,
} from "./templateUploadProgress";

// What the viewer can show inline, judged by the file's name.
const VIEWABLE = /\.(pdf|jpe?g|png)$/i;

const sameState = (a: UploadState, b: UploadState) =>
  a.kind === b.kind && (a.kind !== "sending" || b.kind !== "sending" || a.percent === b.percent);

// Where a picked file is, at the end of its row.
function uploadStatus(upload: UploadState): string {
  switch (upload.kind) {
    case "waiting":
      return "Waiting";
    case "sending":
      return `${upload.percent}%`;
    case "saving":
      return "Saving…";
  }
}

export default function TemplateFilesSection({ templateId, files }: { templateId: number; files: TemplateFile[] }) {
  const upload = useUploadTemplateFile(templateId);
  const remove = useDeleteTemplateFile(templateId);
  const getAccessToken = useAccessToken();
  const picker = useRef<HTMLInputElement>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [asking, setAsking] = useState<ConfirmationContent | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  // The picked files not saved yet, and which of them is being uploaded.
  const [rows, setRows] = useState<UploadRow[]>([]);
  const [position, setPosition] = useState<{ at: number; of: number } | null>(null);
  const answer = useRef<((yes: boolean) => void) | null>(null);
  const qc = useQueryClient();
  const mounted = useRef(true);

  // Leaving the page answers any open question with no, which also stops an
  // upload loop waiting on it.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      answer.current?.(false);
      answer.current = null;
    };
  }, []);

  const busy = working || upload.isPending || remove.isPending;
  const items = fileListItems(files, rows);

  // A new function only when the picked file changes: the viewer loads again
  // whenever it gets a new one.
  const load = useMemo(() => {
    if (viewing === null) return null;
    const url = peopleServiceUrls.onboardingEmailTemplateFile(templateId, viewing);
    return async () => fetchDocumentPreview(url, await getAccessToken());
  }, [viewing, templateId, getAccessToken]);

  const ask = (content: Omit<ConfirmationContent, "confirmAction">) =>
    new Promise<boolean>((resolve) => {
      answer.current = resolve;
      setAsking({ ...content, confirmAction: () => resolve(true) });
    });

  const closeQuestion = () => {
    answer.current?.(false);
    answer.current = null;
    setAsking(null);
  };

  const askReplace = (name: string) =>
    ask({
      title: `Replace ${name}?`,
      text: "The file already attached is replaced with this one.",
      confirmLabel: "Replace",
    });

  async function uploadAll(picked: File[]) {
    setWorking(true);
    setProblems([]);
    const found: string[] = [];
    // A problem shows as soon as it is found, as its file leaves the rows.
    const say = (problem: string) => {
      found.push(problem);
      setProblems([...found]);
    };
    // The files as they stand after each upload, for the total-size check.
    let current = files;
    // Every picked file waits in the list until its turn, and leaves it once
    // it is saved, refused or skipped.
    setRows(
      picked.map((file) => ({
        name: file.name,
        size: file.size,
        replace: current.some((f) => f.name === file.name),
        state: { kind: "waiting" },
      })),
    );
    const change = (name: string, change: Partial<UploadRow>) =>
      setRows((now) => {
        const at = now.findIndex((r) => r.name === name);
        if (at < 0) return now;
        const next = { ...now[at], ...change };
        if (next.replace === now[at].replace && sameState(next.state, now[at].state)) return now;
        return now.map((r, i) => (i === at ? next : r));
      });
    const drop = (name: string) => setRows((now) => now.filter((r) => r.name !== name));
    try {
      for (const [index, file] of picked.entries()) {
        if (!mounted.current) return;
        setPosition({ at: index + 1, of: picked.length });
        const problem = templateFileProblem(file, current);
        if (problem) {
          say(`${file.name}: ${problem}`);
          drop(file.name);
          continue;
        }
        let replace = current.some((f) => f.name === file.name);
        if (replace && !(await askReplace(file.name))) {
          drop(file.name);
          continue;
        }
        if (!mounted.current) return;
        for (;;) {
          change(file.name, { replace, state: sendingState(0) });
          try {
            current = await upload.mutateAsync({
              file,
              replace,
              onProgress: (share) => change(file.name, { state: sendingState(share) }),
            });
            break;
          } catch (err) {
            // Someone else attached this name since the list was read: read
            // it again, and ask the same question.
            if (err instanceof HttpError && err.status === 409 && !replace && mounted.current) {
              void qc.invalidateQueries({ queryKey: ONBOARDING_EMAIL_TEMPLATES_KEY });
              change(file.name, { state: { kind: "waiting" } });
              if (!(await askReplace(file.name))) break;
              replace = true;
              continue;
            }
            say(`${file.name}: ${serverMessage(err) ?? "Couldn't upload it."}`);
            break;
          }
        }
        drop(file.name);
      }
    } finally {
      if (mounted.current) {
        setRows([]);
        setPosition(null);
        setWorking(false);
      }
    }
  }

  function askDelete(name: string) {
    setAsking({
      title: `Delete ${name}?`,
      text: "The file is removed from this template. New joiners' emails stop attaching it. This can't be undone.",
      confirmLabel: "Delete",
      confirmColor: "error",
      confirmAction: () => {
        setProblems([]);
        remove.mutateAsync(name).catch((err: unknown) => {
          setProblems([`${name}: ${serverMessage(err) ?? "Couldn't delete it."}`]);
        });
      },
    });
  }

  function download(name: string) {
    setProblems([]);
    void (async () => {
      try {
        await downloadDocumentFile(
          peopleServiceUrls.onboardingEmailTemplateFile(templateId, name),
          await getAccessToken(),
          name,
        );
      } catch (err) {
        setProblems([`${name}: ${serverMessage(err) ?? "Couldn't download it."}`]);
      }
    })();
  }

  return (
    <Box component="section" aria-label="Files">
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", mb: 1 }}>
        <Typography variant="subtitle1" component="h3">
          Files
        </Typography>
        <Button
          size="small"
          variant="outlined"
          disabled={busy}
          startIcon={position ? <CircularProgress size={14} color="inherit" /> : undefined}
          onClick={() => picker.current?.click()}
        >
          {position ? uploadingLabel(position.at, position.of) : "Upload files"}
        </Button>
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          accept={TEMPLATE_FILE_ACCEPT}
          aria-label="Choose files to upload"
          onChange={(event) => {
            const picked = Array.from(event.target.files ?? []);
            event.target.value = "";
            if (picked.length > 0) void uploadAll(picked);
          }}
        />
      </Stack>
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
        PDF, JPG, PNG, DOCX or XLSX, up to 10 MB each and 20 MB in all. They're attached to every email sent from this
        template.
      </Typography>

      {problems.length > 0 && (
        <Alert severity="error" sx={{ mb: 1 }}>
          {problems.map((p) => (
            <div key={p}>{p}</div>
          ))}
        </Alert>
      )}

      {items.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No files attached.
        </Typography>
      ) : (
        <Box component="ul" role="list" aria-label="Attached files" sx={{ listStyle: "none", p: 0, m: 0 }}>
          {items.map(({ key, name, size, file, upload }) => (
            <Stack
              component="li"
              key={key}
              aria-label={name}
              direction="row"
              spacing={1.5}
              sx={{ alignItems: "center", py: 0.75, borderBottom: 1, borderColor: "divider", fontSize: 14 }}
            >
              <Box sx={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
                {name}
                {(upload?.kind === "sending" || upload?.kind === "saving") && (
                  <LinearProgress
                    aria-label={`Uploading ${name}`}
                    variant={upload.kind === "sending" ? "determinate" : "indeterminate"}
                    value={upload.kind === "sending" ? upload.percent : undefined}
                    sx={{ mt: 0.75, maxWidth: 360, borderRadius: 1 }}
                  />
                )}
              </Box>
              <Typography component="span" variant="caption" color="text.secondary">
                {fileSize(size)}
              </Typography>
              {upload && (
                <Typography
                  component="span"
                  variant="caption"
                  color={upload.kind === "waiting" ? "text.secondary" : "text.primary"}
                  sx={{ whiteSpace: "nowrap" }}
                >
                  {uploadStatus(upload)}
                </Typography>
              )}
              {file && (
                <>
                  <Typography component="span" variant="caption" color="text.secondary" sx={{ whiteSpace: "nowrap" }}>
                    {sentOnLabel(file.uploadedOn)}
                  </Typography>
                  {VIEWABLE.test(file.name) ? (
                    <Button size="small" onClick={() => setViewing(file.name)} aria-label={`View ${file.name}`}>
                      View
                    </Button>
                  ) : (
                    <Button size="small" onClick={() => download(file.name)} aria-label={`Download ${file.name}`}>
                      Download
                    </Button>
                  )}
                  <Button
                    size="small"
                    color="error"
                    disabled={busy}
                    onClick={() => askDelete(file.name)}
                    aria-label={`Delete ${file.name}`}
                  >
                    Delete
                  </Button>
                </>
              )}
            </Stack>
          ))}
        </Box>
      )}

      <ConfirmationDialog content={asking} onClose={closeQuestion} />
      <ReceiptViewer title={viewing ?? "File"} load={load} onClose={() => setViewing(null)} />
    </Box>
  );
}
