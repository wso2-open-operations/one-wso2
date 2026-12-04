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

import { useId, type JSX } from "react";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from "@wso2/oxygen-ui";
import { dialogPaperSx } from "@components/confirmation-dialog/dialogPaperSx";
import { isStateConflict, useWithdrawClaim } from "../api/useClaimMutations";
import { messageFor } from "../util/rewardsError";

interface WithdrawDialogProps {
  /** The claim to withdraw, such as "RW-0012". */
  readonly claimNo: string;
  /** Called when the dialog should go: Keep it, a click outside, Escape, or a finished withdrawal. */
  readonly onClose: () => void;
  /** Called, just before `onClose`, when the claim was withdrawn: the claim is no longer one that can be. */
  readonly onWithdrawn: () => void;
  /** Called, just before `onClose`, when the claim was decided first. The message is Rewards' wording for it. */
  readonly onConflict: (message: string) => void;
}

/**
 * "Withdraw RW-0012?": the question that stands between a waiting claim and its withdrawal. It is mounted only
 * while it is asked, so each ask starts clean. While the request is in flight Withdraw reads "Withdrawing…" and
 * is disabled, and nothing can close the dialog: Keep it is disabled, and Escape and a click outside are ignored.
 *
 * A withdrawal that went through closes it, after `onWithdrawn`: the hook has already put the withdrawn claim in
 * the cache, so the drawer behind it shows it. So does a claim that was decided first (409 `state_conflict`): the
 * hook has already marked the claim stale and refetched it, so the drawer shows the decision, and `onConflict`
 * hands the drawer the message to keep on screen. Any other failure stays here, in the dialog, with Withdraw ready
 * to try again.
 */
export default function WithdrawDialog({
  claimNo,
  onClose,
  onWithdrawn,
  onConflict,
}: WithdrawDialogProps): JSX.Element {
  const titleId = useId();
  const withdraw = useWithdrawClaim(claimNo);
  const pending = withdraw.isPending;

  const confirm = () =>
    withdraw.mutate(undefined, {
      onSuccess: () => {
        onWithdrawn();
        onClose();
      },
      onError: (err) => {
        if (!isStateConflict(err)) return;
        onConflict(messageFor(err));
        onClose();
      },
    });

  return (
    <Dialog
      open
      onClose={pending ? undefined : onClose}
      maxWidth="xs"
      fullWidth
      aria-labelledby={titleId}
      slotProps={{ paper: { sx: dialogPaperSx } }}
    >
      <DialogTitle id={titleId} component="h2">
        Withdraw {claimNo}?
      </DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary">
          The review stops and the claim can&apos;t be reopened. You can send a new one later.
        </Typography>
        {withdraw.isError && !isStateConflict(withdraw.error) ? (
          <Alert severity="error" sx={{ mt: 2 }}>
            {messageFor(withdraw.error)}
          </Alert>
        ) : null}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={pending}>
          Keep it
        </Button>
        <Button variant="contained" color="error" onClick={confirm} disabled={pending}>
          {pending ? "Withdrawing…" : "Withdraw"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
