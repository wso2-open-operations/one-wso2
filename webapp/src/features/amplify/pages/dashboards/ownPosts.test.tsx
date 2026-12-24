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
  campaigns: 0,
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
  useDashboardCampaigns: () => {
    h.campaigns += 1;
    return { data: undefined, isPending: true, isError: false, isFetching: true, error: null, refetch: vi.fn() };
  },
}));
vi.mock("../../api/useAmplifyEditorAccess", () => ({
  useAmplifyGrant: () => ({ hasAccess: h.canExport, isResolving: false, retry: vi.fn() }),
  useAmplifyDashboardAccess: () => ({ hasAccess: true, isResolving: false, retry: vi.fn() }),
}));
vi.mock("./PersonDetailDialog", () => ({
  default: ({ person }: { person: { displayName?: string } }) => <div role="dialog">{person.displayName}</div>,
}));
vi.mock("../../util/saveFile", () => ({ saveFile: h.saveFile }));
vi.mock("../../components/AmplifyShell", () => ({ default: ({ children }: { children: ReactNode }) => <div>{children}</div> }));

import { MemoryRouter, useLocation } from "react-router";
import { OwnPostsBoard, ownPostsFileName, REMOVED_HINT } from "./OwnPostsBoard";
import PostPerformancePage from "./PostPerformanceBoard";

/** Where the page's address is now, so a test can see the view switch write it. */
function Where() {
  return <output data-testid="where">{useLocation().search}</output>;
}
const search = () => screen.getByTestId("where").textContent;

/** Post Performance opened on its own-posts view, the way the old Own Posts address now lands. */
function OwnPostsPage({ at = "/amplify/dashboards/posts?view=own-posts" }: { at?: string }) {
  return (
    <MemoryRouter initialEntries={[at]}>
      <PostPerformancePage />
      <Where />
    </MemoryRouter>
  );
}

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

  it("shows the totals and one row per post, newest first, one 'No reading yet' cell where not measured", () => {
    render(<OwnPostsPage />);
    expect(screen.getByRole("region", { name: "Own posts" }).textContent).toContain("3");
    expect(screen.getByRole("region", { name: "Engagement" }).textContent).toContain("on 2 measured posts");
    expect(screen.getByRole("region", { name: "Reach" }).textContent).toContain("about 120 members reached");
    expect(names()).toEqual(["Author 3", "Author 2", "Author 1"]);
    expect(bodyRows().map((r) => r.querySelectorAll("td")[1].textContent)).toEqual(["Dec 13", "Dec 12", "Dec 11"]);
    expect(within(bodyRows()[0]).getAllByLabelText("Not measured")).toHaveLength(1);
    expect(bodyRows()[0].textContent).toContain("No reading yet");
    expect(bodyRows()[0].textContent).toContain("Live");
    // Only LinkedIn links are offered.
    expect(within(bodyRows()[0]).queryByRole("link")).toBeNull();
    expect(within(bodyRows()[2]).getByRole("link", { name: "Author 1's post on LinkedIn" })).toBeTruthy();
  });

  it("sorts by a LinkedIn count with unmeasured posts last, both ways", () => {
    render(<OwnPostsPage />);
    const reactions = () => bodyRows().map((r) => r.querySelectorAll("td")[5].textContent);
    fireEvent.click(within(table()).getByRole("button", { name: "Reactions" }));
    expect(reactions()).toEqual(["5", "2", "No reading yet"]);
    fireEvent.click(within(table()).getByRole("button", { name: "Reactions" }));
    expect(reactions()).toEqual(["2", "5", "No reading yet"]);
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

  it("switches between company posts and own posts, keeping the view in the address", () => {
    render(<OwnPostsPage at="/amplify/dashboards/posts" />);
    expect(screen.queryByRole("table", { name: "Own posts" })).toBeNull();
    expect(h.campaigns).toBeGreaterThan(0);
    expect(screen.queryByRole("group", { name: "Period" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Employees' own posts" }));
    expect(search()).toBe("?view=own-posts");
    expect(table()).toBeTruthy();
    expect(screen.getByRole("group", { name: "Period" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Company posts" }));
    expect(search()).toBe("");
    expect(screen.queryByRole("table", { name: "Own posts" })).toBeNull();
  });

  it("leaves out the category and LinkedIn columns when no post has them", () => {
    const bare = { ...board, totals: { ...board.totals, measured: 0 }, items: board.items.map((p) => ({ ...p, categoryLabel: null, metrics: null })) };
    render(
      <MemoryRouter>
        <OwnPostsBoard data={bare} />
      </MemoryRouter>,
    );
    const heads = Array.from(table().querySelectorAll("thead th")).map((th) => th.textContent);
    expect(heads).toEqual(["Author", "Posted", "Status", "Points", "Post"]);
    expect(screen.getByRole("region", { name: "Reach" }).textContent).toContain("–");
    expect(screen.getByRole("textbox", { name: "Search own posts" }).getAttribute("placeholder")).toBe("Search by author");
  });

  it("marks removed posts, explains why, and filters by status", () => {
    const mixed = { ...board, items: [...board.items, post(4, { name: "Author 4", status: "REMOVED", points: 0 })] };
    render(
      <MemoryRouter>
        <OwnPostsBoard data={mixed} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("region", { name: "Points" }).textContent).toContain("after 1 removed");
    const filter = screen.getByRole("group", { name: "Filter by status" });
    fireEvent.click(within(filter).getByRole("button", { name: /^Removed/ }));
    expect(names()).toEqual(["Author 4"]);
    fireEvent.click(within(filter).getByRole("button", { name: /^Live/ }));
    expect(names()).toEqual(["Author 3", "Author 2", "Author 1"]);
  });

  it("explains Removed in a tooltip that describes the chip, from the keyboard too", async () => {
    const mixed = { ...board, items: [...board.items, post(4, { name: "Author 4", status: "REMOVED", points: 0 })] };
    render(
      <MemoryRouter>
        <OwnPostsBoard data={mixed} />
      </MemoryRouter>,
    );
    const chip = within(bodyRows()[0]).getByText("Removed").closest<HTMLElement>("[tabindex]")!;
    fireEvent.focus(chip);
    fireEvent.mouseOver(chip);
    const tip = await screen.findByRole("tooltip");
    expect(tip.textContent).toBe(REMOVED_HINT);
    expect(chip.getAttribute("aria-describedby")).toBe(tip.id);
  });

  it("drops a Removed filter that a new period has no chips for", () => {
    const mixed = { ...board, windowDays: 90, items: [...board.items, post(4, { name: "Author 4", status: "REMOVED", points: 0 })] };
    const { rerender } = render(
      <MemoryRouter>
        <OwnPostsBoard data={mixed} />
      </MemoryRouter>,
    );
    fireEvent.click(within(screen.getByRole("group", { name: "Filter by status" })).getByRole("button", { name: /^Removed/ }));
    expect(names()).toEqual(["Author 4"]);
    rerender(
      <MemoryRouter>
        <OwnPostsBoard data={board} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("group", { name: "Filter by status" })).toBeNull();
    expect(names()).toEqual(["Author 3", "Author 2", "Author 1"]);
  });

  it("keeps the period in the address, so a link opens it", () => {
    render(<OwnPostsPage at="/amplify/dashboards/posts?view=own-posts&days=365" />);
    expect(h.days.at(-1)).toBe(365);
    expect(screen.getByText(/last 365 days/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "90 days" }));
    expect(search()).toBe("?view=own-posts&days=90");
    fireEvent.click(screen.getByRole("button", { name: "30 days" }));
    expect(search()).toBe("?view=own-posts");
  });

  it("falls back to 30 days for a period it doesn't offer", () => {
    render(<OwnPostsPage at="/amplify/dashboards/posts?view=own-posts&days=7" />);
    expect(h.days.at(-1)).toBe(30);
  });

  it("opens the author's popup from their name", () => {
    render(<OwnPostsPage />);
    fireEvent.click(within(bodyRows()[1]).getByRole("button", { name: "Author 2" }));
    expect(screen.getByRole("dialog").textContent).toBe("Author 2");
  });

  it("hides the status filter when nothing was removed", () => {
    render(<OwnPostsPage />);
    expect(screen.queryByRole("group", { name: "Filter by status" })).toBeNull();
  });
});
