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

import { describe, expect, it } from "vitest";
import { wallet } from "../testing/fixtures";
import { shortAddress, walletLabel } from "./wallets";

describe("shortAddress", () => {
  it("keeps the last four characters, so wallets can be told apart", () => {
    expect(shortAddress("0x1111111111111111111111111111111111118F3A")).toBe("…8F3A");
    expect(shortAddress("0xabcdef0000000000000000000000000000000021C7")).toBe("…21C7");
  });

  it("shows a very short address whole", () => {
    expect(shortAddress("ab")).toBe("…ab");
    expect(shortAddress("")).toBe("…");
  });
});

describe("walletLabel", () => {
  it("names the default wallet, its end and its balance", () => {
    expect(walletLabel(wallet())).toBe("Default wallet · …8F3A · 120 coins");
  });

  it("names another wallet the way the form's wireframe does", () => {
    const other = wallet({
      walletAddress: `0x${"2".repeat(36)}21C7`,
      balance: "30.00",
      defaultWallet: false,
    });
    expect(walletLabel(other)).toBe("Wallet …21C7 · 30 coins");
  });

  it("drops a fraction that is only zeros and keeps any other digit as it was sent", () => {
    expect(walletLabel(wallet({ balance: "120.00" }))).toContain("· 120 coins");
    expect(walletLabel(wallet({ balance: "202.50" }))).toContain("· 202.50 coins");
    expect(walletLabel(wallet({ balance: "0.05" }))).toContain("· 0.05 coins");
  });

  it("groups the thousands", () => {
    expect(walletLabel(wallet({ balance: "12500.00" }))).toContain("· 12,500 coins");
    expect(walletLabel(wallet({ balance: "1234567.25" }))).toContain("· 1,234,567.25 coins");
  });

  it("says coin for exactly one and coins otherwise", () => {
    expect(walletLabel(wallet({ balance: "1.00" }))).toContain("· 1 coin");
    expect(walletLabel(wallet({ balance: "1.00" }))).not.toContain("1 coins");
    expect(walletLabel(wallet({ balance: "0.00" }))).toContain("· 0 coins");
  });

  it("shows a balance that is not a decimal as it came", () => {
    expect(walletLabel(wallet({ balance: "n/a" }))).toBe("Default wallet · …8F3A · n/a coins");
  });
});
