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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

const originalUrl = { createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL };

beforeEach(() => {
  state.query = { isPending: true, isError: false, data: undefined, error: null, refetch: vi.fn() };
  state.months = [];
});

// Undo every stub even when an assertion fails, so none leaks into a later test.
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Object.assign(URL, originalUrl);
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

  it("shows no paging when the ranking fits on one page", () => {
    render(<PastLeaderboardBoard board={board(FOUR)} people={new Map()} />);
    expect(screen.queryByRole("button", { name: /next page/i })).toBeNull();
  });

  it("pages a long ranking, keeps shared ranks, and puts everyone in the CSV", () => {
    let csv = "";
    vi.stubGlobal(
      "Blob",
      class {
        constructor(parts: string[]) {
          csv = parts.join("");
        }
      },
    );
    Object.assign(URL, { createObjectURL: vi.fn(() => "blob:x"), revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    const many = Array.from({ length: 23 }, (_, i) => ({
      rank: i < 11 ? i + 1 : 11,
      displayName: `Person ${i + 1}`,
      email: `p${i + 1}@example.com`,
      points: i < 11 ? 300 - i * 10 : 190,
      reachedAt: null,
    }));
    render(<PastLeaderboardBoard board={board(many)} people={new Map()} />);
    const table = () => screen.getByRole("table", { name: "November 2026 ranking" });
    expect(within(table()).getAllByRole("row")).toHaveLength(11);
    expect(within(table()).getByText("Person 10")).toBeTruthy();
    expect(within(table()).queryByText("Person 11")).toBeNull();
    expect(screen.getByText("1–10 of 23")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /next page/i }));
    const second = within(table()).getAllByRole("row");
    expect(second).toHaveLength(11);
    expect(within(second[1]).getByText("Person 11")).toBeTruthy();
    expect(within(second[2]).getByText("11")).toBeTruthy();
    expect(screen.getByText("11–20 of 23")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Download CSV" }));
    expect(csv).toContain("Person 1,");
    expect(csv).toContain("Person 23,");
  });

  it("starts another month on its first page", () => {
    const many = (month: string) => ({
      ...board(
        Array.from({ length: 23 }, (_, i) => ({
          rank: i + 1,
          displayName: `${month} person ${i + 1}`,
          email: `${month}-${i + 1}@example.com`,
          points: 300 - i,
          reachedAt: null,
        })),
      ),
      month,
    });
    const { rerender } = render(<PastLeaderboardBoard board={many("2026-11")} people={new Map()} />);
    fireEvent.click(screen.getByRole("button", { name: /next page/i }));
    expect(screen.getByText("11–20 of 23")).toBeTruthy();
    rerender(<PastLeaderboardBoard board={many("2026-10")} people={new Map()} />);
    expect(screen.getByText("1–10 of 23")).toBeTruthy();
    const rows = within(screen.getByRole("table", { name: "October 2026 ranking" })).getAllByRole("row");
    expect(within(rows[1]).getByText("2026-10 person 1")).toBeTruthy();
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
  });

  it("uses the directory's name on screen and in the CSV when it differs from the board's", () => {
    let csv = "";
    vi.stubGlobal(
      "Blob",
      class {
        constructor(parts: string[]) {
          csv = parts.join("");
        }
      },
    );
    Object.assign(URL, { createObjectURL: vi.fn(() => "blob:x"), revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    const people = new Map([["ada@example.com", { name: "Ada New", photoUrl: null }]]);
    const entries = [{ ...FOUR[0], displayName: "Ada Old" }];
    render(<PastLeaderboardBoard board={board(entries)} people={people} />);
    const rows = within(screen.getByRole("table", { name: "November 2026 ranking" })).getAllByRole("row");
    expect(within(rows[1]).getByText("Ada New")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Download CSV" }));
    expect(csv).toContain("1,Ada New,ada@example.com,120,");
    expect(csv).not.toContain("Ada Old");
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
