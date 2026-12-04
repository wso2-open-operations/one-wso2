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
import type { PastLeaderboard } from "../api/amplifyTypes";

const state = vi.hoisted(() => ({
  query: {} as Record<string, unknown>,
  months: [] as (string | undefined)[],
}));

vi.mock("../api/usePastLeaderboard", () => ({
  usePastLeaderboard: (month: string | undefined) => {
    state.months.push(month);
    return state.query;
  },
}));
vi.mock("../api/useAmplifyPeople", () => ({ useAmplifyPeople: () => new Map() }));
vi.mock("../api/useAmplifyData", () => ({ isAmplifyBackendConfigured: () => true }));
vi.mock("@hooks/useDocumentTitle", () => ({ useDocumentTitle: () => undefined }));

import PastLeaderboardPage, { PastLeaderboardBoard } from "./PastLeaderboardPage";

function board(entries: PastLeaderboard["entries"]): PastLeaderboard {
  return {
    month: "2026-11",
    monthStart: "2026-11-01T00:00:00Z",
    monthEnd: "2026-12-01T00:00:00Z",
    generatedAt: "2026-12-04T00:00:00Z",
    people: entries.length,
    entries,
  };
}

const FOUR = [
  { rank: 1, displayName: "Ada Lovelace", email: "ada@example.com", points: 120, reachedAt: "2026-11-20T08:00:00Z" },
  { rank: 2, displayName: "Grace Hopper", email: "grace@example.com", points: 90, reachedAt: null },
  { rank: 3, displayName: "Alan Turing", email: "alan@example.com", points: 60, reachedAt: null },
  { rank: 4, displayName: "Former participant", email: null, points: 10, reachedAt: null },
];

beforeEach(() => {
  state.query = { isPending: true, isError: false, data: undefined, error: null, refetch: vi.fn() };
  state.months = [];
});

describe("PastLeaderboardBoard", () => {
  it("puts the top three on the podium and everyone in the ranking", () => {
    render(<PastLeaderboardBoard board={board(FOUR)} people={new Map()} />);
    expect(screen.getByText("November 2026 · final · 4 people")).toBeTruthy();
    const podium = screen.getByRole("list", { name: "Top three amplifiers" });
    expect(within(podium).getByText("Ada Lovelace")).toBeTruthy();
    expect(within(podium).queryByText("Former participant")).toBeNull();
    const rows = within(screen.getByRole("table", { name: "November 2026 ranking" })).getAllByRole("row");
    expect(rows).toHaveLength(5);
    expect(within(rows[4]).getByText("Former participant")).toBeTruthy();
    expect(within(rows[4]).getByText("10")).toBeTruthy();
  });

  it("says when nobody earned points, with no CSV to download", () => {
    render(<PastLeaderboardBoard board={board([])} people={new Map()} />);
    expect(screen.getByText("Nobody earned points in November 2026.")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Download CSV" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("downloads the ranking as CSV", () => {
    const createObjectURL = vi.fn(() => "blob:x");
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    render(<PastLeaderboardBoard board={board(FOUR)} people={new Map()} />);
    fireEvent.click(screen.getByRole("button", { name: "Download CSV" }));
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:x");
    click.mockRestore();
  });
});

describe("PastLeaderboardPage", () => {
  it("asks for last month first", () => {
    render(<PastLeaderboardPage />);
    const now = new Date();
    const last = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const expected = `${last.getUTCFullYear()}-${String(last.getUTCMonth() + 1).padStart(2, "0")}`;
    expect(state.months[0]).toBe(expected);
  });

  it("shows the board once it loads", () => {
    state.query = { isPending: false, isError: false, data: board(FOUR), error: null, refetch: vi.fn() };
    render(<PastLeaderboardPage />);
    expect(screen.getByRole("heading", { name: "Past Leaderboards" })).toBeTruthy();
    expect(screen.getByText("November 2026 · final · 4 people")).toBeTruthy();
  });

  it("reports a failed load", () => {
    state.query = { isPending: false, isError: true, data: undefined, error: new Error("boom"), refetch: vi.fn() };
    render(<PastLeaderboardPage />);
    expect(screen.getByRole("alert").textContent).toContain("Couldn't load this board.");
  });
});
