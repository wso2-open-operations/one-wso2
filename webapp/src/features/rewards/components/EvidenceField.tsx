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

import { useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent, type JSX, type ReactNode } from "react";
import { alpha, Box, Button, IconButton, LinearProgress, Typography } from "@wso2/oxygen-ui";
import { FileTextIcon, UploadIcon, XIcon } from "@wso2/oxygen-ui-icons-react";
import {
  EVIDENCE_ACCEPT,
  MAX_EVIDENCE_BYTES,
  MAX_EVIDENCE_FILES,
  type EvidenceUploads,
  type UploadItem,
} from "../api/useEvidenceUpload";

const KB = 1024;
const MB = KB * KB;

/** A size as a file list shows it: "312 KB", "1.2 MB". */
function sizeLabel(bytes: number): string {
  if (bytes < KB) return `${bytes} B`;
  if (bytes < MB) return `${Math.round(bytes / KB)} KB`;
  return `${(bytes / MB).toFixed(1)} MB`;
}

/** What a row's status says for each state of its upload; a failed row has its alert instead. */
const STATUS_TEXT: Readonly<Record<UploadItem["status"], string>> = {
  uploading: "Uploading…",
  done: "Uploaded",
  failed: "",
};

interface FileRowProps {
  readonly item: UploadItem;
  readonly disabled: boolean;
  readonly onRemove: () => void;
  readonly onRetry: () => void;
}

/** One file: its name and size, how its upload stands, and Remove (and Retry when it failed). */
function FileRow({ item, disabled, onRemove, onRetry }: FileRowProps): JSX.Element {
  const failed = item.status === "failed";
  return (
    <Box
      component="li"
      sx={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 1,
        px: 1.5,
        py: 1,
        border: 1,
        borderColor: failed ? "error.main" : "divider",
        borderRadius: 1,
      }}
    >
      <FileTextIcon size={18} aria-hidden="true" />
      {/* Text, never markup: a file name is whatever the file was called. */}
      <Typography variant="body2" noWrap title={item.name} sx={{ flex: "1 1 160px", minWidth: 0 }}>
        {item.name}
      </Typography>
      <Typography variant="caption" color="text.secondary">
        {sizeLabel(item.size)}
      </Typography>
      {/*
        Always in the row, so a screen reader announces the change of its text: a live region that is inserted
        together with its text is announced unreliably. A failed row says so in its own alert instead.
      */}
      <Typography
        role="status"
        variant="caption"
        color="text.secondary"
        // An empty status takes no room: the row's gap before it is taken back.
        sx={{ "&:empty": { ml: -1 } }}
      >
        {STATUS_TEXT[item.status]}
      </Typography>
      <IconButton
        size="small"
        aria-label={`Remove ${item.name}`}
        data-remove-file={item.localId}
        disabled={disabled}
        onClick={onRemove}
      >
        <XIcon size={16} aria-hidden="true" />
      </IconButton>
      {item.status === "uploading" ? (
        <LinearProgress aria-label={`Uploading ${item.name}`} sx={{ flexBasis: "100%", borderRadius: 1 }} />
      ) : null}
      {failed ? (
        <Box sx={{ flexBasis: "100%", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1 }}>
          <Typography role="alert" variant="caption" color="error">
            {item.error}
          </Typography>
          <Button size="small" aria-label={`Retry ${item.name}`} disabled={disabled} onClick={onRetry}>
            Retry
          </Button>
        </Box>
      ) : null}
    </Box>
  );
}

interface EvidenceFieldProps {
  /** The form's uploads: the page owns the hook, because Send needs its ids and counts. */
  readonly uploads: EvidenceUploads;
  /** The form's message about the evidence, such as "Add at least one file or link." */
  readonly error?: ReactNode;
  /** True while the claim is being sent: nothing can be added, removed or retried, so what is sent is what is shown. */
  readonly disabled?: boolean;
}

/**
 * The files of a claim: a drop zone with a Browse button, then one row per file with its own progress, Retry
 * when it failed and Remove. A file that cannot be taken (wrong kind, over 5 MB, a fourth) is named with the
 * reason and nothing is sent for it.
 */
export default function EvidenceField({ uploads, error, disabled = false }: EvidenceFieldProps): JSX.Element {
  const input = useRef<HTMLInputElement>(null);
  const browse = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const hintId = useId();
  const [over, setOver] = useState(false);
  // Where focus goes once a removed row is gone: the Remove button of the row that follows it (the localId), or
  // Browse (null) when none does. `undefined` means no removal is waiting for its focus.
  const afterRemove = useRef<string | null | undefined>(undefined);

  // The removed row held focus, and with it gone focus would fall to the page. This runs on the render that no
  // longer has the row.
  useEffect(() => {
    if (afterRemove.current === undefined) return;
    const next = afterRemove.current;
    afterRemove.current = undefined;
    const row = next === null ? null : list.current?.querySelector<HTMLElement>(`[data-remove-file="${next}"]`);
    (row ?? browse.current)?.focus();
  }, [uploads.items]);

  const remove = (localId: string) => {
    const at = uploads.items.findIndex((item) => item.localId === localId);
    if (at >= 0) afterRemove.current = uploads.items[at + 1]?.localId ?? null;
    uploads.remove(localId);
  };

  const take = (picked: ArrayLike<File> | null | undefined) => {
    if (picked) uploads.add(Array.from(picked));
  };
  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.currentTarget.files ?? []);
    // Cleared so picking the same file again (after Remove, say) still fires.
    e.currentTarget.value = "";
    take(picked);
  };
  const drop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    setOver(false);
    if (!disabled) take(e.dataTransfer.files);
  };

  return (
    <Box ref={list} sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
      <Box
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        sx={(theme) => ({
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 1,
          p: 3,
          textAlign: "center",
          border: 2,
          borderStyle: "dashed",
          borderColor: over ? "primary.main" : "divider",
          borderRadius: 1.5,
          bgcolor: over ? alpha(theme.palette.primary.main, 0.06) : "transparent",
        })}
      >
        <UploadIcon size={24} aria-hidden="true" />
        <Typography variant="body2">
          Drop files here or{" "}
          <Button
            ref={browse}
            variant="text"
            aria-label="Browse for files"
            aria-describedby={hintId}
            disabled={disabled}
            onClick={() => input.current?.click()}
            sx={{ minWidth: 0, p: 0, verticalAlign: "baseline", textDecoration: "underline", fontWeight: 600 }}
          >
            browse
          </Button>
        </Typography>
        <Typography id={hintId} variant="caption" color="text.secondary">
          PDF, JPG or PNG · up to {MAX_EVIDENCE_BYTES / MB} MB each · up to {MAX_EVIDENCE_FILES} files
        </Typography>
        <input
          ref={input}
          type="file"
          multiple
          accept={EVIDENCE_ACCEPT}
          hidden
          aria-label="Choose evidence files"
          disabled={disabled}
          onChange={pick}
        />
      </Box>
      {uploads.refusals.length > 0 ? (
        <Box role="alert" sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
          {uploads.refusals.map((refusal, index) => (
            <Typography key={`${index}-${refusal.name}`} variant="body2" color="error">
              <strong>{refusal.name}</strong> {refusal.message}
            </Typography>
          ))}
        </Box>
      ) : null}
      {uploads.items.length > 0 ? (
        <Box
          component="ul"
          aria-label="Files to send"
          sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexDirection: "column", gap: 1 }}
        >
          {uploads.items.map((item) => (
            <FileRow
              key={item.localId}
              item={item}
              disabled={disabled}
              onRemove={() => remove(item.localId)}
              onRetry={() => uploads.retry(item.localId)}
            />
          ))}
        </Box>
      ) : null}
      {error ? (
        <Typography role="alert" variant="caption" color="error">
          {error}
        </Typography>
      ) : null}
    </Box>
  );
}
