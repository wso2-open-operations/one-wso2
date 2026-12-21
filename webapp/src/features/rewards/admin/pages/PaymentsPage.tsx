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

import { useEffect, useId, useRef, useState, type JSX } from "react";
import { Link as RouterLink } from "react-router";
import { Alert, Box, Button, Link, TableBody, TableCell, TableHead, TableRow, Typography } from "@wso2/oxygen-ui";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useDocumentTitle } from "@hooks/useDocumentTitle";
import { useUrlViewState } from "@hooks/useUrlViewState";
import { visuallyHidden } from "@utils/visuallyHidden";
import type { RewardsAdminPayment, RewardsPaymentStatus } from "@features/rewards/api/rewardsTypes";
import ClaimsTableCard from "@features/rewards/components/ClaimsTableCard";
import FilterChips from "@features/rewards/components/FilterChips";
import ListLoading from "@features/rewards/components/ListLoading";
import { formatInstant } from "@features/rewards/util/civilDate";
import { dayOf, FROM_LIST_STATE } from "@features/rewards/util/claimView";
import { messageFor } from "@features/rewards/util/rewardsError";
import { useAskedRead } from "@features/rewards/util/useAskedRead";
import { shortAddress } from "@features/rewards/util/wallets";
import { usePayments, useRetryPayment } from "../api/usePayments";
import EmployeeName from "../components/EmployeeName";
import PaymentStatusChip from "../components/PaymentStatusChip";
import RetryDialog from "../components/RetryDialog";
import TreasuryCard from "../components/TreasuryCard";
import { rewardsAdminPaths } from "../rewardsAdminItems";
import {
  failureLabel,
  nextTryLine,
  openCount,
  PAYMENT_FILTERS,
  paymentsViewCodec,
  retryFailureOutcome,
  retryOutcome,
  type RetryOutcome,
} from "../util/paymentsView";

/** Wide enough for eight columns; narrower screens scroll the table inside its box. */
const TABLE_MIN_WIDTH = 1120;

/** What each list says when it has no payments to show. */
const EMPTY: Readonly<Record<"OPEN" | RewardsPaymentStatus, string>> = {
  OPEN: "No payments need attention.",
  FAILED: "No failed payments.",
  PENDING: "No pending payments.",
  PAID: "No payments yet.",
};

/**
 * `/people-ops/rewards/payments`: the coins owed to approved claims, People Operations' to chase. The treasury they
 * are paid from, then the payments filtered by status (`?status=failed`; no status is the open ones, the failed
 * and the pending together), and on each failed payment a Retry. A claim number opens that claim over Approvals.
 */
export default function PaymentsPage(): JSX.Element {
  useDocumentTitle("Payments · Rewards");
  const { view, setView } = useUrlViewState(paymentsViewCodec);
  const payments = usePayments(view.status);
  const data = payments.data;
  // The notice's Retry is busy for the read the person asked for, not for the page's own 30-second read.
  const reread = useAskedRead();
  // What the last Retry came to. It lives here, not in the row: a paid payment leaves the open list while the Retry
  // is still being settled, and its row goes with it.
  const [outcome, setOutcome] = useState<RetryOutcome | null>(null);
  // Where focus goes when the outcome is dismissed: the alert was focused, and it is gone with its Dismiss button.
  const heading = useRef<HTMLHeadingElement>(null);
  const dismissOutcome = () => {
    setOutcome(null);
    heading.current?.focus();
  };

  let body: JSX.Element;
  // Another list's payments are on their way over an empty one: it says nothing of the new list yet.
  if (payments.isPending || (payments.isPlaceholderData && data?.items.length === 0)) {
    body = <ListLoading label="Loading the payments" chips={PAYMENT_FILTERS.length} />;
  } else if (!data) {
    body = (
      <ErrorNotice onRetry={() => reread.ask(() => payments.refetch())} retrying={reread.asked}>
        Couldn&apos;t load the payments. {messageFor(payments.error)}
      </ErrorNotice>
    );
  } else {
    // A failed refresh or next page keeps what was loaded, and says so above it. So do the 30-second reads once two in
    // a row have failed: nothing else says that what is shown may be out of date. The list's own failure comes first.
    const retryLoadMore = payments.hasNextPage && payments.isFetchNextPageError;
    const refreshError = payments.isError ? payments.error : payments.pollError;
    body = (
      <>
        <FilterChips
          aria-label="Filter payments"
          options={PAYMENT_FILTERS.map(({ status, label }) => ({
            key: status ?? "open",
            value: status,
            label,
            badge: status ? data.counts[status] : openCount(data.counts),
          }))}
          selected={view.status}
          onSelect={(status) => setView({ status })}
        />
        {refreshError ? (
          <ErrorNotice
            onRetry={() => reread.ask(() => (retryLoadMore ? payments.fetchNextPage() : payments.refetch()))}
            retrying={reread.asked}
          >
            {retryLoadMore ? "Couldn't load more payments." : "Couldn't refresh the payments."}{" "}
            {messageFor(refreshError)}
          </ErrorNotice>
        ) : null}
        {data.items.length === 0 ? (
          <Typography color="text.secondary" sx={{ py: 3, textAlign: "center" }}>
            {EMPTY[view.status ?? "OPEN"]}
          </Typography>
        ) : (
          <PaymentsTable items={data.items} busy={payments.isPlaceholderData} onOutcome={setOutcome} />
        )}
        {payments.hasNextPage && !payments.isPlaceholderData ? (
          <Button
            variant="outlined"
            onClick={() => void payments.fetchNextPage()}
            disabled={payments.isFetchingNextPage}
            sx={{ alignSelf: "center" }}
          >
            {payments.isFetchingNextPage ? "Loading…" : "Load more"}
          </Button>
        ) : null}
      </>
    );
  }

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>
      <Box>
        <Typography variant="overline" color="text.secondary" component="p" sx={{ lineHeight: 1.5, m: 0 }}>
          Rewards
        </Typography>
        <Typography ref={heading} tabIndex={-1} component="h1" variant="h5" sx={{ mb: 0.5, mt: 0 }}>
          Payments
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ maxWidth: "64ch", m: 0 }}>
          Approved claims whose coins haven&apos;t arrived yet, and the treasury they&apos;re paid from.
        </Typography>
      </Box>
      <TreasuryCard />
      {outcome ? <OutcomeAlert outcome={outcome} onDismiss={dismissOutcome} /> : null}
      {body}
    </Box>
  );
}

interface OutcomeAlertProps {
  readonly outcome: RetryOutcome;
  readonly onDismiss: () => void;
}

/**
 * What a Retry came to, dismissible. Each new outcome takes focus, so it is read wherever the list is scrolled to:
 * the Retry's button, which was where the eye was, is disabled or gone by then. The focus is the announcement, so
 * the alert is a group named by its message and not a live region, which would have a screen reader read it twice.
 * The page takes focus back when it is dismissed (`onDismiss`).
 */
function OutcomeAlert({ outcome, onDismiss }: OutcomeAlertProps): JSX.Element {
  const alert = useRef<HTMLDivElement>(null);
  const textId = useId();
  useEffect(() => {
    alert.current?.focus();
  }, [outcome]);
  return (
    <Alert
      ref={alert}
      tabIndex={-1}
      severity={outcome.severity}
      role="group"
      aria-labelledby={textId}
      onClose={onDismiss}
      closeText="Dismiss"
    >
      <span id={textId}>{outcome.text}</span>
    </Alert>
  );
}

interface PaymentsTableProps {
  /** The payments to list, in the order the backend gave them. */
  readonly items: readonly RewardsAdminPayment[];
  /** True while another list's payments are on their way and these are the last ones shown. */
  readonly busy: boolean;
  /** Told what each Retry came to. */
  readonly onOutcome: (outcome: RetryOutcome) => void;
}

/**
 * The payments as a table inside a box that scrolls sideways, and that a keyboard can scroll. The claimant's name and
 * email are text in the row; the claim number opens the claim; the wallet is its last four characters.
 */
function PaymentsTable({ items, busy, onOutcome }: PaymentsTableProps): JSX.Element {
  return (
    <ClaimsTableCard label="Payments" minWidth={TABLE_MIN_WIDTH} busy={busy}>
      <TableHead>
        <TableRow>
          <TableCell>Claim</TableCell>
          <TableCell>Employee</TableCell>
          <TableCell>Activity</TableCell>
          <TableCell align="right">Coins</TableCell>
          <TableCell>Wallet</TableCell>
          <TableCell>Status</TableCell>
          <TableCell>Details</TableCell>
          <TableCell>
            <Box component="span" sx={visuallyHidden}>
              Actions
            </Box>
          </TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {items.map((payment) => (
          <PaymentRow key={payment.claimNo} payment={payment} onOutcome={onOutcome} />
        ))}
      </TableBody>
    </ClaimsTableCard>
  );
}

/** One payment: its claim, claimant, activity, coins, wallet and status, what became of it, and Retry if it failed. */
function PaymentRow({
  payment,
  onOutcome,
}: {
  readonly payment: RewardsAdminPayment;
  readonly onOutcome: (outcome: RetryOutcome) => void;
}): JSX.Element {
  return (
    <TableRow sx={{ "& > td": { verticalAlign: "top" } }}>
      <TableCell sx={{ whiteSpace: "nowrap" }}>
        {/* From the list, so closing the claim steps back here rather than to Approvals. */}
        <Link
          component={RouterLink}
          to={rewardsAdminPaths.approval(payment.claimNo)}
          state={FROM_LIST_STATE}
          sx={{ fontWeight: 600 }}
        >
          {payment.claimNo}
        </Link>
      </TableCell>
      <TableCell sx={{ maxWidth: 260 }}>
        <EmployeeName employee={payment.employee} />
      </TableCell>
      <TableCell sx={{ maxWidth: 300 }}>
        <Typography variant="body2" sx={{ fontWeight: 500 }}>
          {payment.activityName}
        </Typography>
      </TableCell>
      <TableCell align="right" sx={{ fontWeight: 700 }}>
        {payment.coins}
      </TableCell>
      <TableCell sx={{ whiteSpace: "nowrap" }}>{shortAddress(payment.walletAddress)}</TableCell>
      <TableCell sx={{ whiteSpace: "nowrap" }}>
        <PaymentStatusChip status={payment.status} />
      </TableCell>
      <TableCell sx={{ maxWidth: 320 }}>
        <PaymentDetails payment={payment} />
      </TableCell>
      <TableCell align="right">
        {payment.status === "FAILED" ? <RetryButton payment={payment} onOutcome={onOutcome} /> : null}
      </TableCell>
    </TableRow>
  );
}

/**
 * What became of a payment, under its status. A failed one says why, since when, and whether the payout tries it
 * again by itself, which its `nextAttemptAt` says: set, the payout will, at that time, or "in under a minute" once
 * it is due or less than a minute off (a Retry sets it to now); null, only a person can put it right.
 */
function PaymentDetails({ payment }: { readonly payment: RewardsAdminPayment }): JSX.Element {
  switch (payment.status) {
    case "FAILED":
      return (
        <>
          <Typography variant="body2">{failureLabel(payment.failureCode)}</Typography>
          {payment.failedSince ? (
            <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
              {`Failing since ${dayOf(payment.failedSince)}`}
            </Typography>
          ) : null}
          <Typography variant="caption" color="text.secondary" component="div">
            {payment.nextAttemptAt ? nextTryLine(payment.nextAttemptAt, new Date()) : "Won't retry by itself"}
          </Typography>
        </>
      );
    case "PAID":
      return (
        <Typography variant="body2">{payment.paidAt ? `Paid ${formatInstant(payment.paidAt)}` : "Paid"}</Typography>
      );
    case "PENDING":
      // The attempts that ended: none yet is a payment the payout has not got to.
      return (
        <Typography variant="body2">
          {payment.attempts === 0 ? "Not tried yet" : `Attempt ${payment.attempts}`}
        </Typography>
      );
  }
}

interface RetryButtonProps {
  readonly payment: RewardsAdminPayment;
  readonly onOutcome: (outcome: RetryOutcome) => void;
}

/**
 * Retry for one failed payment. It asks first ({@link RetryDialog}), since a Retry moves coins: the payment goes back
 * to the retry job, which looks the claim's transfer up first and so never moves coins twice, but a payment that
 * should have stayed stopped would still be paid. It has its own mutation, so each row waits on its own Retry:
 * disabled, "Retrying…", until the Retry has settled, which includes the payments being read again. The outcome is
 * handed to the page by the promise, not by a callback of the mutation: the row may be gone from the list by then,
 * and a callback of a mutation whose component has unmounted would never run.
 */
function RetryButton({ payment, onOutcome }: RetryButtonProps): JSX.Element {
  const { claimNo } = payment;
  const retry = useRetryPayment();
  const [asking, setAsking] = useState(false);
  const run = async () => {
    let outcome: RetryOutcome;
    try {
      outcome = retryOutcome(claimNo, await retry.mutateAsync(claimNo));
    } catch (err) {
      outcome = retryFailureOutcome(claimNo, err);
    }
    onOutcome(outcome);
  };
  return (
    <>
      <Button
        variant="outlined"
        size="small"
        aria-label={`${retry.isPending ? "Retrying" : "Retry"} ${claimNo}`}
        disabled={retry.isPending}
        onClick={() => setAsking(true)}
      >
        {retry.isPending ? "Retrying…" : "Retry"}
      </Button>
      {asking ? (
        <RetryDialog payment={payment} onConfirm={() => void run()} onClose={() => setAsking(false)} />
      ) : null}
    </>
  );
}
