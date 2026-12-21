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
import { Box, Button, CircularProgress, Tooltip, Typography } from "@wso2/oxygen-ui";
import { CloudUpload, RefreshCw } from "@wso2/oxygen-ui-icons-react";
import {
  useIsacCanSyncSalesforce,
  useIsacLeadSyncState,
  useIsacSyncRun,
  useRefreshIsacLeadSync,
  useSendIsacLeadToSalesforce,
} from "../api/useIsac";
import { isacErrorMessage } from "../lib/isacError";
import { syncAction } from "./leadSyncAction";

const TONE_COLOR = { success: "success.main", warning: "warning.main", error: "error.main" } as const;

export default function LeadSalesforceSync({ leadId }: { leadId: number }) {
  const state = useIsacLeadSyncState(leadId);
  const canSync = useIsacCanSyncSalesforce();
  const send = useSendIsacLeadToSalesforce();
  const refresh = useRefreshIsacLeadSync();
  const [runId, setRunId] = useState<string | null>(null);
  const run = useIsacSyncRun(runId);

  if (state.isError && !state.data) {
    return (
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
        <Typography variant="caption" color="error">
          Couldn't read the Salesforce sync state. {isacErrorMessage(state.error)}
        </Typography>
        <Button size="small" onClick={() => void state.refetch()} disabled={state.isFetching}>
          Retry
        </Button>
      </Box>
    );
  }
  if (!state.data) return null;

  const running = send.isPending || (runId !== null && !run.isError && (run.data?.status ?? "running") === "running");
  const busy = running || refresh.isPending;
  const { label, action, tip, status } = syncAction(state.data, canSync);

  const counts = run.data?.counts ?? {};
  const outcome =
    runId === null || running ? null
    : run.isError ? "Could not check sync progress."
    : run.data?.status === "interrupted" ? "The send was interrupted. It is retried automatically."
    : run.data?.status === "failed" || counts.failed ? "Could not send to Salesforce."
    : counts.queued ? "Sent. Salesforce will update shortly."
    : "Nothing new to send.";
  const error = send.isError ? isacErrorMessage(send.error) : refresh.isError ? isacErrorMessage(refresh.error) : null;
  // Once Salesforce has answered (synced or failed), that is the news, not the earlier send.
  const settled = state.data.status === "synced" || state.data.status === "failed";
  const message = error ?? (settled ? null : outcome);

  const onClick = () => {
    if (action === "send") {
      refresh.reset();
      send.mutate(leadId, { onSuccess: (r) => setRunId(r.run_id) });
    } else if (action === "check") {
      send.reset();
      refresh.mutate(undefined, { onSuccess: () => setRunId(null) });
    }
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 0.25 }}>
      <Tooltip title={tip} arrow>
        <span>
          <Button
            size="small"
            variant="outlined"
            disabled={!action || busy}
            onClick={onClick}
            startIcon={busy ? <CircularProgress size={14} /> : action === "check" ? <RefreshCw size={16} /> : <CloudUpload size={16} />}
          >
            {running ? "Syncing…" : refresh.isPending ? "Checking…" : label}
          </Button>
        </span>
      </Tooltip>
      {(message || status) && (
        <Typography
          variant="caption"
          sx={{ maxWidth: 280, textAlign: "right", color: message ? "text.secondary" : TONE_COLOR[status!.tone] }}
        >
          {message ?? status!.text}
        </Typography>
      )}
    </Box>
  );
}
