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

import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import MonthlyLeaderboardHelp, { MONTHLY_LEADERBOARD_COINS_NOTE, MONTHLY_LEADERBOARD_NOTE } from "./MonthlyLeaderboardHelp";

const phase3 = vi.hoisted(() => ({ on: false }));
vi.mock("../util/phase3", () => ({ isAmplifyPhase3Enabled: () => phase3.on }));

afterEach(() => {
  phase3.on = false;
});

async function openHelp() {
  const button = screen.getByRole("button", { name: "How the monthly leaderboard works" });
  fireEvent.focus(button);
  fireEvent.mouseOver(button);
  return screen.findByRole("tooltip");
}

describe("MonthlyLeaderboardHelp", () => {
  it("explains the monthly reset on hover or focus, and describes the button for screen readers", async () => {
    render(<MonthlyLeaderboardHelp />);
    const tip = await openHelp();
    expect(tip.textContent).toBe(MONTHLY_LEADERBOARD_NOTE);
    expect(MONTHLY_LEADERBOARD_NOTE).toContain("1st of every month (00:00 UTC)");
    expect(MONTHLY_LEADERBOARD_NOTE).toContain("don't carry over to next month's leaderboard");
    const button = screen.getByRole("button", { name: "How the monthly leaderboard works" });
    expect(button.getAttribute("aria-describedby")).toBe(tip.id);
  });

  it("adds the Coins note only where Coins are on", async () => {
    phase3.on = true;
    render(<MonthlyLeaderboardHelp />);
    const tip = await openHelp();
    expect(tip.textContent).toBe(`${MONTHLY_LEADERBOARD_NOTE} ${MONTHLY_LEADERBOARD_COINS_NOTE}`);
    expect(MONTHLY_LEADERBOARD_COINS_NOTE).toContain("monthly Coins target");
    expect(MONTHLY_LEADERBOARD_COINS_NOTE).toContain("nothing carries over to the next month");
  });
});
