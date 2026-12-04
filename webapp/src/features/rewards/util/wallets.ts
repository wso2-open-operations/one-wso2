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

import type { RewardsWallet } from "../api/rewardsTypes";
import { coinsLabel } from "./catalogView";

const DECIMAL = /^(-?)(\d+)(\.\d+)?$/;

const groupThousands = (digits: string): string => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** The last four characters of a wallet address, such as "…8F3A", so wallets can be told apart without the rest. */
export function shortAddress(address: string): string {
  return `…${address.slice(-4)}`;
}

/**
 * A balance, which arrives as a decimal string, as an amount of coins: "120.00" is "120 coins". A fraction of
 * only zeros is dropped and any other digit stays as it was sent, so a balance is never rounded into one the
 * wallet does not hold. The whole part is grouped ("12,500"). A value that is not a decimal is shown as it came.
 */
function balanceLabel(balance: string): string {
  const match = DECIMAL.exec(balance);
  if (!match) return coinsLabel(balance);
  const [, sign, whole, fraction = ""] = match;
  const kept = /^\.0*$/.test(fraction) ? "" : fraction;
  return coinsLabel(`${sign}${groupThousands(whole)}${kept}`);
}

/**
 * How the claim form's wallet select names a wallet: the default reads "Default wallet · …8F3A · 120 coins" and
 * another "Wallet …21C7 · 30 coins", as in the wireframe. Wallets have no names, so the end of the address and the
 * balance tell them apart.
 */
export function walletLabel(wallet: RewardsWallet): string {
  const name = wallet.defaultWallet ? "Default wallet ·" : "Wallet";
  return `${name} ${shortAddress(wallet.walletAddress)} · ${balanceLabel(wallet.balance)}`;
}
