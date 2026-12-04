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
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import NoWalletNotice from "./NoWalletNotice";

function renderNotice(onCheckAgain = vi.fn(), checking = false) {
  render(
    <MemoryRouter>
      <NoWalletNotice onCheckAgain={onCheckAgain} checking={checking} />
    </MemoryRouter>,
  );
  return onCheckAgain;
}

describe("NoWalletNotice", () => {
  it("says what to do, in the words of frontend-spec 6.2", () => {
    renderNotice();
    expect(screen.getByRole("heading", { name: "You need a wallet to claim coins" })).toBeInTheDocument();
    expect(
      screen.getByText("Create one in the WSO2 Wallet app in the WSO2 super app on your phone, then come back here."),
    ).toBeInTheDocument();
  });

  it("Check again calls onCheckAgain", async () => {
    const onCheckAgain = renderNotice();
    await userEvent.click(screen.getByRole("button", { name: "Check again" }));
    expect(onCheckAgain).toHaveBeenCalledTimes(1);
  });

  it("waits instead of taking a second click while the wallets are being asked for", () => {
    renderNotice(vi.fn(), true);
    expect(screen.getByRole("button", { name: "Checking…" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Check again" })).not.toBeInTheDocument();
  });

  it("has no link to the wallet, which has no web address: its one link is Browse activities", () => {
    renderNotice();
    const notice = screen.getByRole("status");
    const anchors = within(notice).queryAllByRole("link");
    expect(anchors).toHaveLength(1);
    expect(anchors[0]).toHaveAccessibleName("Browse activities");
    expect(anchors[0]).toHaveAttribute("href", "/rewards/activities");
    expect(notice.querySelectorAll("a")).toHaveLength(1);
    expect(notice.querySelector("a[href^='http'], a[href^='//']")).toBeNull();
  });

  it("is a status, not an alert: it describes a steady state", () => {
    renderNotice();
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
