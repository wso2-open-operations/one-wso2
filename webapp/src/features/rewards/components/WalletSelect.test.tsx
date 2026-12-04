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

import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { wallet } from "../testing/fixtures";
import WalletSelect from "./WalletSelect";

const DEFAULT = wallet();
const TRAVEL = wallet({
  walletAddress: "0x22222222222222222222222222222222222221C7",
  balance: "30.00",
  defaultWallet: false,
});

function Harness({
  wallets = [DEFAULT, TRAVEL],
  initial = "",
  onPicked = vi.fn(),
  error,
}: {
  wallets?: ReturnType<typeof wallet>[];
  initial?: string;
  onPicked?: (address: string) => void;
  error?: string;
}) {
  const [value, setValue] = useState(initial);
  return (
    <WalletSelect
      wallets={wallets}
      value={value}
      error={error}
      onChange={(address) => {
        setValue(address);
        onPicked(address);
      }}
    />
  );
}

const select = () => screen.getByRole("combobox", { name: "Wallet" });

describe("WalletSelect", () => {
  it("preselects the default wallet when none is picked yet", () => {
    const onPicked = vi.fn();
    render(<Harness onPicked={onPicked} />);
    expect(onPicked).toHaveBeenCalledWith(DEFAULT.walletAddress);
    expect(select()).toHaveTextContent("Default wallet · …8F3A · 120 coins");
  });

  it("preselects the first wallet when none is marked default", () => {
    const onPicked = vi.fn();
    render(<Harness wallets={[{ ...TRAVEL }, { ...DEFAULT, defaultWallet: false }]} onPicked={onPicked} />);
    expect(onPicked).toHaveBeenCalledWith(TRAVEL.walletAddress);
  });

  it("lists every wallet of the caller, the default as 'Default wallet · …8F3A · 120 coins'", async () => {
    render(<Harness initial={DEFAULT.walletAddress} />);
    await userEvent.click(select());
    expect(screen.getByRole("option", { name: "Default wallet · …8F3A · 120 coins" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Wallet …21C7 · 30 coins" })).toBeInTheDocument();
  });

  it("changes the wallet to the one picked, and does not put the default back", async () => {
    const onPicked = vi.fn();
    render(<Harness initial={DEFAULT.walletAddress} onPicked={onPicked} />);
    await userEvent.click(select());
    await userEvent.click(screen.getByRole("option", { name: "Wallet …21C7 · 30 coins" }));
    expect(onPicked).toHaveBeenCalledTimes(1);
    expect(onPicked).toHaveBeenCalledWith(TRAVEL.walletAddress);
    expect(select()).toHaveTextContent("Wallet …21C7 · 30 coins");
  });

  it("keeps a wallet already picked instead of preselecting the default", () => {
    const onPicked = vi.fn();
    render(<Harness initial={TRAVEL.walletAddress} onPicked={onPicked} />);
    expect(onPicked).not.toHaveBeenCalled();
    expect(select()).toHaveTextContent("Wallet …21C7 · 30 coins");
  });

  it("shows nothing picked, and picks nothing, for a wallet that is no longer the caller's", () => {
    const onPicked = vi.fn();
    render(<Harness initial="0xgone" onPicked={onPicked} />);
    expect(onPicked).not.toHaveBeenCalled();
    expect(select()).not.toHaveTextContent(/wallet/i);
  });

  it("says only the caller's own wallets are listed, and when the coins arrive", () => {
    render(<Harness />);
    const help = "Only wallets you own are listed. Coins arrive when the claim is approved.";
    expect(screen.getByText(help)).toBeInTheDocument();
  });

  it("shows the form's message for the wallet", () => {
    render(<Harness initial={DEFAULT.walletAddress} error="That wallet isn't one of yours any more. Pick another." />);
    expect(screen.getByText("That wallet isn't one of yours any more. Pick another.")).toBeInTheDocument();
    expect(select()).toBeInvalid();
  });
});
