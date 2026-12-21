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
import { useId, useRef, type JSX } from "react";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from "@wso2/oxygen-ui";
import { dialogPaperSx } from "@components/confirmation-dialog/dialogPaperSx";
import type { RewardsApprovalClaim } from "@features/rewards/api/rewardsTypes";
import { coinsGoTo } from "@features/rewards/util/claimView";
import { shortAddress } from "@features/rewards/util/wallets";
import { useApproveClaim } from "../api/useDecisionMutations";
import { employeeLabel } from "../util/approvalsView";
import { approvalMessageFor, decisionMessageFor, isLostAnswer, isStaleDecision } from "../util/decisionRules";

interface ApproveDialogProps {
  /** The claim to approve, as the approver opened it: its `version` is what the approval is checked against. */
  readonly claim: RewardsApprovalClaim;
  /** Called when the dialog should go: Cancel, a click outside, Escape, or a finished request. */
  readonly onClose: () => void;
  /** Called, just before `onClose`, when the claim was approved: the hook has put the approved claim in the cache. */
  readonly onApproved: () => void;
  /**
   * Called, just before `onClose`, when the claim was decided, withdrawn or changed first, when the backend rejected it
   * because the employee has left, or when it is not known whether the approval went through, with the words to keep
   * on screen.
   */
  readonly onConflict: (message: string) => void;
}

/**
 * "Approve RW-0012?": the one question between a waiting claim and its approval, which moves coins. It is mounted
 * only while it is asked, so each ask starts clean. While the request is in flight Approve reads "Approving…" and
 * is disabled, and nothing can close the dialog: Cancel is disabled, and Escape and a click outside are ignored.
 * That is kept in a ref set the moment Approve is pressed, not read from the render: a second press or a click
 * outside that comes before the dialog has drawn the first one reads a render in which nothing is pending yet. The
 * request answers at once: it stores the approval, and the backend's payout job pays a moment later, so the dialog
 * has nothing to say of waiting for the coins.
 *
 * An approval that went through closes it, after `onApproved`: the hook has already put the approved claim in the
 * cache, so the drawer behind it shows it. So does a claim that is not what the approver opened (decided first,
 * withdrawn, changed, no longer theirs, or rejected by the backend because the employee has left), and an approval whose answer never came (the connection dropped, or a
 * gateway gave up): the hook has already marked the claim stale and read it again, so the drawer shows what it is
 * now, and `onConflict` hands the drawer the words to keep on screen, which for the lost answer say that it could
 * not be told. Any other failure stays here, with Approve ready to try again: HR down (503 `hr_unavailable`) and an
 * employee HR has no record of (409 `claimant_not_found`) both stored nothing, and the claim still waits.
 */
export default function ApproveDialog({ claim, onClose, onApproved, onConflict }: ApproveDialogProps): JSX.Element {
  const titleId = useId();
  const approve = useApproveClaim(claim.claimNo);
  const pending = approve.isPending;
  // True from the press that sends the request until it settles.
  const inFlight = useRef(false);

  const failed =
    approve.isError && !isLostAnswer(approve.error) && !isStaleDecision(approve.error)
      ? decisionMessageFor(approve.error)
      : undefined;

  // Cancel, Escape and a click outside all end here, so none of them can close the dialog on a request in flight.
  const close = () => {
    if (!inFlight.current) onClose();
  };

  const confirm = () => {
    if (inFlight.current) return;
    inFlight.current = true;
    approve.mutate(
      { version: claim.version },
      {
        onSuccess: () => {
          onApproved();
          onClose();
        },
        onError: (err) => {
          if (!isLostAnswer(err) && !isStaleDecision(err)) return;
          onConflict(approvalMessageFor(err));
          onClose();
        },
        onSettled: () => {
          inFlight.current = false;
        },
      },
    );
  };

  return (
    <Dialog
      open
      onClose={close}
      maxWidth="xs"
      fullWidth
      aria-labelledby={titleId}
      slotProps={{ paper: { sx: dialogPaperSx } }}
    >
      <DialogTitle id={titleId} component="h2">
        Approve {claim.claimNo}?
      </DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <Typography variant="body2" color="text.secondary">
          {coinsGoTo(claim.coins)} {employeeLabel(claim.employee)}&apos;s wallet {shortAddress(claim.walletAddress)}.
          Approvals are final: once the coins move, this can&apos;t be undone here.
        </Typography>
        {failed ? <Alert severity="error">{failed}</Alert> : null}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={close} disabled={pending}>
          Cancel
        </Button>
        <Button variant="contained" color="success" onClick={confirm} disabled={pending}>
          {pending ? "Approving…" : "Approve"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
