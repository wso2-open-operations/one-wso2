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
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import { CloudUpload, EyeOff, WandSparkles } from "@wso2/oxygen-ui-icons-react";
import { useIsacCanSyncSalesforce, useIsacSyncRun } from "../api/useIsac";
import { SF_SYNC_DENIED } from "../leads/leadSyncAction";
import { isacErrorMessage } from "../lib/isacError";
import CompanyEnrichDialog from "./CompanyEnrichDialog";
import type { IsacCompanyProfile } from "./companyTypes";
import { useSetAdExclusion, useSyncCompanyToSalesforce } from "./useCompanyActions";

/** The header's write actions: enrich, ad exclusion and the Salesforce push. */
export default function CompanyActions({ profile: p }: { profile: IsacCompanyProfile }) {
  const [enriching, setEnriching] = useState(false);
  const enriched = p.enrichment_status === "enriched" || p.enrichment_status === "partial";
  return (
    <>
      <AdExclusionButton companyId={p.id} excluded={Boolean(p.exclude_from_ads)} />
      {enriched && <SyncToSalesforce companyId={p.id} companyName={p.canonical_name} />}
      <Button size="small" variant="contained" startIcon={<WandSparkles size={14} />} onClick={() => setEnriching(true)}>
        Enrich company
      </Button>
      <CompanyEnrichDialog
        companyId={enriching ? p.id : null}
        companyName={p.canonical_name}
        hasDomain={Boolean(p.domain)}
        onClose={() => setEnriching(false)}
      />
    </>
  );
}

// Reversible, so no confirmation; it takes effect on the next audience push.
function AdExclusionButton({ companyId, excluded }: { companyId: number; excluded: boolean }) {
  const set = useSetAdExclusion(companyId);
  return (
    <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
      <Tooltip
        title={
          excluded
            ? "Excluded from LinkedIn ad audiences. Click to include it again."
            : "Leave this account out of every LinkedIn ad audience, from the next audience push."
        }
        describeChild
      >
        <Button
          size="small"
          variant="outlined"
          color={excluded ? "error" : "inherit"}
          startIcon={set.isPending ? <CircularProgress size={14} color="inherit" /> : <EyeOff size={14} />}
          disabled={set.isPending}
          aria-pressed={excluded}
          onClick={() => set.mutate(!excluded)}
        >
          {excluded ? "Ads: excluded" : "Exclude from ads"}
        </Button>
      </Tooltip>
      {set.isError && (
        <Alert severity="error" sx={{ mt: 0.5, py: 0 }}>
          Couldn't update the ad exclusion. {isacErrorMessage(set.error)}
        </Alert>
      )}
    </Box>
  );
}

// Writes to Salesforce, so it asks first, then follows the run to its counts.
function SyncToSalesforce({ companyId, companyName }: { companyId: number; companyName: string }) {
  const sync = useSyncCompanyToSalesforce(companyId);
  const canSync = useIsacCanSyncSalesforce();
  const [confirming, setConfirming] = useState(false);
  const [runId, setRunId] = useState<string | null>(null);
  const run = useIsacSyncRun(runId);
  // Only a status other than "running" ends the run; a failed poll leaves it unresolved.
  const status = run.data?.status;
  const finished = status !== undefined && status !== "running";
  const running = runId !== null && !finished;
  const counts = run.data?.counts ?? {};

  const result =
    runId === null
      ? null
      : finished
        ? status === "failed"
          ? { severity: "error" as const, text: "The Salesforce sync failed." }
          : {
              severity: "success" as const,
              text: `Queued to Salesforce: ${counts.queued ?? 0} record${counts.queued === 1 ? "" : "s"}${
                counts.deduplicated ? `, ${counts.deduplicated} deduplicated` : ""
              }${counts.failed ? `, ${counts.failed} failed` : ""}.`,
            }
        : run.isError
          ? { severity: "warning" as const, text: `Sent, but its progress couldn't be read. ${isacErrorMessage(run.error)}` }
          : null;

  return (
    <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
      <Tooltip title={canSync === false ? SF_SYNC_DENIED : ""} arrow>
        <span>
          <Button
            size="small"
            variant="outlined"
            startIcon={sync.isPending || running ? <CircularProgress size={14} color="inherit" /> : <CloudUpload size={14} />}
            disabled={!canSync || sync.isPending || running}
            onClick={() => setConfirming(true)}
          >
            {running ? "Syncing…" : "Sync to Salesforce"}
          </Button>
        </span>
      </Tooltip>
      {result && (
        <Alert
          severity={result.severity}
          onClose={() => setRunId(null)}
          action={
            !finished ? (
              <Button color="inherit" size="small" disabled={run.isFetching} onClick={() => void run.refetch()}>
                Retry
              </Button>
            ) : undefined
          }
          sx={{ mt: 0.5, py: 0 }}
        >
          {result.text}
        </Alert>
      )}
      <Dialog open={confirming} onClose={sync.isPending ? undefined : () => setConfirming(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Sync {companyName} to Salesforce?</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            This pushes the company's enriched data to Salesforce through the CRM upload.
          </Typography>
          {sync.isError && (
            <Alert severity="error" sx={{ mt: 1.5 }}>
              Couldn't start the sync. {isacErrorMessage(sync.error)}
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirming(false)} disabled={sync.isPending}>
            Cancel
          </Button>
          <Button
            variant="contained"
            disabled={sync.isPending}
            onClick={() =>
              sync.mutate(undefined, {
                onSuccess: (id) => {
                  setConfirming(false);
                  setRunId(id);
                },
              })
            }
          >
            {sync.isPending ? "Starting…" : "Sync to Salesforce"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
