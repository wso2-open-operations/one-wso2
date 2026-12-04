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

import { useEffect, useState, type JSX } from "react";
import { Link as RouterLink, Outlet, useLocation, useOutlet, useSearchParams } from "react-router";
import {
  alpha,
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Link,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@wso2/oxygen-ui";
import { PlusIcon } from "@wso2/oxygen-ui-icons-react";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useDocumentTitle } from "@hooks/useDocumentTitle";
import { useUrlViewState } from "@hooks/useUrlViewState";
import { useClaims } from "../api/useClaims";
import type {
  RewardsClaimApprover,
  RewardsClaimCounts,
  RewardsClaimStatus,
  RewardsClaimSummary,
} from "../api/rewardsTypes";
import ClaimStatusChip from "../components/ClaimStatusChip";
import { rewardsPaths } from "../rewardsPaths";
import {
  claimsViewCodec,
  FROM_LIST_STATE,
  isClaimNumber,
  sentApproverFrom,
  STATUS_FILTERS,
  waitingFor,
  whereItStands,
} from "../util/claimView";
import { formatDate, instantDate } from "../util/civilDate";
import { messageFor } from "../util/rewardsError";

/** Wide enough for six columns; narrower screens scroll the table inside its box. */
const TABLE_MIN_WIDTH = 820;

/**
 * `/rewards/claims`: the caller's claims and where each stands, filtered by state (`?status=waiting`). A claim
 * number in the address (`/rewards/claims/RW-0012`) opens that claim over the list through the outlet, so the
 * list stays where it is. `?sent=RW-0012` is what the New claim page leaves behind: it is announced once, with
 * who the claim waits for when that is known.
 */
export default function MyClaimsPage(): JSX.Element {
  // While a claim is open its drawer names the tab. Naming it here too would leave the tab unnamed once the drawer
  // closes: the drawer gives the base title back as it goes, and this effect would not run again to restore it.
  useDocumentTitle(useOutlet() ? undefined : "My claims · Rewards");
  const sent = useSentBanner();
  const { view, setView } = useUrlViewState(claimsViewCodec);
  const claims = useClaims(view.status);
  const data = claims.data;
  const approver = sent.approver ?? approverOfListed(sent.claimNo, data?.items);

  let body: JSX.Element;
  if (claims.isPending) {
    body = <Loading />;
  } else if (!data) {
    body = (
      <ErrorNotice onRetry={() => void claims.refetch()} retrying={claims.isFetching}>
        Couldn&apos;t load your claims. {messageFor(claims.error)}
      </ErrorNotice>
    );
  } else if (totalOf(data.counts) === 0) {
    body = <NoClaimsYet />;
  } else {
    // A failed refresh or next page keeps what was loaded, and says so above it.
    const retryLoadMore = claims.hasNextPage && claims.isFetchNextPageError;
    body = (
      <>
        <StatusFilters counts={data.counts} selected={view.status} onSelect={(status) => setView({ status })} />
        {claims.isError ? (
          <ErrorNotice
            onRetry={() => void (retryLoadMore ? claims.fetchNextPage() : claims.refetch())}
            retrying={claims.isFetching}
          >
            {retryLoadMore ? "Couldn't load more claims." : "Couldn't refresh your claims."} {messageFor(claims.error)}
          </ErrorNotice>
        ) : null}
        {data.items.length === 0 ? (
          <Typography color="text.secondary" sx={{ py: 3, textAlign: "center" }}>
            No claims with this status.
          </Typography>
        ) : (
          <ClaimsTable
            claims={data.items}
            search={claimsViewCodec.serialize(view)}
            busy={claims.isPlaceholderData}
          />
        )}
        {claims.hasNextPage && !claims.isPlaceholderData ? (
          <Button
            variant="outlined"
            onClick={() => void claims.fetchNextPage()}
            disabled={claims.isFetchingNextPage}
            sx={{ alignSelf: "center" }}
          >
            {claims.isFetchingNextPage ? "Loading…" : "Load more"}
          </Button>
        ) : null}
      </>
    );
  }

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>
      {sent.claimNo ? (
        <Alert severity="success" role="status" onClose={sent.dismiss} closeText="Dismiss">
          Claim {sent.claimNo} sent.
          {approver ? ` It is waiting for ${waitingFor(approver)}.` : null}
        </Alert>
      ) : null}
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2 }}>
        <Box sx={{ flex: "1 1 360px", minWidth: 0 }}>
          <Typography component="h1" variant="h5" sx={{ mb: 0.5, mt: 0 }}>
            My claims
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ maxWidth: "64ch", mb: 0 }}>
            Where each claim stands. Approved coins go to the wallet you picked.
          </Typography>
        </Box>
        <Button
          component={RouterLink}
          to={rewardsPaths.newClaim()}
          variant="contained"
          startIcon={<PlusIcon size={16} aria-hidden="true" />}
        >
          New claim
        </Button>
      </Box>
      {body}
      <Outlet />
    </Box>
  );
}

/** How many claims the caller has, in every state. */
const totalOf = (counts: RewardsClaimCounts): number => Object.values(counts).reduce((sum, n) => sum + n, 0);

/**
 * Who a claim just sent waits for, from the claim in the loaded list: the banner's fallback when the send's router
 * state is gone (a reload, a shared link). A claim that is no longer waiting waits for nobody, so none is named.
 */
function approverOfListed(
  claimNo: string | null,
  items: readonly RewardsClaimSummary[] | undefined,
): RewardsClaimApprover | null {
  const listed = claimNo ? items?.find((claim) => claim.claimNo === claimNo) : undefined;
  return listed?.status === "WAITING" ? listed.approver : null;
}

/**
 * The claim number `?sent=` announces, shown once, and the approver the New claim page handed over in the router
 * state for it (null when it did not: a reload, a shared link). Both are read into state and the claim number is
 * taken out of the address with a replace, which drops the router state with it, so a reload or a step back does
 * not announce it again. Only a claim number is shown, and as text: the address is whatever someone typed.
 * Dismissing it hides it.
 */
function useSentBanner(): { claimNo: string | null; approver: RewardsClaimApprover | null; dismiss: () => void } {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const sent = params.get("sent");
  const [shown, setShown] = useState<{ claimNo: string; approver: RewardsClaimApprover | null } | null>(null);
  // Adjusted while rendering, so the first paint already has the banner. A claim number that arrives while the
  // page is open (a second send) replaces the one shown.
  if (isClaimNumber(sent) && sent !== shown?.claimNo)
    setShown({ claimNo: sent, approver: sentApproverFrom(state, sent) });

  useEffect(() => {
    if (sent === null) return;
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("sent");
        return next;
      },
      { replace: true },
    );
  }, [sent, setParams]);

  return { claimNo: shown?.claimNo ?? null, approver: shown?.approver ?? null, dismiss: () => setShown(null) };
}

/** Placeholders shaped like the filter chips and a few rows. */
function Loading(): JSX.Element {
  return (
    <Box
      role="status"
      aria-busy="true"
      aria-label="Loading your claims"
      sx={{ display: "flex", flexDirection: "column", gap: 2 }}
    >
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} variant="rounded" width={110} height={32} />
        ))}
      </Box>
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} variant="rounded" height={64} />
      ))}
    </Box>
  );
}

/** The caller has sent no claim at all, in any state. */
function NoClaimsYet(): JSX.Element {
  return (
    <Box sx={{ py: 6, display: "grid", justifyItems: "center", gap: 1.5, textAlign: "center" }}>
      <Typography variant="h6" component="p" sx={{ m: 0 }}>
        No claims yet
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ m: 0 }}>
        Claims you send show up here, with where each one stands.
      </Typography>
      <Button component={RouterLink} to={rewardsPaths.activities} variant="outlined">
        Browse activities
      </Button>
    </Box>
  );
}

interface StatusFiltersProps {
  readonly counts: RewardsClaimCounts;
  /** The state listed, or undefined for All. */
  readonly selected: RewardsClaimStatus | undefined;
  readonly onSelect: (status: RewardsClaimStatus | undefined) => void;
}

/** All and one chip per state, each with how many claims are in it. The one listed is pressed. */
function StatusFilters({ counts, selected, onSelect }: StatusFiltersProps): JSX.Element {
  return (
    <Box role="group" aria-label="Filter by status" sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
      {STATUS_FILTERS.map(({ status, label }) => {
        const pressed = status === selected;
        const count = status ? counts[status] : totalOf(counts);
        return (
          <Chip
            key={label}
            variant="outlined"
            color={pressed ? "primary" : "default"}
            aria-pressed={pressed}
            onClick={() => onSelect(status)}
            label={
              <>
                {label}{" "}
                <Box
                  component="span"
                  sx={(theme) => ({
                    ml: 0.5,
                    px: 0.75,
                    py: 0.125,
                    borderRadius: 1,
                    border: 1,
                    borderColor: "divider",
                    bgcolor: alpha(theme.palette.primary.main, 0.1),
                    fontSize: "0.75rem",
                    fontWeight: 600,
                  })}
                >
                  {count}
                </Box>
              </>
            }
            sx={(theme) => ({
              bgcolor: pressed ? alpha(theme.palette.primary.main, 0.1) : "transparent",
              // Primary on its own tint is too faint for text; the border carries the colour.
              color: "text.primary",
              fontWeight: pressed ? 600 : 400,
            })}
          />
        );
      })}
    </Box>
  );
}

interface ClaimsTableProps {
  readonly claims: readonly RewardsClaimSummary[];
  /** The address's query without its `?`, so a claim opens with the list's filter still in place. */
  readonly search: string;
  /** True while another state's claims are on their way and these are the last ones shown. */
  readonly busy: boolean;
}

/** The claims as a table inside a box that scrolls sideways, and that a keyboard can scroll. */
function ClaimsTable({ claims, search, busy }: ClaimsTableProps): JSX.Element {
  return (
    <Card
      variant="outlined"
      role="region"
      aria-label="Your claims"
      aria-busy={busy}
      tabIndex={0}
      sx={{ borderRadius: 1.5, overflowX: "auto", opacity: busy ? 0.6 : 1 }}
    >
      <Table size="small" aria-label="Your claims" sx={{ minWidth: TABLE_MIN_WIDTH }}>
        <TableHead>
          <TableRow>
            <TableCell>Claim</TableCell>
            <TableCell>Activity</TableCell>
            <TableCell>Completed</TableCell>
            <TableCell align="right">Coins</TableCell>
            <TableCell>Status</TableCell>
            <TableCell>Where it stands</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {claims.map((claim) => (
            <ClaimRow key={claim.claimNo} claim={claim} search={search} />
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

/** One claim: its number (a link that opens it), what it was for, its coins, its state and where it stands. */
function ClaimRow({ claim, search }: { readonly claim: RewardsClaimSummary; readonly search: string }): JSX.Element {
  const to = `${rewardsPaths.claim(claim.claimNo)}${search ? `?${search}` : ""}`;
  const reason = claim.status === "REJECTED" ? claim.decision?.reason : null;
  return (
    <TableRow sx={{ "& > td": { verticalAlign: "top" } }}>
      <TableCell sx={{ whiteSpace: "nowrap" }}>
        <Link component={RouterLink} to={to} state={FROM_LIST_STATE} sx={{ fontWeight: 600 }}>
          {claim.claimNo}
        </Link>
        <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
          Sent {formatDate(instantDate(claim.createdAt))}
        </Typography>
      </TableCell>
      <TableCell sx={{ maxWidth: 300 }}>
        <Typography variant="body2" sx={{ fontWeight: 500 }}>
          {claim.activity.name}
        </Typography>
        <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
          {claim.activity.category} › {claim.activity.subcategory}
        </Typography>
        {claim.eventName ? (
          <Typography variant="caption" color="text.secondary" component="div">
            {claim.eventName}
          </Typography>
        ) : null}
      </TableCell>
      <TableCell sx={{ whiteSpace: "nowrap" }}>{formatDate(claim.dateCompleted)}</TableCell>
      <TableCell align="right" sx={{ fontWeight: 700 }}>
        {claim.coins}
      </TableCell>
      <TableCell sx={{ whiteSpace: "nowrap" }}>
        <ClaimStatusChip status={claim.status} />
      </TableCell>
      <TableCell sx={{ maxWidth: 280 }}>
        <Typography variant="body2">{whereItStands(claim)}</Typography>
        {reason ? (
          <Box
            sx={(theme) => ({
              mt: 0.75,
              px: 1.25,
              py: 1,
              borderRadius: 1,
              border: 1,
              borderColor: alpha(theme.palette.error.main, 0.4),
              bgcolor: alpha(theme.palette.error.main, 0.08),
            })}
          >
            <Typography variant="body2" component="div">
              <strong>Reason:</strong> {reason}
            </Typography>
          </Box>
        ) : null}
      </TableCell>
    </TableRow>
  );
}
