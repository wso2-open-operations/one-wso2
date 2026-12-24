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

import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Divider,
  FormControlLabel,
  IconButton,
  Skeleton,
  TextField,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import { Lock, MessageSquare, Trash2 } from "@wso2/oxygen-ui-icons-react";
import { useMemo, useState, type JSX } from "react";
import { useAddComment, useDeleteComment, useGetComments } from "@features/security/grc/modules/audit/api/useComments";
import { useGetTrailPage, type TrailEntry } from "@features/security/grc/modules/audit/api/useGetTrail";
import { useCurrentUserId } from "@features/security/grc/modules/audit/hooks/useCurrentUserId";
import { useAuditPrivileges } from "@features/security/grc/modules/audit/hooks/useAuditPrivileges";
import { AuditPrivilege } from "@features/security/grc/modules/audit/privileges";
import { formatTimestamp } from "@features/security/grc/modules/audit/utils/format";
import { dropRejectionCommentCopies } from "@features/security/grc/modules/audit/utils/timelineDedupe";
import { readDetails } from "@features/security/grc/modules/audit/utils/trailDetails";

/** One row of the thread: a typed comment, or a rejection reason from the trail. */
interface ThreadItem {
  key: string;
  at: string;
  author: string;
  content: string;
  isInternal: boolean;
  /** Set for rejection reasons — read-only (they live in the audit trail, so can't be deleted). */
  rejectionLabel?: string;
  /** Present only for typed comments (deletable). */
  commentId?: number;
  createdBy?: string;
  /** Login of the author, for rejection-copy matching (set on rejections too). */
  authorId?: string;
}

/**
 * A rejection reason from the audit trail. The backend also saves the reason as
 * a comment; {@link dropRejectionCommentCopies} removes that copy so only this
 * row (which carries the status chip) is shown.
 */
function rejectionToItem(e: TrailEntry): ThreadItem | null {
  if (e.action !== "REJECTED") return null;
  const d = readDetails(e.details);
  const content = typeof d.comment === "string" ? d.comment.trim() : "";
  if (content === "") return null;
  const to = typeof d.to === "string" ? d.to : "";
  return {
    key: `r-${e.id}`,
    at: e.createdAt,
    author: e.createdByName || e.createdBy || "Unknown",
    content,
    isInternal: false,
    authorId: e.createdBy,
    rejectionLabel: to.endsWith("NEED_CLARIFICATION") ? "Clarification requested" : "Sent back for changes",
  };
}

/**
 * One comment thread per control, spanning both the population and evidence
 * phases — available as soon as the control drawer is open, not gated on an
 * evidence/population round existing yet. Ticking "Internal only" marks a
 * comment is_internal, so the backend hides it from external auditors.
 */
export default function CommentsSection({
  auditId,
  controlId,
  canComment = true,
}: {
  auditId: number;
  controlId: number;
  canComment?: boolean;
}): JSX.Element {
  const comments = useGetComments(auditId, controlId);
  const { can } = useAuditPrivileges();
  // Same query and gate as the History tab (shared cache): rejection reasons are
  // written to the trail, which is internal-only, so only users who can view it
  // request it and get the reasons merged in here.
  const trail = useGetTrailPage(auditId, controlId, can(AuditPrivilege.ViewInternalComments));
  const addComment = useAddComment();
  const deleteComment = useDeleteComment();
  const currentUserId = useCurrentUserId();
  const isAdmin = can(AuditPrivilege.ManageControls);
  const canMarkInternal = can(AuditPrivilege.ViewInternalComments);

  const [text, setText] = useState("");
  const [internal, setInternal] = useState(false);
  // The backend caps the trail at the newest N entries; older rejection reasons
  // may be outside that window.
  const trailTruncated = trail.data !== undefined && trail.data.total > trail.data.items.length;

  const [deletingId, setDeletingId] = useState<number | null>(null);

  function handleAdd() {
    if (text.trim() === "") return;
    addComment.mutate(
      { auditId, controlId, content: text.trim(), isInternal: internal },
      { onSuccess: () => { setText(""); setInternal(false); } },
    );
  }

  function handleDelete(commentId: number) {
    setDeletingId(commentId);
    deleteComment.mutate(
      { auditId, controlId, commentId },
      { onSettled: () => setDeletingId(null) },
    );
  }

  const items = useMemo<ThreadItem[]>(() => {
    const out: ThreadItem[] = (comments.data ?? []).map((c) => ({
      key: `c-${c.id}`,
      at: c.createdAt,
      author: c.createdByName || c.createdBy || "Unknown",
      content: c.content,
      isInternal: c.isInternal,
      commentId: c.id,
      createdBy: c.createdBy,
      authorId: c.createdBy,
    }));
    for (const e of trail.data?.items ?? []) {
      const r = rejectionToItem(e);
      if (r) out.push(r);
    }
    // Oldest first, matching the existing comment order and the History tab.
    return dropRejectionCommentCopies(
      out.map((i) => ({ ...i, tone: i.rejectionLabel ? "rejected" : "comment", body: i.content })),
    ).sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
  }, [comments.data, trail.data]);

  return (
    <Box>
      {trail.isError && !comments.isLoading && !(comments.isError && comments.data === undefined) && (
        <Alert severity="warning" sx={{ mb: 1.5, fontSize: "0.8rem" }}>
          {trail.data === undefined
            ? "Couldn't load rejection reasons. Only regular comments are shown."
            : "Couldn't refresh rejection reasons. The latest one may be missing."}
        </Alert>
      )}
      {trailTruncated && !comments.isLoading && !(comments.isError && comments.data === undefined) && (
        <Alert severity="info" sx={{ mb: 1.5, fontSize: "0.8rem" }}>
          Only the most recent {trail.data?.items.length} history entries were checked, so older rejection
          reasons may not appear here. See the History tab for the full record.
        </Alert>
      )}
      {comments.isError && comments.data !== undefined && (
        <Alert
          severity="warning"
          sx={{ mb: 1.5, fontSize: "0.8rem" }}
          action={<Button color="inherit" size="small" onClick={() => void comments.refetch()}>Retry</Button>}
        >
          Couldn't refresh comments. The latest one may be missing.
        </Alert>
      )}
      {comments.isLoading ? (
        <Skeleton variant="rectangular" height={56} sx={{ borderRadius: 1, mb: 2 }} />
      ) : comments.isError && comments.data === undefined ? (
        <Typography variant="body2" color="error" sx={{ mb: 2 }}>Failed to load comments.</Typography>
      ) : items.length === 0 ? (
        <Box sx={{ py: 2, textAlign: "center", mb: 1 }}>
          <MessageSquare size={24} style={{ opacity: 0.2, margin: "0 auto 6px", display: "block" }} />
          <Typography variant="caption" color="text.secondary">No comments yet</Typography>
        </Box>
      ) : (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1, mb: 2 }}>
          {items.map((c) => (
            <Box
              key={c.key}
              sx={(theme) => ({
                borderLeft: "3px solid",
                // "rgba(59,130,246,0.6)" rather than a theme.palette.mode check:
                // this design system themes via CSS variables, so mode read
                // inside a plain sx callback doesn't reflect the active color
                // scheme (always resolves the light branch, even in dark mode —
                // see ControlDrawer.tsx's SampleSelectionCard for the same fix).
                borderColor: c.rejectionLabel
                  ? theme.palette.error.main
                  : c.isInternal ? theme.palette.warning.main : "rgba(59,130,246,0.6)",
                pl: 2, py: 0.75,
                borderRadius: "0 4px 4px 0",
              })}
            >
              <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.5 }}>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, flex: 1 }}>
                  {c.author} · {formatTimestamp(c.at)}
                </Typography>
                {c.rejectionLabel && (
                  <Chip
                    size="small"
                    label={c.rejectionLabel}
                    sx={{ height: 18, fontSize: "0.65rem" }}
                    color="error"
                    variant="outlined"
                  />
                )}
                {c.isInternal && (
                  <Chip
                    size="small"
                    icon={<Lock size={11} />}
                    label="Internal"
                    sx={{ height: 18, fontSize: "0.65rem", "& .MuiChip-icon": { ml: 0.5 } }}
                    color="warning"
                    variant="outlined"
                  />
                )}
                {canComment && c.commentId !== undefined && (isAdmin || c.createdBy === currentUserId) && (
                  <IconButton
                    size="small"
                    aria-label="Delete comment"
                    disabled={deletingId !== null}
                    onClick={() => handleDelete(c.commentId!)}
                    sx={{ p: 0.5, color: "error.main", "&:hover": { bgcolor: "rgba(220,38,38,0.06)" } }}
                  >
                    {deletingId === c.commentId
                      ? <CircularProgress size={12} color="inherit" />
                      : <Trash2 size={13} />}
                  </IconButton>
                )}
              </Box>
              <Typography variant="body2" sx={{ lineHeight: 1.7, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{c.content}</Typography>
            </Box>
          ))}
        </Box>
      )}

      {deleteComment.isError && (
        <Alert severity="error" sx={{ mb: 1.5, fontSize: "0.8rem" }}>
          {(deleteComment.error as Error).message}
        </Alert>
      )}

      {canComment && (
        <>
          <Divider sx={{ mb: 2 }} />

          {addComment.isError && (
            <Alert severity="error" sx={{ mb: 1.5, fontSize: "0.8rem" }}>
              {(addComment.error as Error).message}
            </Alert>
          )}

          <TextField
            fullWidth
            multiline
            minRows={3}
            placeholder="Add a comment…"
            value={text}
            onChange={(e) => setText(e.target.value)}
            size="small"
            sx={{ mb: 1 }}
          />
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, flexWrap: "wrap" }}>
            {canMarkInternal ? (
              <Tooltip title="Only compliance/internal staff will see this comment — hidden from the external auditor.">
                <FormControlLabel
                  control={<Checkbox size="small" checked={internal} onChange={(e) => setInternal(e.target.checked)} />}
                  label={<Typography variant="body2">Internal only</Typography>}
                />
              </Tooltip>
            ) : (
              <Box />
            )}
            <Button
              variant="contained"
              disableElevation
              disabled={text.trim().length === 0 || addComment.isPending}
              startIcon={<MessageSquare size={15} />}
              onClick={handleAdd}
              sx={{ textTransform: "none", fontWeight: 600 }}
            >
              {addComment.isPending ? "Posting…" : "Add Comment"}
            </Button>
          </Box>
        </>
      )}
    </Box>
  );
}
