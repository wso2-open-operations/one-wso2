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

import { useEffect, type JSX, type ReactNode } from "react";
import { MenuItem, TextField } from "@wso2/oxygen-ui";
import { defaultWalletOf } from "../api/useWallets";
import type { RewardsWallet } from "../api/rewardsTypes";
import { walletLabel } from "../util/wallets";
import FieldHelp from "./FieldHelp";

const HELP = "Only wallets you own are listed. Coins arrive when the claim is approved.";

interface WalletSelectProps {
  /** The caller's own wallets, default first (GET /wallets). */
  readonly wallets: readonly RewardsWallet[];
  /** The address picked, or "" while none is. */
  readonly value: string;
  readonly onChange: (address: string) => void;
  readonly onBlur?: () => void;
  readonly error?: ReactNode;
}

/**
 * Where the coins go. The caller's default wallet is picked as soon as there are wallets and none is picked yet;
 * a wallet picked earlier stays, even when it has gone from the list (the form then says so and asks for another).
 */
export default function WalletSelect({ wallets, value, onChange, onBlur, error }: WalletSelectProps): JSX.Element {
  const fallback = defaultWalletOf(wallets)?.walletAddress;
  useEffect(() => {
    if (value === "" && fallback !== undefined) onChange(fallback);
  }, [value, fallback, onChange]);

  // A value the list lacks would make the select warn; it shows nothing picked until the caller picks.
  const shown = wallets.some((w) => w.walletAddress === value) ? value : "";
  return (
    <TextField
      select
      label="Wallet"
      fullWidth
      value={shown}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      error={Boolean(error)}
      helperText={<FieldHelp help={HELP} error={error} />}
      sx={{ maxWidth: 420 }}
    >
      {wallets.map((w) => (
        <MenuItem key={w.walletAddress} value={w.walletAddress}>
          {walletLabel(w)}
        </MenuItem>
      ))}
    </TextField>
  );
}
