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

import { useMemo, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { Alert, Box, Chip } from "@wso2/oxygen-ui";
import SalesShell from "../components/SalesShell";
import { isSalesBackendConfigured } from "../api/useSalesData";
import { describeError, isForbidden } from "../util/salesError";
import DealFilters, { type DealScope, type OwnerOption } from "../meddpicc/components/DealFilters";
import DealsTable from "../meddpicc/components/DealsTable";
import { dealPath, meetingPath } from "../util/salesPaths";
import { isEchoBackendConfigured, useDeals, useMeddpiccGates } from "../meddpicc/api/useMeddpiccData";
import type { DealSummary } from "../meddpicc/types";
import { SALES_REGIONS } from "../meddpicc/util/salesRegions";
import { filterDealsBy, parseDealShow, type DealShow } from "../dashboard/util/overviewDeals";
import { useNextStepsSummaries } from "../nextSteps/api/useNextSteps";

const SHOW_LABELS: Record<DealShow, string> = {
  attention: "Deals that need attention",
  proposals: "Deals with proposals to review",
  closing: "Deals closing in 30 days",
};

/** The owners seen so far, so filtering to one owner doesn't empty the list of owners. */
function mergeOwners(known: OwnerOption[], deals: DealSummary[] | undefined): OwnerOption[] {
  const byEmail = new Map(known.map((o) => [o.email, o]));
  for (const deal of deals ?? []) {
    if (deal.ownerEmail && !byEmail.has(deal.ownerEmail)) {
      byEmail.set(deal.ownerEmail, { email: deal.ownerEmail, name: deal.ownerName ?? deal.ownerEmail });
    }
  }
  return [...byEmail.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Sales — Deals: one row per Opportunity with its MEDDPICC state. A row opens the
 * deal's own page, where an AM checks the AI's Proposals and approves them to Salesforce.
 *
 * Served by the MEDDPICC backend, not meet-app. The Sales shell's access check
 * still asks meet-app, because it is the same sales team either way and the
 * rail already gates on that answer; the MEDDPICC backend enforces its own.
 * Either URL missing shows the shell's not-connected state for that key.
 */
export default function SalesDealsPage() {
  // The URL only sets the starting filters, so every navigation (the rail's Opportunities row,
  // an Overview link) starts the page afresh from the address it was given.
  return <SalesDealsContent key={useLocation().key} />;
}

function SalesDealsContent() {
  const meetAppConfigured = isSalesBackendConfigured();
  const echoConfigured = isEchoBackendConfigured();

  // The Overview opens this page filtered: ?scope=mine|all, ?region=, ?owner= (an email) and
  // ?show=attention|proposals|closing. They only set the starting filters.
  const [params] = useSearchParams();
  const [search, setSearch] = useState<string | null>(null);
  const [owner, setOwner] = useState<string | null>(() => params.get("owner"));
  const [show, setShow] = useState<DealShow | null>(() => parseDealShow(params.get("show")));
  const [stage, setStage] = useState<string | null>(null);
  const [hideClosed, setHideClosed] = useState(true);
  // Every opportunity first: an account manager arriving here sees the whole list, and
  // narrows it to their own with My opportunities.
  const [scope, setScope] = useState<DealScope>(() => (params.get("scope") === "mine" ? "mine" : "all"));
  const [region, setRegion] = useState<string | null>(() => {
    const value = params.get("region");
    return value && SALES_REGIONS.includes(value) ? value : null;
  });
  const navigate = useNavigate();

  const gatesQuery = useMeddpiccGates();
  const dealsQuery = useDeals({
    search,
    owner: scope === "mine" ? null : owner,
    stage,
    hideClosed,
    mine: scope === "mine",
    region,
  });
  // The slice is worked out in the browser, with the same counting as the Overview number.
  const deals = filterDealsBy(dealsQuery.data?.items ?? [], show, new Date());
  // Asked for every deal the list holds, not just the shown slice, so switching the slice is a
  // cache hit. Nothing is asked while Next Steps is off.
  const listedIds = useMemo(() => (dealsQuery.data?.items ?? []).map((d) => d.opportunityId), [dealsQuery.data]);
  const nextSteps = useNextStepsSummaries(listedIds);

  // Adjusted during render rather than in an effect, as MeetingFilters does.
  const [owners, setOwners] = useState<OwnerOption[]>([]);
  const [ownersFrom, setOwnersFrom] = useState<DealSummary[] | undefined>(undefined);
  if (dealsQuery.data?.items !== ownersFrom) {
    setOwnersFrom(dealsQuery.data?.items);
    setOwners(mergeOwners(owners, dealsQuery.data?.items));
  }

  const forbidden = isForbidden(dealsQuery.error);

  return (
    <SalesShell
      title="Opportunities"
      subtitle="MEDDPICC for every opportunity with a recorded call."
      configured={meetAppConfigured && echoConfigured}
      configKey={meetAppConfigured ? "ONE_WSO2_ECHO_BACKEND_URL" : "ONE_WSO2_REVOPS_BACKEND_URL"}
      configLabel={meetAppConfigured ? "the MEDDPICC backend URL" : undefined}
      forbidden={forbidden}
    >
      <Box>
        <DealFilters
          scope={scope}
          onScopeChange={setScope}
          search={search}
          onSearchChange={setSearch}
          owner={owner}
          onOwnerChange={setOwner}
          owners={owners}
          stage={stage}
          onStageChange={setStage}
          region={region}
          onRegionChange={setRegion}
          stages={gatesQuery.data?.stages ?? []}
          hideClosed={hideClosed}
          onHideClosedChange={setHideClosed}
        />

        {show && (
          <Box sx={{ mb: 2 }}>
            <Chip label={SHOW_LABELS[show]} onDelete={() => setShow(null)} />
          </Box>
        )}

        {dealsQuery.error && !forbidden && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {describeError(dealsQuery.error)}
          </Alert>
        )}

        {nextSteps.isError && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            Next steps didn&apos;t load for some opportunities.
          </Alert>
        )}

        <DealsTable
          deals={deals}
          nextSteps={nextSteps.byId}
          loading={dealsQuery.isLoading || dealsQuery.isFetching}
          onOpenDeal={(id, letter) => void navigate(dealPath(id, letter))}
          onOpenCall={(meetingId) => void navigate(meetingPath(meetingId, { tab: "meddpicc" }))}
          stageOrder={gatesQuery.data?.stages}
        />
      </Box>

    </SalesShell>
  );
}
