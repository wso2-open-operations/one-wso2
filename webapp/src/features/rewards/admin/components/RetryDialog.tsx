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
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from "@wso2/oxygen-ui";
import { dialogPaperSx } from "@components/confirmation-dialog/dialogPaperSx";
import type { RewardsAdminPayment } from "@features/rewards/api/rewardsTypes";
import { coinsGoTo } from "@features/rewards/util/claimView";
import { shortAddress } from "@features/rewards/util/wallets";
import { employeeLabel } from "../util/approvalsView";

interface RetryDialogProps {
  /** The failed payment the person pressed Retry on. */
  readonly payment: RewardsAdminPayment;
  /** Called when the person confirms, just before `onClose`. The Retry itself is the caller's to send. */
  readonly onConfirm: () => void;
  /** Called when the dialog should go: Cancel, a click outside, Escape, or the confirm. */
  readonly onClose: () => void;
}

/**
 * "Retry RW-0012?": the one question between a failed payment and its next attempt, which moves coins, so a stray
 * click on Retry sends nothing. It names the coins, whose wallet they go to, and that a payment already made is
 * never made twice. It only asks: confirming calls `onConfirm` and then `onClose`, and sends nothing itself. Nothing is
 * focused at first, as MUI leaves it, so a second press of Enter after the one that opened it does not confirm it.
 */
export default function RetryDialog({ payment, onConfirm, onClose }: RetryDialogProps): JSX.Element {
  const titleId = useId();
  const confirm = () => {
    onConfirm();
    onClose();
  };
  return (
    <Dialog
      open
      onClose={onClose}
      maxWidth="xs"
      fullWidth
      aria-labelledby={titleId}
      slotProps={{ paper: { sx: dialogPaperSx } }}
    >
      <DialogTitle id={titleId} component="h2">
        Retry {payment.claimNo}?
      </DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary">
          {coinsGoTo(payment.coins)} {employeeLabel(payment.employee)}&apos;s wallet{" "}
          {shortAddress(payment.walletAddress)}. The payout checks for an earlier transfer first, so coins are never
          sent twice.
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={confirm}>
          Retry
        </Button>
      </DialogActions>
    </Dialog>
  );
}
