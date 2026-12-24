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

import { Alert, Box, Button, Checkbox, Chip, CircularProgress, IconButton, Skeleton, Typography } from "@wso2/oxygen-ui";
import { Download, ExternalLink, FileText, RotateCcw, Trash2 } from "@wso2/oxygen-ui-icons-react";
import { Fragment, useState, type JSX } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useGetEvidence, evidenceQueryKey, type EvidenceFile } from "@features/security/grc/modules/audit/api/useGetEvidence";
import { groupIntoBatches } from "@features/security/grc/modules/audit/utils/evidenceBatches";
import { controlsQueryKey } from "@features/security/grc/modules/audit/api/useGetControls";
import { trailQueryKey } from "@features/security/grc/modules/audit/api/useGetTrail";
import { aiValidationQueryKey } from "@features/security/grc/modules/audit/api/useGetAIValidation";
import { useAuthApiClient } from "@features/security/grc/shim/useAuthApiClient";
import { BACKEND_BASE_URL } from "@features/security/grc/shim/apiConfig";
import { formatTimestamp } from "@features/security/grc/modules/audit/utils/format";
import { downloadBlob, viewOrDownloadBlob } from "@features/security/grc/modules/audit/utils/fileView";
import { extractErrorMessage } from "@features/security/grc/modules/audit/api/apiError";
import { useCurrentUserId } from "@features/security/grc/modules/audit/hooks/useCurrentUserId";
import RoundStatusChip from "@features/security/grc/modules/audit/components/RoundStatusChip";
import type { RoundStatus } from "@features/security/grc/modules/audit/types/audit";

// Rounded, outlined tick-box shared by the select-all bar and every file row.
const checkboxSx = {
  p: 0.25,
  color: "divider",
  "& .MuiSvgIcon-root": { fontSize: 20 },
} as const;

function sizeLabel(bytes: number | null): string {
  if (bytes === null) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * One "<label> <when> · <who>" line above a group of files, with the round's
 * status chip. The chip repeats on every batch header in a round because the
 * status covers the whole round: a round only accepts more files while it is
 * SUBMITTED, so anything added later was already there when it was decided,
 * and a reader looking at the later group needs to see that verdict too.
 */
function renderHeader(label: string, at: string, byName: string, status: RoundStatus, spaced = false): JSX.Element {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, ...(spaced ? { mt: 0.25 } : {}) }}>
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
        {label} {formatTimestamp(at)}{byName ? ` · ${byName}` : ""}
      </Typography>
      <RoundStatusChip status={status} />
    </Box>
  );
}

/**
 * Lists the files a team submitted for a control so they can be viewed/downloaded.
 * Pass `canDelete` to show per-file remove buttons (submitter view at step 1).
 * A remove button only shows on what the caller uploaded, because the backend
 * refuses anyone else with a 403; `canDeleteAny` (ManageControls) lifts that.
 *
 * Deleting the last file empties the submission, so the backend sends the control
 * back to EVIDENCE_PENDING; `onStatusChange` lets the caller reflect that without
 * waiting for a refetch.
 *
 * Pass `rejectionReason` only at call sites rendering while control.status is
 * plain EVIDENCE_PENDING — internal-review reject and a status override both
 * land there (same rank as a brand-new control, see controlStatusRank in the
 * entity), so unlike EVIDENCE_NEED_CLARIFICATION (whose name already says
 * "this was sent back"), EVIDENCE_PENDING alone can't tell a first-time
 * submission from a resubmission. Pass `control.comments ?? null`; never pass
 * it at all for EVIDENCE_NEED_CLARIFICATION, whose status label already
 * covers this. Undefined skips the note outright; null still shows it (with
 * generic wording) as long as a prior round's files are on record.
 */
export default function SubmittedEvidenceList({
  auditId,
  controlId,
  canDelete = false,
  canDeleteAny = false,
  rejectionReason,
  onStatusChange,
}: {
  auditId: number;
  controlId: number;
  canDelete?: boolean;
  canDeleteAny?: boolean;
  rejectionReason?: string | null;
  onStatusChange?: (status: string) => void;
}): JSX.Element {
  const { data, isLoading, isError } = useGetEvidence(auditId, controlId, true);
  const authFetch = useAuthApiClient();
  const currentUserId = useCurrentUserId();
  const queryClient = useQueryClient();
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [downloadingSelected, setDownloadingSelected] = useState(false);

  function toggleSelected(fileId: number): void {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(fileId)) next.delete(fileId);
      else next.add(fileId);
      return next;
    });
  }

  // Downloads each ticked file on its own through the single-file endpoint, one
  // after another (browsers drop or prompt on a burst of simultaneous downloads).
  // A failure on one file doesn't stop the rest; the names that failed are reported.
  // Fetches a file through its read endpoint and saves it; throws on a non-OK response.
  async function fetchAndDownload(readUrl: string, fileName: string): Promise<void> {
    const res = await authFetch(`${BACKEND_BASE_URL}${readUrl}`);
    if (!res.ok) throw new Error(`Download failed (${res.status})`);
    downloadBlob(await res.blob(), fileName);
  }

  async function handleDownloadSelected(): Promise<void> {
    setDownloadError(null);
    setDownloadingSelected(true);
    const failed: { id: number; fileName: string }[] = [];
    const picked = (data ?? []).flatMap((sub) => sub.files ?? []).filter((f) => selected.has(f.id));
    for (const f of picked) {
      if (!f.readUrl) continue;
      try {
        await fetchAndDownload(f.readUrl, f.fileName);
      } catch {
        failed.push({ id: f.id, fileName: f.fileName });
      }
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    if (failed.length > 0) {
      setDownloadError(`Failed to download: ${failed.map((f) => f.fileName).join(", ")}`);
      setSelected(new Set(failed.map((f) => f.id)));
    } else {
      setSelected(new Set());
    }
    setDownloadingSelected(false);
  }

  async function handleView(readUrl: string, fileName: string): Promise<void> {
    setDownloadError(null);
    try {
      const res = await authFetch(`${BACKEND_BASE_URL}${readUrl}`);
      if (!res.ok) throw new Error(`Download failed (${res.status})`);
      const blob = await res.blob();
      viewOrDownloadBlob(blob, fileName);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : "Failed to download file");
    }
  }

  async function handleDownload(readUrl: string, fileName: string): Promise<void> {
    setDownloadError(null);
    try {
      await fetchAndDownload(readUrl, fileName);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : "Failed to download file");
    }
  }

  async function handleDelete(fileId: number, evidenceId: number): Promise<void> {
    setDeleteError(null);
    setDeletingId(fileId);
    try {
      const res = await authFetch(
        `${BACKEND_BASE_URL}/api/v1/audits/${auditId}/controls/${controlId}/evidence/files/${fileId}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        throw new Error(await extractErrorMessage(res, `Failed to remove file (${res.status})`));
      }
      // The backend reports the control status after the delete: removing the
      // last file sends the submission back to EVIDENCE_PENDING.
      const { status } = (await res.json().catch(() => ({}))) as { status?: string };
      await queryClient.invalidateQueries({ queryKey: evidenceQueryKey(auditId, controlId) });
      void queryClient.invalidateQueries({ queryKey: controlsQueryKey(auditId) });
      void queryClient.invalidateQueries({ queryKey: trailQueryKey(auditId, controlId) });
      void queryClient.invalidateQueries({ queryKey: aiValidationQueryKey(evidenceId) });
      if (status) onStatusChange?.(status);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Failed to remove file");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleDeleteRound(evidenceId: number): Promise<void> {
    setDeleteError(null);
    setDeletingId(evidenceId);
    try {
      const res = await authFetch(
        `${BACKEND_BASE_URL}/api/v1/audits/${auditId}/controls/${controlId}/evidence/${evidenceId}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        throw new Error(await extractErrorMessage(res, `Failed to remove submission (${res.status})`));
      }
      const { status } = (await res.json().catch(() => ({}))) as { status?: string };
      await queryClient.invalidateQueries({ queryKey: evidenceQueryKey(auditId, controlId) });
      void queryClient.invalidateQueries({ queryKey: controlsQueryKey(auditId) });
      void queryClient.invalidateQueries({ queryKey: trailQueryKey(auditId, controlId) });
      if (status) onStatusChange?.(status);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Failed to remove submission");
    } finally {
      setDeletingId(null);
    }
  }

  if (isLoading) {
    return <Skeleton variant="rectangular" height={56} sx={{ borderRadius: 1 }} />;
  }
  if (isError) {
    return <Typography variant="body2" color="error">Failed to load submitted evidence.</Typography>;
  }

  // A resubmission creates a new round, and deleting a round's last file leaves
  // an otherwise-empty round behind. Drop rounds with no files so the list shows
  // one "Submitted …" header per round that actually holds evidence. Every round
  // with content stays listed regardless of its status — a rejected round stays
  // visible alongside the resubmission that superseded it, matching population's
  // file list, which never drops earlier files either.
  const allRounds = data ?? [];
  const submissions = allRounds.filter((s) => (s.files?.length ?? 0) > 0 || Boolean(s.attestation));

  // Earlier rounds stay listed for the record but read-only: a superseded round
  // was already reviewed (possibly rejected), so its files aren't the
  // submitter's to remove. The API returns rounds newest first; the newest is
  // taken from every round, not just those with content, so emptying the
  // latest round doesn't make the rejected one before it deletable.
  const latestRoundId = allRounds[0]?.id;
  // Non-admins may only remove what they uploaded (files can be added to a
  // round by several people), mirroring the backend's uploader check.
  const canRemoveFrom = (roundId: number, createdBy: string) =>
    canDelete &&
    roundId === latestRoundId &&
    (canDeleteAny || (currentUserId !== null && createdBy === currentUserId));

  // Only note a resubmission when this call site opted in (rejectionReason
  // passed, meaning control.status is plain EVIDENCE_PENDING) and there is
  // something to resubmit — either a reason was given, or a prior round's
  // files are still on record (a reject with no comment, or a status
  // override). A brand-new control at EVIDENCE_PENDING with neither has
  // nothing to flag as "sent back".
  const showResubmissionNote = rejectionReason !== undefined && (submissions.length > 0 || Boolean(rejectionReason));
  const resubmissionNote = showResubmissionNote && (
    <Box sx={{ display: "flex", alignItems: "flex-start", gap: 0.75 }}>
      <RotateCcw size={13} color="#b45309" style={{ flexShrink: 0, marginTop: 2 }} />
      <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
        {rejectionReason ? `Sent back for revision: ${rejectionReason}` : "Resubmit to continue."}
      </Typography>
    </Box>
  );

  if (submissions.length === 0) {
    return (
      <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
        {resubmissionNote}
        <Typography variant="body2" color="text.secondary">No evidence files submitted yet.</Typography>
      </Box>
    );
  }

  // One row per file, shared by every batch in every round.
  function renderFile(f: EvidenceFile, evidenceId: number): JSX.Element {
    return (
      <Box
        key={f.id}
        sx={{ display: "flex", alignItems: "center", gap: 1, px: 1.5, py: 1.1, borderRadius: 2, border: "1px solid", borderColor: "divider", bgcolor: "background.paper", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}
      >
        {f.readUrl && (
          <Checkbox
            checked={selected.has(f.id)}
            disabled={downloadingSelected}
            onChange={() => toggleSelected(f.id)}
            slotProps={{ input: { "aria-label": `Select ${f.fileName}` } }}
            sx={checkboxSx}
          />
        )}
        <FileText size={15} />
        <Typography variant="body2" sx={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {f.fileName}
        </Typography>
        {f.fileSize !== null && (
          <Typography variant="caption" color="text.secondary">{sizeLabel(f.fileSize)}</Typography>
        )}
        {f.readUrl ? (
          <>
            <Button
              size="small"
              onClick={() => { void handleView(f.readUrl as string, f.fileName); }}
              startIcon={<ExternalLink size={13} />}
              sx={{ textTransform: "none", minWidth: 0 }}
            >
              View
            </Button>
            <IconButton
              size="small"
              aria-label={`Download ${f.fileName}`}
              onClick={() => { void handleDownload(f.readUrl as string, f.fileName); }}
              sx={{ p: 0.5 }}
            >
              <Download size={14} />
            </IconButton>
          </>
        ) : (
          <Typography variant="caption" color="text.disabled">unavailable</Typography>
        )}
        {canRemoveFrom(evidenceId, f.createdBy) && (
          <IconButton
            size="small"
            aria-label={`Remove ${f.fileName}`}
            disabled={deletingId !== null}
            onClick={() => { void handleDelete(f.id, evidenceId); }}
            sx={{ p: 0.5, color: "error.main", "&:hover": { bgcolor: "rgba(220,38,38,0.06)" } }}
          >
            {deletingId === f.id
              ? <CircularProgress size={13} color="inherit" />
              : <Trash2 size={14} />}
          </IconButton>
        )}
      </Box>
    );
  }

  // Only files with a readUrl can be downloaded, so only those are selectable.
  const downloadableIds = submissions.flatMap((sub) => (sub.files ?? []).filter((f) => f.readUrl).map((f) => f.id));
  const allSelected = downloadableIds.length > 0 && downloadableIds.every((id) => selected.has(id));
  const selectedCount = downloadableIds.filter((id) => selected.has(id)).length;

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
      {resubmissionNote}
      {downloadableIds.length > 1 && (
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, py: 0.5 }}>
          <Checkbox
            checked={allSelected}
            indeterminate={selectedCount > 0 && !allSelected}
            disabled={downloadingSelected}
            onChange={() => setSelected(allSelected ? new Set() : new Set(downloadableIds))}
            slotProps={{ input: { "aria-label": "Select all files" } }}
            sx={checkboxSx}
          />
          <Typography variant="body1" sx={{ fontWeight: 500 }}>Select all</Typography>
          <Chip
            size="small"
            label={selectedCount > 0 ? `${selectedCount} of ${downloadableIds.length} selected` : `(${downloadableIds.length} files)`}
            sx={{ bgcolor: "action.selected", color: "text.secondary", fontWeight: 500 }}
          />
          <Box sx={{ flex: 1 }} />
          <Button
            variant="outlined"
            color="inherit"
            size="small"
            disabled={selectedCount === 0 || downloadingSelected}
            onClick={() => { void handleDownloadSelected(); }}
            startIcon={downloadingSelected ? <CircularProgress size={13} color="inherit" /> : <Download size={14} />}
            sx={{ textTransform: "none", borderRadius: 1.5, borderColor: "divider", bgcolor: "background.paper", boxShadow: "0 1px 2px rgba(0,0,0,0.06)", px: 1.25, py: 0.25, fontSize: "0.8rem" }}
          >
            Download selected
          </Button>
        </Box>
      )}
      {(downloadError ?? deleteError) && (
        <Alert
          severity="error"
          onClose={() => { setDownloadError(null); setDeleteError(null); }}
          sx={{ fontSize: "0.8rem" }}
        >
          {downloadError ?? deleteError}
        </Alert>
      )}
      {submissions.map((sub) => {
        // The round header names the original submission only; each later
        // "Add Files" action gets its own header with its own uploader and time.
        const batches = groupIntoBatches(sub);
        const [firstBatch, ...laterBatches] = batches;
        const submitter = firstBatch?.byName || sub.createdByName || sub.createdBy || "";
        return (
        <Box key={sub.id} sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
          {renderHeader("Submitted", firstBatch?.at ?? sub.createdAt, submitter, sub.status)}
          {(sub.files?.length ?? 0) === 0 && sub.attestation && (
            <Box
              sx={{ display: "flex", alignItems: "flex-start", gap: 1, px: 1.5, py: 1.1, borderRadius: 2, border: "1px solid", borderColor: "divider", bgcolor: "background.paper", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}
            >
              <FileText size={15} style={{ flexShrink: 0, marginTop: 2 }} />
              <Box sx={{ flex: 1 }}>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, display: "block" }}>
                  Completed without files.
                </Typography>
                <Typography variant="body2" sx={{ lineHeight: 1.6 }}>{sub.attestation}</Typography>
              </Box>
              {canRemoveFrom(sub.id, sub.createdBy) && (
                <IconButton
                  size="small"
                  aria-label="Remove submission"
                  disabled={deletingId !== null}
                  onClick={() => { void handleDeleteRound(sub.id); }}
                  sx={{ p: 0.5, color: "error.main", "&:hover": { bgcolor: "rgba(220,38,38,0.06)" } }}
                >
                  {deletingId === sub.id
                    ? <CircularProgress size={13} color="inherit" />
                    : <Trash2 size={14} />}
                </IconButton>
              )}
            </Box>
          )}
          {firstBatch?.files.map((f) => renderFile(f, sub.id))}
          {laterBatches.map((b) => (
            <Fragment key={b.key}>
              {renderHeader("Added", b.at, b.byName, sub.status, true)}
              {b.files.map((f) => renderFile(f, sub.id))}
            </Fragment>
          ))}
        </Box>
        );
      })}
    </Box>
  );
}
