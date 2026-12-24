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

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { MyPoints } from "../api/amplifyTypes";

type Query = {
  data: MyPoints | undefined;
  isPending: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => void;
};

const h = vi.hoisted(() => ({
  all: undefined as unknown as Query,
  month: undefined as unknown as Query,
  scopes: [] as string[],
}));

vi.mock("../api/useAmplifyData", () => ({
  useMyPoints: (scope: "ALL" | "MONTH") => {
    h.scopes.push(scope);
    return scope === "ALL" ? h.all : h.month;
  },
}));

import PointsTiles from "./PointsTiles";
import { WALLETS_OFF_NOTE } from "../util/coins";

const coins = {
  walletsEnabled: false,
  blockPoints: 100,
  blockCoins: 10,
  schedule: "MONTHLY" as const,
  heldPoints: 40,
  carryPoints: 0,
  pointsTowardNext: 40,
  coinsReceived: 120,
  wallet: null,
};

const loaded = (period: string, points: number | null, rank: number | null): Query => ({
  data: { period, standing: { employeeId: "e-1", points, rank, inTopN: false }, coins, monthly: [] },
  isPending: false,
  isError: false,
  error: null,
  refetch: vi.fn(),
});

beforeEach(() => {
  h.all = loaded("ALL", 1240, 12);
  h.month = loaded("2026-11", 85, 4);
  h.scopes.length = 0;
});

const tile = (name: string) => screen.getByRole("region", { name });

describe("PointsTiles", () => {
  it("shows this month's points and rank, all-time points, Coins received and progress to the next Coins", () => {
    render(<PointsTiles />);
    expect(new Set(h.scopes)).toEqual(new Set(["ALL", "MONTH"]));
    expect(tile("This month").textContent).toContain("85 points");
    expect(tile("This month").textContent).toContain("You're #4");
    expect(tile("All time").textContent).toContain("1,240 points");
    expect(tile("All time").textContent).toContain("Since you joined Amplify");
    expect(tile("Coins received").textContent).toContain("120");
    expect(tile("Coins received").textContent).toContain(WALLETS_OFF_NOTE);
    expect(tile("Next Coins").textContent).toContain("40 / 100 points");
    expect(tile("Next Coins").textContent).toContain("60 more for 10 Coins");
    const bar = within(tile("Next Coins")).getByRole("progressbar", { name: "Progress to your next Coins" });
    expect(bar.getAttribute("aria-valuenow")).toBe("40");
  });

  it("says the Coins are in the wallet once wallets are on", () => {
    const on = loaded("ALL", 1240, 12);
    h.all = { ...on, data: { ...on.data!, coins: { ...coins, walletsEnabled: true } } };
    render(<PointsTiles />);
    expect(tile("Coins received").textContent).toContain("In your WSO2 Coins wallet");
  });

  it("says when the caller has no rank this month", () => {
    h.month = loaded("2026-11", null, null);
    render(<PointsTiles />);
    expect(tile("This month").textContent).toContain("0 points");
    expect(tile("This month").textContent).toContain("Not ranked yet");
  });

  it("has no links without a history page", () => {
    render(<PointsTiles />);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("links History on the Next Coins tile to the given page", () => {
    render(
      <MemoryRouter>
        <PointsTiles historyTo="/amplify/my-points" />
      </MemoryRouter>,
    );
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0].textContent).toBe("History");
    expect(links[0].getAttribute("href")).toBe("/amplify/my-points");
  });

  it("shows placeholders while either period loads", () => {
    h.month = { ...h.month, data: undefined, isPending: true };
    render(<PointsTiles />);
    expect(screen.queryByRole("region", { name: "This month" })).toBeNull();
  });

  it("offers a retry of both when either fails", () => {
    h.month = { ...h.month, data: undefined, isError: true, error: new Error("down") };
    render(<PointsTiles />);
    expect(screen.getByText(/Couldn't load your points/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(h.all.refetch).toHaveBeenCalled();
    expect(h.month.refetch).toHaveBeenCalled();
  });

  it("shows Coins ready, not 0 / 10, when the points fill whole blocks", () => {
    const on = loaded("ALL", 10, 12);
    h.all = {
      ...on,
      data: {
        ...on.data!,
        coins: { ...coins, walletsEnabled: true, blockPoints: 10, blockCoins: 1, heldPoints: 10, pointsTowardNext: 0 },
      },
    };
    render(<PointsTiles />);
    expect(tile("Next Coins").textContent).toContain("1 Coin ready");
    expect(tile("Next Coins").textContent).toContain("Sent at the next conversion · 0 / 10 toward more");
    expect(tile("Next Coins").textContent).not.toContain("more for");
  });

  it("shows this month against the target under the monthly rule", () => {
    const on = loaded("ALL", 1240, 12);
    const monthly = { rule: "MONTHLY_THRESHOLD" as const, thresholdPoints: 100, monthPoints: 60, conversionDay: 5, nextConversionOn: "2027-01-05" };
    h.all = { ...on, data: { ...on.data!, coins: { ...coins, ...monthly } } };
    const { unmount } = render(<PointsTiles />);
    expect(tile("Coins this month").textContent).toContain("60 / 100 points");
    expect(tile("Coins this month").textContent).toContain("40 more this month for Coins");
    const bar = within(tile("Coins this month")).getByRole("progressbar", { name: "Progress to this month's Coins" });
    expect(bar.getAttribute("aria-valuenow")).toBe("60");
    expect(screen.queryByRole("region", { name: "Next Coins" })).toBeNull();
    unmount();

    h.all = { ...on, data: { ...on.data!, coins: { ...coins, ...monthly, monthPoints: 150 } } };
    render(<PointsTiles />);
    expect(tile("Coins this month").textContent).toContain("15 Coins so far");
    expect(tile("Coins this month").textContent).toContain("This month's points become Coins on Jan 5");
  });

  it("counts the carry and says when ready Coins wait for wallets", () => {
    const off = loaded("ALL", 240, 12);
    h.all = { ...off, data: { ...off.data!, coins: { ...coins, heldPoints: 230, carryPoints: 10, pointsTowardNext: 40 } } };
    render(<PointsTiles />);
    expect(tile("Next Coins").textContent).toContain("20 Coins ready");
    expect(tile("Next Coins").textContent).toContain("Sent once Coins go to wallets · 40 / 100 toward more");
  });
});
