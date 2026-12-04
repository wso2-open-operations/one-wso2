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
import { Link as RouterLink } from "react-router";
import { alpha, Box, Button, Typography } from "@wso2/oxygen-ui";
import { WalletIcon } from "@wso2/oxygen-ui-icons-react";
import { rewardsPaths } from "../rewardsPaths";

interface NoWalletNoticeProps {
  /** Ask for the wallets again, for someone who has just made one. */
  readonly onCheckAgain: () => void;
  /** True while the wallets are being asked for again: the button waits instead of taking a second click. */
  readonly checking?: boolean;
}

/**
 * Takes the place of the New claim form for someone with no wallet: coins are paid into a wallet, and a wallet
 * is made in the WSO2 Wallet app on a phone. It links nowhere for that, because the wallet has no web address.
 * It is a status, not an alert: it describes how things stand rather than something that just went wrong.
 */
export default function NoWalletNotice({ onCheckAgain, checking = false }: NoWalletNoticeProps): JSX.Element {
  const titleId = useId();
  return (
    <Box
      role="status"
      aria-labelledby={titleId}
      sx={{
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        gap: 2,
        p: 3.5,
        border: 1,
        borderColor: "divider",
        borderRadius: 1.5,
        bgcolor: "background.paper",
      }}
    >
      <Box
        aria-hidden="true"
        sx={(theme) => ({
          display: "grid",
          placeItems: "center",
          width: 48,
          height: 48,
          borderRadius: 1.5,
          color: "primary.main",
          bgcolor: alpha(theme.palette.primary.main, 0.1),
        })}
      >
        <WalletIcon size={24} />
      </Box>
      <Typography id={titleId} component="h2" variant="h6" sx={{ fontWeight: 600 }}>
        You need a wallet to claim coins
      </Typography>
      <Typography variant="body1" color="text.secondary" sx={{ maxWidth: "60ch" }}>
        Create one in the WSO2 Wallet app in the WSO2 super app on your phone, then come back here.
      </Typography>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5 }}>
        <Button variant="contained" onClick={onCheckAgain} disabled={checking}>
          {checking ? "Checking…" : "Check again"}
        </Button>
        <Button component={RouterLink} to={rewardsPaths.activities} variant="outlined">
          Browse activities
        </Button>
      </Box>
    </Box>
  );
}
