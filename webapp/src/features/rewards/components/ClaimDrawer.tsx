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

import { useEffect, useId, useRef, useState, type JSX, type ReactNode, type RefObject } from "react";
import { alpha, Alert, Box, Button, Drawer, IconButton, Link, Skeleton, Typography } from "@wso2/oxygen-ui";
import { CheckIcon, ClockIcon, FileTextIcon, LinkIcon, MinusIcon, XIcon } from "@wso2/oxygen-ui-icons-react";
import { HttpError } from "@api/http";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useDocumentTitle } from "@hooks/useDocumentTitle";
import { useClaim } from "../api/useClaims";
import type {
  RewardsClaim,
  RewardsClaimDecision,
  RewardsClaimEvent,
  RewardsClaimEvidence,
  RewardsClaimStatus,
} from "../api/rewardsTypes";
import { coinsLabel } from "../util/catalogView";
import { formatDate, formatInstant, instantDate } from "../util/civilDate";
import { approverLabel, isClaimNumber, isWebUrl, whereItStands } from "../util/claimView";
import { isValidHttpsLink } from "../util/claimForm";
import { formatFileSize } from "../util/fileSize";
import { messageFor } from "../util/rewardsError";
import { shortAddress } from "../util/wallets";
import ClaimStatusChip from "./ClaimStatusChip";
import WithdrawDialog from "./WithdrawDialog";

const ICON_SIZE = 18;

/** How much of a claim number that is not one is repeated back, so a long address cannot fill the drawer. */
const SHOWN_MAX = 40;

interface ClaimDrawerProps {
  /** The claim number from the address. Anything that is not "RW-" and four or more digits is told so, unasked. */
  readonly claimNo: string;
  readonly onClose: () => void;
}

/**
 * One claim over My claims, in a right-hand drawer (frontend-spec 6.4): where it stands, its details, its
 * evidence, the note and the history. A waiting claim can be withdrawn, after a question. The drawer is a labelled
 * dialog named by the activity; the page's own state (its filter, its scroll) stays under it. Everything in it is
 * text from the backend, shown as text.
 */
export default function ClaimDrawer({ claimNo, onClose }: ClaimDrawerProps): JSX.Element {
  const titleId = useId();
  const valid = isClaimNumber(claimNo);
  // A claim number that is not one is not put in the tab: the tab says only that a claim is open.
  useDocumentTitle(valid ? `${claimNo} · Rewards` : "Claim · Rewards");
  // Asks nothing for a claim number that is not one.
  const query = useClaim(claimNo);
  const claim = query.data;
  const [confirming, setConfirming] = useState(false);
  // What the backend said when a withdrawal reached it after the claim was decided. It stays until the drawer goes.
  const [conflict, setConflict] = useState<string | null>(null);
  // Where it stands, which takes focus once a withdrawal has settled: the Withdraw button it was on is gone.
  const standingRef = useRef<HTMLDivElement>(null);
  const [focusStanding, askFocusStanding] = useState(0);
  useEffect(() => {
    if (focusStanding > 0) standingRef.current?.focus();
  }, [focusStanding]);
  const settled = () => askFocusStanding((n) => n + 1);

  const shown = claimNo.length > SHOWN_MAX ? `${claimNo.slice(0, SHOWN_MAX)}…` : claimNo;

  let body: JSX.Element;
  if (!valid) {
    body = <Alert severity="warning">{shown} isn&apos;t a claim number.</Alert>;
  } else if (claim) {
    body = (
      <>
        {conflict ? (
          <Alert severity="info" onClose={() => setConflict(null)} closeText="Dismiss">
            {conflict}
          </Alert>
        ) : null}
        {query.isError ? (
          <ErrorNotice onRetry={() => void query.refetch()} retrying={query.isFetching}>
            Couldn&apos;t refresh this claim. {messageFor(query.error)}
          </ErrorNotice>
        ) : null}
        <ClaimDetails claim={claim} standingRef={standingRef} onWithdraw={() => setConfirming(true)} />
      </>
    );
  } else if (query.isPending) {
    body = <Loading />;
  } else if (query.error instanceof HttpError && query.error.status === 404) {
    // An unknown number and another person's claim are the same 404, so neither is told apart.
    body = <Alert severity="info">We couldn&apos;t find that claim.</Alert>;
  } else {
    body = (
      <ErrorNotice onRetry={() => void query.refetch()} retrying={query.isFetching}>
        Couldn&apos;t load this claim. {messageFor(query.error)}
      </ErrorNotice>
    );
  }

  return (
    <Drawer
      anchor="right"
      open
      onClose={onClose}
      slotProps={{
        paper: {
          sx: { width: { xs: "100%", sm: 500 }, maxWidth: "100%" },
          role: "dialog",
          "aria-modal": true,
          "aria-labelledby": titleId,
        },
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "flex-start",
          gap: 1.5,
          pt: 2.5,
          pb: 2,
          pl: 3,
          pr: 2.5,
          borderBottom: 1,
          borderColor: "divider",
        }}
      >
        <Box sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 1 }}>
          <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1.25 }}>
            {valid ? (
              <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
                {claimNo}
              </Typography>
            ) : null}
            {claim ? <ClaimStatusChip status={claim.status} /> : null}
          </Box>
          <Typography id={titleId} component="h2" variant="h6" sx={{ m: 0, overflowWrap: "anywhere" }}>
            {claim ? claim.activity.name : "Claim details"}
          </Typography>
          {claim ? (
            <Typography variant="body2" color="text.secondary">
              {claim.activity.category} › {claim.activity.subcategory}
            </Typography>
          ) : null}
        </Box>
        <IconButton aria-label="Close" onClick={onClose} sx={{ width: 44, height: 44, flexShrink: 0 }}>
          <XIcon size={ICON_SIZE} aria-hidden="true" />
        </IconButton>
      </Box>
      <Box
        sx={{ flex: 1, overflowY: "auto", px: 3, pt: 2.5, pb: 3.5, display: "flex", flexDirection: "column", gap: 2.5 }}
      >
        {body}
      </Box>
      {confirming ? (
        <WithdrawDialog
          claimNo={claimNo}
          onClose={() => setConfirming(false)}
          onWithdrawn={settled}
          onConflict={(message) => {
            setConflict(message);
            settled();
          }}
        />
      ) : null}
    </Drawer>
  );
}

/** Placeholders shaped like the box, the details and a section. */
function Loading(): JSX.Element {
  return (
    <Box
      role="status"
      aria-busy="true"
      aria-label="Loading the claim"
      sx={{ display: "flex", flexDirection: "column", gap: 2 }}
    >
      <Skeleton variant="rounded" height={72} />
      <Skeleton variant="rounded" height={140} />
      <Skeleton variant="rounded" height={96} />
    </Box>
  );
}

/** The claim as the drawer lays it out, once it is in. */
function ClaimDetails({
  claim,
  standingRef,
  onWithdraw,
}: {
  readonly claim: RewardsClaim;
  readonly standingRef: RefObject<HTMLDivElement | null>;
  readonly onWithdraw: () => void;
}): JSX.Element {
  return (
    <>
      <Standing claim={claim} boxRef={standingRef} />
      {claim.status === "WAITING" ? (
        <Box>
          <Button variant="outlined" color="error" onClick={onWithdraw}>
            Withdraw claim
          </Button>
        </Box>
      ) : null}
      <Facts claim={claim} />
      <Evidence files={claim.evidence} links={claim.links} />
      <Section title="Your note">
        <Typography variant="body2" sx={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>
          {claim.note}
        </Typography>
      </Section>
      <History events={claim.history} />
    </>
  );
}

/** A day the way it is written on screen: "6 Mar 2027". */
const dayOf = (instant: string): string => formatDate(instantDate(instant));

/** "Approved by Nimal Perera on 6 Mar 2027." A decision without a name or without a date still says the state. */
function decidedLine(verb: "Approved" | "Rejected", decision: RewardsClaimDecision | null): string {
  if (!decision) return `${verb}.`;
  return `${verb}${decision.byName ? ` by ${decision.byName}` : ""} on ${dayOf(decision.at)}.`;
}

const MARK_SIZE = 18;

/** Each state's colour and mark in the box. The mark differs as well as the colour, so colour is never alone. */
const STANDING_LOOK: Readonly<
  Record<RewardsClaimStatus, { tone: "warning" | "success" | "error" | "neutral"; icon: ReactNode }>
> = {
  WAITING: { tone: "warning", icon: <ClockIcon size={MARK_SIZE} aria-hidden="true" /> },
  APPROVED: { tone: "success", icon: <CheckIcon size={MARK_SIZE} aria-hidden="true" /> },
  REJECTED: { tone: "error", icon: <XIcon size={MARK_SIZE} aria-hidden="true" /> },
  WITHDRAWN: { tone: "neutral", icon: <MinusIcon size={MARK_SIZE} aria-hidden="true" /> },
};

/**
 * Where the claim stands, in words and a mark: who a waiting claim waits for; who approved a claim, when, and
 * the wallet its coins go to; who rejected it, when, and why; or when the caller withdrew it. A live region, so a
 * state that changes under the reader (a withdrawal, a decision found by a refetch) is announced. It can be given
 * focus (`tabIndex` -1), which the drawer does once a withdrawal has settled.
 */
function Standing({
  claim,
  boxRef,
}: {
  readonly claim: RewardsClaim;
  readonly boxRef: RefObject<HTMLDivElement | null>;
}): JSX.Element {
  const { tone, icon } = STANDING_LOOK[claim.status];
  const { decision } = claim;
  const lines: ReactNode[] = [];
  switch (claim.status) {
    case "WAITING":
      lines.push(`${whereItStands(claim)}.`);
      break;
    case "APPROVED":
      lines.push(decidedLine("Approved", decision));
      // Payment arrives with the approver side. Until then the box names the wallet the coins are going to.
      lines.push(`${coinsLabel(claim.coins)} go to wallet ${shortAddress(claim.walletAddress)}.`);
      break;
    case "REJECTED":
      lines.push(decidedLine("Rejected", decision));
      if (decision?.reason) {
        lines.push(
          <Box
            key="reason"
            sx={(theme) => ({
              px: 1.25,
              py: 1,
              borderRadius: 1,
              border: 1,
              borderColor: alpha(theme.palette.error.main, 0.4),
              bgcolor: "background.paper",
            })}
          >
            <strong>Reason:</strong> {decision.reason}
          </Box>,
        );
      }
      lines.push("You can send a new claim with different evidence.");
      break;
    case "WITHDRAWN":
      lines.push(`You withdrew this claim on ${dayOf(claim.updatedAt)}.`);
      break;
  }
  return (
    <Box
      ref={boxRef}
      role="status"
      aria-label="Where it stands"
      // Not in the tab order, but focusable by the drawer: it takes focus after a withdrawal.
      tabIndex={-1}
      sx={(theme) => ({
        display: "flex",
        alignItems: "flex-start",
        gap: 1.5,
        px: 2,
        py: 1.75,
        borderRadius: 1.5,
        border: 1,
        borderColor: tone === "neutral" ? "divider" : alpha(theme.palette[tone].main, 0.4),
        bgcolor: tone === "neutral" ? theme.palette.action.hover : alpha(theme.palette[tone].main, 0.08),
      })}
    >
      <Box sx={{ display: "flex", mt: 0.25, color: tone === "neutral" ? "text.secondary" : `${tone}.main` }}>
        {icon}
      </Box>
      <Box sx={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 1 }}>
        {lines.map((line, i) => (
          <Typography key={i} variant="body2" component="div" sx={{ overflowWrap: "anywhere" }}>
            {line}
          </Typography>
        ))}
      </Box>
    </Box>
  );
}

/** The coins, the dates, who reviews it and where the coins go. */
function Facts({ claim }: { readonly claim: RewardsClaim }): JSX.Element {
  const rows: readonly (readonly [string, ReactNode])[] = [
    ["Coins", <strong key="coins">{claim.coins}</strong>],
    ["Date completed", formatDate(claim.dateCompleted)],
    ["Sent", dayOf(claim.createdAt)],
    ...(claim.eventName ? ([["Event", claim.eventName]] as const) : []),
    ["Approver", approverLabel(claim.approver)],
    ["Pay to", `Wallet ${shortAddress(claim.walletAddress)}`],
  ];
  return (
    <Box
      component="dl"
      sx={{ m: 0, display: "grid", gridTemplateColumns: "minmax(0, 130px) minmax(0, 1fr)", gap: "12px 16px" }}
    >
      {rows.map(([label, value]) => (
        <Box key={label} sx={{ display: "contents" }}>
          <Typography component="dt" variant="body2" color="text.secondary">
            {label}
          </Typography>
          <Typography component="dd" variant="body2" sx={{ m: 0, overflowWrap: "anywhere" }}>
            {value}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

/** A titled part of the drawer, which a reader can reach by its name. */
function Section({ title, children }: { readonly title: string; readonly children: ReactNode }): JSX.Element {
  const id = useId();
  return (
    <Box component="section" aria-labelledby={id} sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
      <Typography id={id} component="h3" variant="subtitle2" sx={{ m: 0 }}>
        {title}
      </Typography>
      {children}
    </Box>
  );
}

/** One row of the evidence: a mark, what it is, and (for a file) its size. */
function EvidenceRow({
  icon,
  children,
  aside,
}: {
  readonly icon: ReactNode;
  readonly children: ReactNode;
  readonly aside?: string;
}): JSX.Element {
  return (
    <Box
      component="li"
      sx={{
        listStyle: "none",
        display: "flex",
        alignItems: "center",
        gap: 1.25,
        px: 1.5,
        py: 1.25,
        border: 1,
        borderColor: "divider",
        borderRadius: 1,
      }}
    >
      <Box sx={{ display: "flex", color: "text.secondary", flexShrink: 0 }}>{icon}</Box>
      <Box sx={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{children}</Box>
      {aside ? (
        <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "nowrap" }}>
          {aside}
        </Typography>
      ) : null}
    </Box>
  );
}

/** A new tab, and nothing of this page handed to it. */
const NEW_TAB = { target: "_blank", rel: "noopener noreferrer" } as const;

/**
 * The files and links the claim was sent with. A file opens from the short-lived URL the backend signed for this
 * read, in a new tab, when that is an http or https address; with no URL (evidence storage is off), or any other
 * kind, it is a name and a note. A link the employee typed is a link only if it is an https one: anything else is
 * shown as the text it is, so it is never one to click.
 */
function Evidence({
  files,
  links,
}: {
  readonly files: readonly RewardsClaimEvidence[];
  readonly links: readonly string[];
}): JSX.Element | null {
  if (files.length === 0 && links.length === 0) return null;
  return (
    <Section title="Evidence">
      <Box component="ul" role="list" sx={{ m: 0, p: 0, display: "flex", flexDirection: "column", gap: 1 }}>
        {files.map((file) => (
          <EvidenceRow
            key={file.id}
            icon={<FileTextIcon size={ICON_SIZE} aria-hidden="true" />}
            aside={formatFileSize(file.sizeBytes)}
          >
            {file.url && isWebUrl(file.url) ? (
              <Link href={file.url} variant="body2" {...NEW_TAB}>
                {file.fileName}
              </Link>
            ) : (
              <>
                <Typography variant="body2">{file.fileName}</Typography>
                <Typography variant="caption" color="text.secondary" component="div">
                  Can&apos;t open this file right now
                </Typography>
              </>
            )}
          </EvidenceRow>
        ))}
        {links.map((link, i) => (
          <EvidenceRow key={`${i}-${link}`} icon={<LinkIcon size={ICON_SIZE} aria-hidden="true" />}>
            {isValidHttpsLink(link) ? (
              <Link href={link.trim()} variant="body2" {...NEW_TAB}>
                {link}
              </Link>
            ) : (
              <Typography variant="body2">{link}</Typography>
            )}
          </EvidenceRow>
        ))}
      </Box>
    </Section>
  );
}

/** What each kind of event says. A person other than the caller is named; the caller is "you". */
function eventLabel({ type, by }: RewardsClaimEvent): string {
  switch (type) {
    case "SUBMITTED":
      return "Sent";
    case "APPROVED":
      return `Approved by ${by}`;
    case "REJECTED":
      return `Rejected by ${by}`;
    case "WITHDRAWN":
      return `Withdrawn by ${by}`;
  }
}

/** What happened to the claim, in the order it happened, as an ordered list. */
function History({ events }: { readonly events: readonly RewardsClaimEvent[] }): JSX.Element | null {
  if (events.length === 0) return null;
  return (
    <Section title="History">
      <Box
        component="ol"
        // `listStyle: none` makes Safari drop the list role, so it is given.
        role="list"
        sx={{ m: 0, p: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 1.5 }}
      >
        {events.map((event, i) => (
          <Box component="li" key={`${event.at}-${i}`} sx={{ display: "flex", flexDirection: "column", gap: 0.25 }}>
            <Typography variant="body2" sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>
              {eventLabel(event)}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {formatInstant(event.at)}
            </Typography>
          </Box>
        ))}
      </Box>
    </Section>
  );
}
