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

import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Divider,
  FormControlLabel,
  IconButton,
  MenuItem,
  Paper,
  Skeleton,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import { CopyIcon } from "@wso2/oxygen-ui-icons-react";
import { useNotifications } from "@context/notifications/NotificationsContext";
import type { MeetingPart } from "../api/salesTypes";
import { partLabel } from "../util/meetingParts";
import { describeError } from "../util/salesError";
import { DEFAULT_EXPIRY_HOURS, EXPIRY_HOURS, formatExpiry, type ExpiryHours } from "./shareExpiry";
import type { CallShares, ShareLink } from "./shareTypes";
import { useCreateShare, useTurnOffShare } from "./useShares";

/**
 * The call page's "Share externally" tab: make a public link a customer can open without
 * signing in, and see or turn off the links already made.
 *
 * Nothing is emailed: the AM copies the link and sends it. Anyone with the link can watch
 * until it expires; nobody's viewing is recorded. The page only shows the tab to someone
 * echo-backend lets share the call, and echo-backend checks again on every request.
 */
export default function ShareExternallyTab({ meetingId, shares }: { meetingId: number; shares: CallShares }) {
  const { showSuccess, showError } = useNotifications();
  const create = useCreateShare(meetingId);
  const turnOff = useTurnOffShare(meetingId);

  const [picked, setPicked] = useState<number[]>(() => shares.recordings.map((r) => r.id));
  const [includeTranscript, setIncludeTranscript] = useState(shares.hasTranscript);
  const [includeSmartNotes, setIncludeSmartNotes] = useState(shares.hasSmartNotes);
  const [hours, setHours] = useState<ExpiryHours>(DEFAULT_EXPIRY_HOURS);
  const [created, setCreated] = useState<ShareLink | null>(null);

  const canCreate = picked.length > 0 && !create.isPending;

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      showSuccess("Link copied.");
    } catch {
      showError("The link could not be copied. Select it and copy it instead.");
    }
  };

  const submit = async () => {
    try {
      const link = await create.mutateAsync({
        recordingIds: picked.length === shares.recordings.length ? [] : picked,
        includeTranscript,
        includeSmartNotes,
        expiresInHours: hours,
      });
      setCreated(link);
      await copy(link.url);
    } catch (error: unknown) {
      showError(describeError(error));
    }
  };

  return (
    <Box sx={{ maxHeight: "60vh", overflowY: "auto", pr: 1 }}>
      <Stack spacing={2.5}>
        <Box>
          <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
            New link
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Anyone with the link can watch until it expires, without signing in. Nothing is
            emailed: copy the link and send it to the customer yourself.
          </Typography>
        </Box>

        {shares.recordings.length > 1 && (
          <Box>
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 0.5 }}>
              Recording
            </Typography>
            <Stack>
              {shares.recordings.map((recording, i) => (
                <FormControlLabel
                  key={recording.id}
                  label={partLabel(recording, i)}
                  control={
                    <Checkbox
                      size="small"
                      checked={picked.includes(recording.id)}
                      onChange={(e) =>
                        setPicked((now) =>
                          e.target.checked
                            ? shares.recordings.map((r) => r.id).filter((id) => id === recording.id || now.includes(id))
                            : now.filter((id) => id !== recording.id),
                        )
                      }
                    />
                  }
                />
              ))}
            </Stack>
            {picked.length === 0 && (
              <Typography variant="caption" color="error">
                Pick at least one part.
              </Typography>
            )}
          </Box>
        )}

        <Box>
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 0.5 }}>
            Include
          </Typography>
          <Stack>
            <FormControlLabel
              label="Transcript"
              disabled={!shares.hasTranscript}
              control={
                <Checkbox
                  size="small"
                  checked={includeTranscript}
                  onChange={(e) => setIncludeTranscript(e.target.checked)}
                />
              }
            />
            <FormControlLabel
              label="Smart notes"
              disabled={!shares.hasSmartNotes}
              control={
                <Checkbox
                  size="small"
                  checked={includeSmartNotes}
                  onChange={(e) => setIncludeSmartNotes(e.target.checked)}
                />
              }
            />
          </Stack>
        </Box>

        <Box>
          <TextField
            select
            size="small"
            label="Link lasts"
            value={hours}
            onChange={(e) => setHours(Number(e.target.value) as ExpiryHours)}
            sx={{ minWidth: 180 }}
          >
            {EXPIRY_HOURS.map((h) => (
              <MenuItem key={h} value={h}>
                {h} hours
              </MenuItem>
            ))}
          </TextField>
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
            Counted from when you create the link.
          </Typography>
        </Box>

        <Box>
          <Button variant="contained" onClick={() => void submit()} disabled={!canCreate}>
            {create.isPending ? "Creating…" : "Create link"}
          </Button>
        </Box>

        {created && (
          <Alert severity="success" onClose={() => setCreated(null)}>
            Link created and copied. Send it to the customer.
            <LinkField url={created.url} onCopy={() => void copy(created.url)} />
          </Alert>
        )}

        <Divider />

        <Box>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>
            Links
          </Typography>
          {shares.links.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              No links yet.
            </Typography>
          ) : (
            <Stack spacing={1.5}>
              {shares.links.map((link) => (
                <LinkRow
                  key={link.id}
                  link={link}
                  recordings={shares.recordings}
                  onCopy={() => void copy(link.url)}
                  turningOff={turnOff.isPending && turnOff.variables === link.id}
                  onTurnOff={async () => {
                    try {
                      await turnOff.mutateAsync(link.id);
                      if (created?.id === link.id) setCreated(null);
                      showSuccess("Link turned off. It no longer works.");
                    } catch (error: unknown) {
                      showError(describeError(error));
                    }
                  }}
                />
              ))}
            </Stack>
          )}
        </Box>
      </Stack>
    </Box>
  );
}

/** A link, readable and selectable, with a copy button. */
function LinkField({ url, onCopy }: { url: string; onCopy: () => void }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mt: 0.5, minWidth: 0 }}>
      <Typography
        variant="body2"
        sx={{ fontFamily: "monospace", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
        title={url}
      >
        {url}
      </Typography>
      <Tooltip title="Copy link">
        <IconButton size="small" onClick={onCopy} aria-label="Copy link">
          <CopyIcon size={16} />
        </IconButton>
      </Tooltip>
    </Box>
  );
}

/** One live link: what it covers, until when, and the way to stop it. */
function LinkRow({
  link,
  recordings,
  onCopy,
  onTurnOff,
  turningOff,
}: {
  link: ShareLink;
  recordings: MeetingPart[];
  onCopy: () => void;
  onTurnOff: () => void;
  turningOff: boolean;
}) {
  // Turning off cannot be undone, so it takes a second click.
  const [confirming, setConfirming] = useState(false);
  const parts =
    recordings.length <= 1 || link.recordingIds.length === recordings.length
      ? "Whole recording"
      : recordings
          .map((r, i) => (link.recordingIds.includes(r.id) ? `Part ${i + 1}` : null))
          .filter(Boolean)
          .join(", ");
  return (
    <Paper variant="outlined" sx={{ p: 1.5 }}>
      <LinkField url={link.url} onCopy={onCopy} />
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5, mt: 1 }}>
        <Chip size="small" label={parts} />
        {link.includeTranscript && <Chip size="small" variant="outlined" label="Transcript" />}
        {link.includeSmartNotes && <Chip size="small" variant="outlined" label="Smart notes" />}
      </Box>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, mt: 1, flexWrap: "wrap" }}>
        <Typography variant="caption" color="text.secondary">
          Expires {formatExpiry(link.expiresAt)}
          {" · "}made by {link.createdBy}
        </Typography>
        {confirming ? (
          <Stack direction="row" spacing={1}>
            <Button size="small" onClick={() => setConfirming(false)} disabled={turningOff}>
              Keep
            </Button>
            <Button size="small" color="error" variant="contained" onClick={onTurnOff} disabled={turningOff}>
              {turningOff ? "Turning off…" : "Turn off now"}
            </Button>
          </Stack>
        ) : (
          <Button size="small" color="error" onClick={() => setConfirming(true)}>
            Turn off
          </Button>
        )}
      </Box>
    </Paper>
  );
}

/** The tab's panel while the shares load, or when they could not be read. */
export function ShareExternallyState({ isLoading, error }: { isLoading: boolean; error: unknown }) {
  if (isLoading) return <Skeleton variant="rectangular" sx={{ width: "100%", height: 240, borderRadius: 1 }} />;
  return <Alert severity="error">{describeError(error)}</Alert>;
}

