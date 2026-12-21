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
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import type { DashboardOwnPost, DashboardOwnPosts } from "../../api/amplifyTypes";

const h = vi.hoisted(() => ({
  canExport: true,
  exportCsv: vi.fn(),
  saveFile: vi.fn(),
  days: [] as number[],
  failDays: null as number | null,
  refetch: vi.fn(),
}));

const post = (i: number, over: Partial<DashboardOwnPost> = {}): DashboardOwnPost => ({
  reference: `AMP-${i}`,
  employeeId: `e-${i}`,
  name: `Author ${i}`,
  publishedAt: `2026-12-${String(10 + i).padStart(2, "0")}T10:00:00Z`,
  categoryCode: "EVENT",
  categoryLabel: "Company event",
  linkedinUrl: `https://www.linkedin.com/feed/update/urn:li:share:${i}`,
  status: "ACTIVE",
  points: 10,
  metrics: null,
  ...over,
});

const board: DashboardOwnPosts = {
  asOf: "2026-12-20T04:00:00Z",
  windowDays: 30,
  totals: { ownPosts: 3, authors: 2, measured: 2, reactions: 7, comments: 2, reshares: 1, impressions: 300, membersReached: 120, points: 30 },
  items: [
    post(1, { metrics: { reactions: 5, comments: 1, reshares: 1, impressions: 200, membersReached: 80, capturedOn: "2026-12-20" } }),
    post(2, { name: "Author 2", metrics: { reactions: 2, comments: 1, reshares: 0, impressions: 100, membersReached: 40, capturedOn: "2026-12-20" } }),
    post(3, { name: "Author 3", categoryLabel: "Product", linkedinUrl: "https://evil.example.com/x" }),
  ],
};

vi.mock("../../api/useAmplifyDashboards", () => ({
  useDashboardOwnPosts: (days: number) => {
    h.days.push(days);
    if (h.failDays === days) {
      return { data: undefined, isPending: false, isError: true, isFetching: false, error: new Error("boom"), refetch: h.refetch };
    }
    return { data: { ...board, windowDays: days }, isPending: false, isError: false, isFetching: false, error: null, refetch: vi.fn() };
  },
  useOwnPostsExport: () => h.exportCsv,
}));
vi.mock("../../api/useAmplifyEditorAccess", () => ({
  useAmplifyGrant: () => ({ hasAccess: h.canExport, isResolving: false, retry: vi.fn() }),
}));
vi.mock("../../util/saveFile", () => ({ saveFile: h.saveFile }));
vi.mock("../../components/AmplifyShell", () => ({ default: ({ children }: { children: ReactNode }) => <div>{children}</div> }));

import OwnPostsPage, { ownPostsFileName } from "./OwnPostsBoard";

const table = () => screen.getByRole("table", { name: "Own posts" });
const bodyRows = () => Array.from(table().querySelectorAll<HTMLElement>("tbody tr"));
const names = () => bodyRows().map((r) => r.querySelectorAll("td")[0].textContent);

describe("Own Posts board", () => {
  beforeEach(() => {
    h.canExport = true;
    h.exportCsv.mockReset();
    h.saveFile.mockReset();
    h.days.length = 0;
  });

  it("shows the totals and one row per post, newest first, '–' where not measured", () => {
    render(<OwnPostsPage />);
    expect(screen.getByRole("region", { name: "Own posts" }).textContent).toContain("3");
    expect(screen.getByRole("region", { name: "Reactions" }).textContent).toContain("on 2 measured posts");
    expect(screen.getByRole("region", { name: "Members reached" }).textContent).toContain("120");
    expect(names()).toEqual(["Author 3", "Author 2", "Author 1"]);
    expect(bodyRows().map((r) => r.querySelectorAll("td")[1].textContent)).toEqual(["Dec 13", "Dec 12", "Dec 11"]);
    expect(within(bodyRows()[0]).getAllByLabelText("Not measured")).toHaveLength(5);
    // Only LinkedIn links are offered.
    expect(within(bodyRows()[0]).queryByRole("link")).toBeNull();
    expect(within(bodyRows()[2]).getByRole("link", { name: "Author 1's post on LinkedIn" })).toBeTruthy();
  });

  it("sorts by a LinkedIn count with unmeasured posts last, both ways", () => {
    render(<OwnPostsPage />);
    const reactions = () => bodyRows().map((r) => r.querySelectorAll("td")[5].textContent);
    fireEvent.click(within(table()).getByRole("button", { name: "Reactions" }));
    expect(reactions()).toEqual(["5", "2", "–"]);
    fireEvent.click(within(table()).getByRole("button", { name: "Reactions" }));
    expect(reactions()).toEqual(["2", "5", "–"]);
  });

  it("sorts by author A to Z first, then Z to A", () => {
    render(<OwnPostsPage />);
    fireEvent.click(within(table()).getByRole("button", { name: "Author" }));
    expect(names()).toEqual(["Author 1", "Author 2", "Author 3"]);
    fireEvent.click(within(table()).getByRole("button", { name: "Author" }));
    expect(names()).toEqual(["Author 3", "Author 2", "Author 1"]);
  });

  it("sorts by category, ties by author", () => {
    render(<OwnPostsPage />);
    fireEvent.click(within(table()).getByRole("button", { name: "Category" }));
    expect(names()).toEqual(["Author 1", "Author 2", "Author 3"]);
    fireEvent.click(within(table()).getByRole("button", { name: "Category" }));
    expect(names()).toEqual(["Author 3", "Author 1", "Author 2"]);
  });

  it("searches by name or category", () => {
    render(<OwnPostsPage />);
    const search = screen.getByRole("textbox", { name: "Search own posts" });
    fireEvent.change(search, { target: { value: "product" } });
    expect(names()).toEqual(["Author 3"]);
    fireEvent.change(search, { target: { value: "AUTHOR 2" } });
    expect(names()).toEqual(["Author 2"]);
    fireEvent.change(search, { target: { value: "nobody" } });
    expect(bodyRows()).toHaveLength(1);
    expect(table().textContent).toContain("Nothing matches “nobody”.");
  });

  it("switches the period: the label, the query and the CSV file", async () => {
    const blob = new Blob(["author\r\n"], { type: "text/csv" });
    h.exportCsv.mockResolvedValue(blob);
    render(<OwnPostsPage />);
    fireEvent.click(screen.getByRole("button", { name: "90 days" }));
    expect(h.days.at(-1)).toBe(90);
    expect(screen.getByText(/last 90 days/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Download CSV" }));
    await waitFor(() => expect(h.saveFile).toHaveBeenCalledWith(blob, "amplify-own-posts-90d-2026-12-20.csv"));
    expect(h.exportCsv).toHaveBeenCalledWith(90);
  });

  it("keeps the period switch after a period fails, with Retry, so another period is one click away", () => {
    h.failDays = 90;
    try {
      render(<OwnPostsPage />);
      fireEvent.click(screen.getByRole("button", { name: "90 days" }));
      expect(screen.getByText(/load this board/)).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: /retry/i }));
      expect(h.refetch).toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: "30 days" }));
      expect(screen.getByText(/last 30 days/)).toBeTruthy();
    } finally {
      h.failDays = null;
    }
  });

  it("downloads the CSV for the board's period, for CAN_EXPORT only", async () => {
    const blob = new Blob(["author\r\n"], { type: "text/csv" });
    h.exportCsv.mockResolvedValue(blob);
    render(<OwnPostsPage />);
    fireEvent.click(screen.getByRole("button", { name: "Download CSV" }));
    await waitFor(() => expect(h.saveFile).toHaveBeenCalledWith(blob, ownPostsFileName(30, board.asOf)));
    expect(h.exportCsv).toHaveBeenCalledWith(30);
    expect(ownPostsFileName(30, board.asOf)).toBe("amplify-own-posts-30d-2026-12-20.csv");
  });

  it("hides Download CSV without the export grant", () => {
    h.canExport = false;
    render(<OwnPostsPage />);
    expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();
  });
});
