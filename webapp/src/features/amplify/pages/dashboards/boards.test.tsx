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

import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type {
  DashboardGlance,
  DashboardOperations,
  DashboardParticipation,
  DashboardCampaignMember,
  DashboardCampaigns,
  DashboardScorecard,
  DashboardInfluence,
  GroupBoard,
} from "../../api/amplifyTypes";
import { exportRange, exportRangeProblem, nextSort } from "../../util/dashboardFormat";
import { GlanceBoard } from "./GlanceBoard";
import { OperationsBoard } from "./OperationsBoard";
import { ExportPanel, Funnel, HouseTable, LocationTable, TeamTable } from "./ParticipationBoard";
import PostPerformancePage, { PostPerformanceBoard } from "./PostPerformanceBoard";
import { MemoryRouter } from "react-router";
import PersonDetailDialog from "./PersonDetailDialog";
import { ScorecardBoard } from "./ScorecardBoard";
import { InfluenceBoard } from "./InfluenceBoard";

const showError = vi.fn();
vi.mock("@context/notifications/NotificationsContext", () => ({
  useNotifications: () => ({ showError, showSuccess: vi.fn() }),
}));

vi.mock("../../api/useAmplifyData", () => ({
  isAmplifyBackendConfigured: () => true,
  useAmplifyConfig: () => ({ linkedinOrgUrn: "urn:li:organization:1", privacyNoticeUrl: "https://example.test/privacy", campaignLinkOrigins: ["https://www.linkedin.com", "https://linkedin.com"] }),
}));
// The `amplifyPhase3` preview flag: on, except where a test turns it off.
const flag = vi.hoisted(() => ({ phase3: true }));
vi.mock("../../util/phase3", () => ({ isAmplifyPhase3Enabled: () => flag.phase3 }));
const grants = vi.hoisted(() => ({ admin: false }));
const retryMutate = vi.hoisted(() => vi.fn());
const sendMutate = vi.hoisted(() => vi.fn());
vi.mock("../../api/useAmplifyEditorAccess", () => ({
  useAmplifyDashboardAccess: () => ({ hasAccess: true, isResolving: false, retry: vi.fn() }),
  useAmplifyGrant: () => ({ hasAccess: grants.admin, isResolving: false, retry: vi.fn() }),
}));
vi.mock("../../api/useAmplifyMutations", () => ({
  useRetryAnnouncement: () => ({ mutate: retryMutate, isPending: false, isError: false }),
  useSendAnnouncement: () => ({ mutate: sendMutate, isPending: false, isError: false }),
}));
const boardsData = vi.hoisted(() => ({ campaigns: undefined as unknown }));
vi.mock("../../api/useAmplifyDashboards", () => ({
  useDashboardCampaigns: () => ({
    data: boardsData.campaigns,
    isPending: false,
    isError: false,
    isFetching: false,
    isPlaceholderData: false,
    error: null,
    refetch: vi.fn(),
  }),
  useDashboardPerson: () => ({
    isPending: false,
    isError: false,
    data: {
      employeeId: "e1",
      displayName: "Ada Lovelace",
      email: "ada@example.com",
      reposts: 1,
      repostsWithCommentary: 1,
      pointsThisMonth: 40,
      ownPostCount: 2,
      ownPosts: [
        { publishedAt: "2026-12-11T06:22:36Z", linkedinUrl: "https://www.linkedin.com/feed/update/urn:li:share:7400000000000000001", photoCount: 3 },
        { publishedAt: "2026-12-01T09:00:00Z", linkedinUrl: "javascript:alert(1)", photoCount: 0 },
      ],
      campaigns: [{ campaignId: "c1", title: "Launch", categoryCode: "PRODUCT", categoryLabel: "Product", isPriority: true, opensAt: "2026-10-19T00:00:00Z", closesAt: "2026-11-18T00:00:00Z", reposts: 1, repostsWithCommentary: 1, points: 25 }],
      byCategory: [{ code: "PRODUCT", label: "Product", reposts: 1, repostsWithCommentary: 1, points: 25 }],
    },
  }),
  useDashboardExport: () => vi.fn(),
  useInfluenceExport: () => vi.fn(),
  useDashboardParticipation: vi.fn(),
  useGroupBoard: vi.fn(),
}));
vi.mock("@features/org-chart/api/useOrgChart", () => ({
  useEmployeeDirectory: () => ({
    data: [{ employeeId: "E1", firstName: "Ada", lastName: "Lovelace", workEmail: "ada@example.com", employeeThumbnail: null, team: "Digital Engineering", businessUnit: "Engineering" }],
  }),
}));

const operations: DashboardOperations = {
  asOf: "2026-10-22T09:15:00Z",
  headcount: 830,
  kpis: {
    campaignsLive: 6,
    campaignsLivePriority: 2,
    campaignsClosingWithin7Days: 1,
    repostsThisMonth: 187,
    repostsPrevMonth: 164,
    peopleConnected: 150,
    connectionsExpired: 4,
    pointsThisMonth: 1840,
    peopleWithPoints: 128,
  },
  campaigns: [
    {
      campaignId: "c1",
      title: "Choreo Labs at KubeCon",
      categoryCode: "EVENT",
      categoryLabel: "Event",
      isPriority: true,
      opensAt: "2026-10-20T00:00:00Z",
      closesAt: "2026-11-19T00:00:00Z",
      reposts: 48,
      announcement: { status: "QUEUED", attempts: 3 },
    },
  ],
  shareHealth: { windowStart: "2026-10-01T00:00:00Z", published: 187, queued: 2, failed: 5, failedByReason: { NEEDS_RECONNECT: 4, PROVIDER_REJECTED: 1 } },
  connections: { active: 140, expiring: 6, expired: 4, revoked: 0, neverConnected: 680 },
};

/** The people table's body rows: not its two header rows or its totals row. */
const bodyRows = (table: HTMLElement) => Array.from(table.querySelectorAll<HTMLElement>("tbody tr"));

describe("OperationsBoard", () => {
  it("says 1 person has points, not 1 people", () => {
    render(<OperationsBoard data={{ ...operations, kpis: { ...operations.kpis, peopleWithPoints: 1 } }} />);
    expect(screen.getByText("1 person has points")).toBeTruthy();
    expect(screen.queryByText(/1 people/)).toBeNull();
  });

  it("shows the API's numbers and the retry the worker is on, with no reminder or retry buttons", () => {
    render(<OperationsBoard data={operations} />);
    expect(screen.getByText("187 / 0")).toBeTruthy();
    expect(screen.getByText("+23 vs last month")).toBeTruthy();
    expect(screen.getByText("Retrying · attempt 3")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Novera" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Reposts" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Reposts/Comments" })).toBeTruthy();
    expect(screen.getByText("Updated 2:45 PM LK | Updated 5:15 AM EDT | Updated 9:15 AM UTC")).toBeTruthy();
    expect(screen.getByText(/680 employees have never connected/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /remind|retry/i })).toBeNull();
  });

  describe("a failed Novera announcement", () => {
    const failed: DashboardOperations = {
      ...operations,
      campaigns: [{ ...operations.campaigns[0], announcement: { status: "FAILED" } }],
    };

    it("turns into RETRY on hover for an admin and re-queues on click", () => {
      grants.admin = true;
      retryMutate.mockClear();
      render(<OperationsBoard data={failed} />);
      const chip = screen.getByText("Failed after retries");
      fireEvent.mouseEnter(chip);
      expect(screen.getByText("RETRY")).toBeTruthy();
      fireEvent.click(screen.getByText("RETRY"));
      expect(retryMutate).toHaveBeenCalledWith({ campaignId: operations.campaigns[0].campaignId }, expect.any(Object));
      fireEvent.mouseLeave(screen.getByText("RETRY"));
      expect(screen.getByText("Failed after retries")).toBeTruthy();
    });

    it("tells the admin when the re-queue fails", () => {
      grants.admin = true;
      retryMutate.mockClear();
      showError.mockClear();
      render(<OperationsBoard data={failed} />);
      fireEvent.click(screen.getByText("Failed after retries"));
      const [, options] = retryMutate.mock.calls[0];
      options.onError(new Error("boom"));
      expect(showError).toHaveBeenCalledWith("Something went wrong, please try again.");
    });

    it("stays plain text for anyone without the admin grant", () => {
      grants.admin = false;
      render(<OperationsBoard data={failed} />);
      fireEvent.mouseEnter(screen.getByText("Failed after retries"));
      expect(screen.queryByText("RETRY")).toBeNull();
      expect(screen.queryByRole("button", { name: /retry the novera/i })).toBeNull();
    });
  });

  describe("a post that was never announced", () => {
    const none: DashboardOperations = {
      ...operations,
      campaigns: [{ ...operations.campaigns[0], announcement: { status: "NONE" } }],
    };

    it("turns into SEND on hover for an admin and queues on click", () => {
      grants.admin = true;
      sendMutate.mockClear();
      render(<OperationsBoard data={none} />);
      fireEvent.mouseEnter(screen.getByText("Not announced"));
      fireEvent.click(screen.getByText("SEND"));
      expect(sendMutate).toHaveBeenCalledWith({ campaignId: operations.campaigns[0].campaignId }, expect.any(Object));
    });

    it("stays plain text for anyone without the admin grant", () => {
      grants.admin = false;
      render(<OperationsBoard data={none} />);
      fireEvent.mouseEnter(screen.getByText("Not announced"));
      expect(screen.queryByText("SEND")).toBeNull();
    });
  });

  it("switches the points tile between month and year, and splits this month's reposts", () => {
    const withPeriods: DashboardOperations = {
      ...operations,
      kpis: { ...operations.kpis, repostsThisMonth: 8, repostsPrevMonth: 5, repostsThisMonthWithCommentary: 2, pointsThisMonth: 1840, pointsThisYear: 9000 },
    };
    render(<OperationsBoard data={withPeriods} />);
    const tile = screen.getByRole("region", { name: "Points awarded" });
    expect(within(tile).getByText("1,840")).toBeTruthy();
    expect(within(tile).getByRole("button", { name: "Month" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(tile).queryByRole("button", { name: "Week" })).toBeNull();
    fireEvent.click(within(tile).getByRole("button", { name: "Year" }));
    expect(within(tile).getByText("9,000")).toBeTruthy();
    const reposts = screen.getByRole("region", { name: "Reposts / Reposts with Comments" });
    expect(within(reposts).getByText("6 / 2")).toBeTruthy();
    expect(within(reposts).getByText(/\+3 vs last month/)).toBeTruthy();
  });

  it("treats a missing split or year as 0", () => {
    render(<OperationsBoard data={operations} />);
    const tile = screen.getByRole("region", { name: "Points awarded" });
    fireEvent.click(within(tile).getByRole("button", { name: "Year" }));
    expect(within(tile).getByText("0")).toBeTruthy();
  });

  it("says so when there are no posts", () => {
    render(<OperationsBoard data={{ ...operations, campaigns: [] }} />);
    expect(screen.getByText(/No posts are live/)).toBeTruthy();
  });

  // Novera reports how many people opened its chat after the card arrived; Amplify passes it through.
  const withAnnouncement = (announcement: DashboardOperations["campaigns"][number]["announcement"]): DashboardOperations => ({
    ...operations,
    campaigns: [{ ...operations.campaigns[0], announcement }],
  });

  it("shows who saw a sent card under the Novera chip, with what seen means", () => {
    render(
      <OperationsBoard
        data={withAnnouncement({ status: "SENT", sentAt: "2026-10-21T08:00:00Z", recipients: 900, seen: 312, seenCheckedAt: "2026-10-22T09:00:00Z" })}
      />,
    );
    expect(screen.getByText("Sent")).toBeTruthy();
    const seen = screen.getByText("Seen 312 / 900 (35%)");
    expect(seen.getAttribute("title")).toMatch(/^Opened the Novera chat after the card arrived/);
  });

  it.each([
    ["no seen count yet", { status: "SENT" as const, recipients: 900, seen: null }],
    ["an older backend without the fields", { status: "SENT" as const }],
    ["no recipients", { status: "SENT" as const, recipients: 0, seen: 0 }],
  ])("adds nothing to a sent card with %s", (_case, announcement) => {
    render(<OperationsBoard data={withAnnouncement(announcement)} />);
    expect(screen.getByText("Sent")).toBeTruthy();
    expect(screen.queryByText(/^Seen /)).toBeNull();
  });

  it("leaves a failed card as it was, whatever the counts", () => {
    render(<OperationsBoard data={withAnnouncement({ status: "FAILED", recipients: 900, seen: 12 })} />);
    expect(screen.getByText("Failed after retries")).toBeTruthy();
    expect(screen.queryByText(/^Seen /)).toBeNull();
  });
});

const campaigns: DashboardCampaigns = {
  asOf: "2026-10-22T09:15:00Z",
  windowDays: 30,
  campaigns: [
    { campaignId: "c1", title: "Launch", categoryCode: "PRODUCT", categoryLabel: "Product", isPriority: true, opensAt: "2026-10-19T00:00:00Z", closesAt: "2026-11-18T00:00:00Z", reposts: 112 },
    { campaignId: "c2", title: "Hiring", categoryCode: "CAREERS", categoryLabel: "Careers", isPriority: false, opensAt: "2026-10-21T00:00:00Z", closesAt: "2026-11-20T00:00:00Z", reposts: 22 },
  ],
  selected: {
    campaignId: "c1",
    title: "Launch",
    categoryCode: "PRODUCT",
    categoryLabel: "Product",
    isPriority: true,
    opensAt: "2026-10-19T00:00:00Z",
    closesAt: "2026-11-18T00:00:00Z",
    reposts: 112,
    shareOfConnected: 0.747,
    first24Hours: 61,
    announcement: { status: "SENT" },
    byDay: [1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, reposts: 10 * day })),
  },
  byCategory: [{ code: "PRODUCT", label: "Product", reposts: 186 }],
};

describe("PostPerformanceBoard", () => {
  const withPeople: DashboardCampaigns = {
    ...campaigns,
    selected: {
      ...campaigns.selected!,
      repostsWithCommentary: 2,
      summary: "AI-native integration.",
      imageUrl: null,
      resourceUrl: "https://www.linkedin.com/feed/update/urn:li:share:1/",
      resourceUrn: "urn:li:share:1",
      people: {
        reposts: [{ employeeId: "e1", displayName: "Ada Lovelace", email: "ada@example.com" }, { employeeId: "e3", displayName: "01900000-0000-7000-8000-000000000030" }],
        withComments: [{ employeeId: "e2", displayName: "Grace Hopper" }],
      },
    },
  };

  it("lists every post with Reposts and With comments columns and selects a post on click", () => {
    const onSelect = vi.fn();
    render(<PostPerformanceBoard data={{ ...campaigns, campaigns: [{ ...campaigns.campaigns[0], repostsWithCommentary: 12 }, campaigns.campaigns[1]] }} onSelect={onSelect} />);
    expect(screen.queryByRole("dialog")).toBeNull();
    const table = screen.getByRole("table", { name: "Reposts per post" });
    expect(within(table).getByRole("columnheader", { name: "Reposts" })).toBeTruthy();
    expect(within(table).getByRole("columnheader", { name: "With comments" })).toBeTruthy();
    const launch = within(table).getByRole("button", { name: /Launch/ }).closest("[role=row]")!;
    expect(within(launch as HTMLElement).getByText("100")).toBeTruthy();
    expect(within(launch as HTMLElement).getByText("12")).toBeTruthy();
    fireEvent.click(within(table).getByRole("button", { name: /Hiring/ }));
    expect(onSelect).toHaveBeenCalledWith("c2");
  });

  it("shows the normal post card with the default image, the numbers box and who reposted, never a bare id", () => {
    const onClose = vi.fn();
    render(<PostPerformanceBoard data={withPeople} onSelect={() => undefined} detailOpen onClose={onClose} />);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Post detail")).toBeTruthy();
    expect(within(dialog).getByText("AI-native integration.")).toBeTruthy();
    expect(dialog.querySelector("[data-testid=default-post-image]")).toBeTruthy();
    expect(within(dialog).getByText("75%")).toBeTruthy();
    expect(within(dialog).getByText("Novera: Sent")).toBeTruthy();
    expect(within(dialog).getByRole("img", { name: /Reposts per day/ })).toBeTruthy();
    // An older API sends only the two name lists: the table still lists them, with no numbers.
    const table = within(dialog).getByRole("table", { name: "People on this post" });
    expect(within(table).getByText("Ada Lovelace")).toBeTruthy();
    expect(within(table).getByText("Unknown employee")).toBeTruthy();
    const grace = within(table).getByText("Grace Hopper").closest("tr") as HTMLElement;
    expect(within(grace).getByLabelText("With comments")).toBeTruthy();
    expect(within(dialog).getByText("3 reposted, 1 with comments")).toBeTruthy();
    for (const c of within(dialog).getAllByRole("button", { name: "Close" })) fireEvent.click(c);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("steps through the listed posts with the arrows", () => {
    const onSelect = vi.fn();
    render(<PostPerformanceBoard data={withPeople} onSelect={onSelect} detailOpen />);
    expect(screen.getByText("1 of 2")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Previous post" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Next post" }));
    expect(onSelect).toHaveBeenCalledWith("c2");
  });

  it("opens the post popup from a link that carries ?campaignId=", () => {
    boardsData.campaigns = campaigns;
    render(
      <MemoryRouter initialEntries={[`/amplify/dashboards/posts?campaignId=${campaigns.selected!.campaignId}`]}>
        <PostPerformancePage />
      </MemoryRouter>,
    );
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("Post detail")).toBeTruthy();
  });

  it("opens no popup without ?campaignId=", () => {
    boardsData.campaigns = campaigns;
    render(
      <MemoryRouter initialEntries={["/amplify/dashboards/posts"]}>
        <PostPerformancePage />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("hands a clicked name to the person popup and closes the post popup", () => {
    const onPerson = vi.fn();
    const { rerender } = render(<PostPerformanceBoard data={withPeople} onSelect={() => undefined} detailOpen onPerson={onPerson} />);
    fireEvent.click(screen.getByRole("button", { name: "Ada Lovelace" }));
    expect(onPerson).toHaveBeenCalledWith(expect.objectContaining({ employeeId: "e1" }));
    rerender(<PostPerformanceBoard data={withPeople} onSelect={() => undefined} detailOpen person={{ employeeId: "e1", displayName: "Ada Lovelace", email: "ada@example.com" }} />);
    expect(screen.queryByText("Post detail")).toBeNull();
    expect(screen.getByText("Ada Lovelace Amplify Details")).toBeTruthy();
    expect(screen.getByText(/Team: Digital Engineering/)).toBeTruthy();
    expect(screen.getByText(/BU: Engineering/)).toBeTruthy();
    expect(within(screen.getByRole("table", { name: "Posts reposted by this person" })).getByText("Launch")).toBeTruthy();
    // Points: this month in the top box, on the post row, and on the category row.
    expect(screen.getByText("Points this month")).toBeTruthy();
    expect(screen.getByText("40")).toBeTruthy();
    const postRow = within(screen.getByRole("table", { name: "Posts reposted by this person" })).getByText("Launch").closest("tr") as HTMLElement;
    expect(within(postRow).getByText("25")).toBeTruthy();
    const categoryRow = within(screen.getByRole("table", { name: "Reposts by category by this person" })).getByText("Product").closest('[role="row"]') as HTMLElement;
    expect(within(categoryRow).getByText("25")).toBeTruthy();
    // Own posts written in Amplify: counted, listed with a LinkedIn link, never a script link.
    expect(screen.getByText("Own posts")).toBeTruthy();
    const own = screen.getByRole("table", { name: "Own posts by this person" });
    expect(within(own).getAllByText("Own post")).toHaveLength(2);
    const links = within(own).getAllByRole("link", { name: "Open on LinkedIn" });
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute("href")).toBe("https://www.linkedin.com/feed/update/urn:li:share:7400000000000000001");
    expect(within(own).getByText("3")).toBeTruthy();
  });

  it("says nobody yet when no one reposted", () => {
    render(<PostPerformanceBoard data={{ ...campaigns, selected: { ...campaigns.selected!, people: { reposts: [], withComments: [] } } }} onSelect={() => undefined} detailOpen />);
    expect(screen.getAllByText("Nobody yet.")).toHaveLength(1);
    expect(screen.queryByRole("table", { name: "People on this post" })).toBeNull();
  });

  const member = (i: number, over: Partial<DashboardCampaignMember> = {}): DashboardCampaignMember => ({
    employeeId: `m${i}`,
    displayName: `Member ${String(i).padStart(2, "0")}`,
    email: `member${i}@example.com`,
    action: "REPOST",
    withComments: false,
    reacted: false,
    commented: false,
    linkedinUrl: null,
    ...over,
  });

  it("groups the columns by where they happened and totals everyone the search leaves", () => {
    const post = (reactions: number) => ({ impressions: 10, membersReached: 5, reactions, comments: 1, reshares: 0, measuredOn: "2026-12-20" });
    const members = [
      member(1, { reacted: true, shareMetrics: post(3) }),
      member(2, { action: "REPOST_COMMENTARY", withComments: true, commented: true, shareMetrics: post(2) }),
      member(3),
    ];
    render(<PostPerformanceBoard data={{ ...withPeople, selected: { ...withPeople.selected!, members } }} onSelect={() => undefined} detailOpen />);
    const table = screen.getByRole("table", { name: "People on this post" });
    expect(within(table).getByText("On the company post")).toBeTruthy();
    expect(within(table).getByText("Their own repost")).toBeTruthy();
    // "With comments" is about the person's own repost, so it sits in that group, after Reacted and Commented.
    const heads = Array.from(table.querySelectorAll("thead tr:last-child th")).map((c) => c.textContent?.trim());
    expect(heads.slice(1, 4)).toEqual([expect.stringContaining("Reacted"), expect.stringContaining("Commented"), expect.stringContaining("With comments")]);
    const total = table.querySelector("tfoot tr") as HTMLElement;
    expect(Array.from(total.querySelectorAll("td")).map((c) => c.textContent)).toEqual(["Total (3)", "1", "1", "1", "5", "2", "0", "10"]);
  });

  it("offers Download CSV of the people only with the export grant", () => {
    const members = [member(1), member(2)];
    const data = { ...withPeople, selected: { ...withPeople.selected!, members } };
    const { unmount } = render(<PostPerformanceBoard data={data} onSelect={() => undefined} detailOpen />);
    expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();
    unmount();
    grants.admin = true;
    try {
      render(<PostPerformanceBoard data={data} onSelect={() => undefined} detailOpen />);
      expect(screen.getByRole("button", { name: "Download CSV" })).toBeTruthy();
    } finally {
      grants.admin = false;
    }
  });

  it("shows each person's comment, reaction and comment on the post, by name, and '–' where LinkedIn counts are missing", () => {
    const members = [
      member(1, { reacted: true, linkedinUrl: "https://www.linkedin.com/feed/update/urn:li:share:9" }),
      member(2, { action: "REPOST_COMMENTARY", withComments: true, commented: true }),
      member(3),
      member(4, { action: null, reacted: true, commented: true }),
    ];
    render(<PostPerformanceBoard data={{ ...withPeople, selected: { ...withPeople.selected!, members } }} onSelect={() => undefined} detailOpen />);
    const table = screen.getByRole("table", { name: "People on this post" });
    const rows = bodyRows(table);
    expect(rows.map((r) => within(r).getAllByRole("cell")[0].textContent)).toEqual(["Member 01", "Member 02", "Member 03", "Member 04Did not repost"]);
    expect(within(rows[0]).getAllByRole("cell")).toHaveLength(8);
    expect(within(rows[0]).getAllByLabelText("Not measured")).toHaveLength(4);
    expect(within(rows[0]).getByLabelText("Reacted")).toBeTruthy();
    expect(within(rows[0]).getByLabelText("Not commented")).toBeTruthy();
    expect((within(rows[0]).getByRole("link", { name: "Member 01's repost on LinkedIn" }) as HTMLAnchorElement).href).toBe("https://www.linkedin.com/feed/update/urn:li:share:9");
    expect(within(rows[1]).getByLabelText("With comments")).toBeTruthy();
    expect(within(rows[1]).getByLabelText("Commented")).toBeTruthy();
    expect(screen.getByText("3 reposted, 1 with comments")).toBeTruthy();
    expect(screen.getByText(/for people who turned on Reach; “–” means not measured/)).toBeTruthy();
    expect(screen.queryByText(/Showing the first 2,000 people/)).toBeNull();

    fireEvent.click(within(table).getByRole("button", { name: "Name" }));
    expect(within(bodyRows(table)[0]).getByText("Member 04")).toBeTruthy();
    fireEvent.click(within(table).getByRole("button", { name: "Reacted" }));
    expect(bodyRows(table).map((r) => within(r).getAllByRole("cell")[0].textContent?.slice(0, 9))).toEqual(["Member 01", "Member 04", "Member 02", "Member 03"]);
  });

  it("shows the LinkedIn counts on each person's repost and sorts by them, unmeasured last", () => {
    const post = (reactions: number, comments: number, reshares: number, membersReached: number) => ({
      impressions: membersReached * 2,
      membersReached,
      reactions,
      comments,
      reshares,
      measuredOn: "2026-12-18",
    });
    const members = [
      member(1, { shareMetrics: post(3, 1, 0, 61) }),
      member(2),
      member(3, { shareMetrics: post(12, 4, 2, 1840) }),
      member(4, { shareMetrics: null }),
    ];
    render(<PostPerformanceBoard data={{ ...withPeople, selected: { ...withPeople.selected!, members } }} onSelect={() => undefined} detailOpen />);
    const table = screen.getByRole("table", { name: "People on this post" });
    const cells = (r: HTMLElement) => within(r).getAllByRole("cell").slice(4).map((c) => c.textContent);
    let rows = bodyRows(table);
    expect(cells(rows[0])).toEqual(["3", "1", "0", "61"]);
    expect(cells(rows[1])).toEqual(["–", "–", "–", "–"]);
    expect(cells(rows[2])).toEqual(["12", "4", "2", "1,840"]);
    expect(cells(rows[3])).toEqual(["–", "–", "–", "–"]);

    fireEvent.click(within(table).getByRole("button", { name: "Likes" }));
    rows = bodyRows(table);
    expect(rows.map((r) => within(r).getAllByRole("cell")[0].textContent)).toEqual(["Member 03", "Member 01", "Member 02", "Member 04"]);
    fireEvent.click(within(table).getByRole("button", { name: "Reach" }));
    rows = bodyRows(table);
    expect(rows.map((r) => within(r).getAllByRole("cell")[0].textContent)).toEqual(["Member 03", "Member 01", "Member 02", "Member 04"]);
    fireEvent.click(within(table).getByRole("button", { name: "Reach" }));
    rows = bodyRows(table);
    // Ascending too: people without a reading stay last.
    expect(rows.map((r) => within(r).getAllByRole("cell")[0].textContent)).toEqual(["Member 01", "Member 03", "Member 02", "Member 04"]);
  });

  it("pages ten at a time and searches by name or email", () => {
    const members = Array.from({ length: 23 }, (_, i) => member(i + 1));
    render(<PostPerformanceBoard data={{ ...withPeople, selected: { ...withPeople.selected!, members } }} onSelect={() => undefined} detailOpen />);
    const table = screen.getByRole("table", { name: "People on this post" });
    expect(bodyRows(table)).toHaveLength(10);
    expect(screen.getByText("1–10 of 23")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /next page/i }));
    expect(within(table).getByText("Member 11")).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: "Search people on this post" }), { target: { value: "member22@" } });
    expect(bodyRows(table)).toHaveLength(1);
    expect(within(table).getByText("Member 22")).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: "Search people on this post" }), { target: { value: "nobody" } });
    expect(within(table).getByText(/No one matches/)).toBeTruthy();
  });

  it("sorts names by locale, so accented names sit with their letter", () => {
    const members = [member(1, { displayName: "Zoe Park" }), member(2, { displayName: "Émile Durand" }), member(3, { displayName: "Adam Cole" })];
    render(<PostPerformanceBoard data={{ ...withPeople, selected: { ...withPeople.selected!, members } }} onSelect={() => undefined} detailOpen />);
    const table = screen.getByRole("table", { name: "People on this post" });
    const names = () => bodyRows(table).map((r) => within(r).getAllByRole("cell")[0].textContent);
    expect(names()).toEqual(["Adam Cole", "Émile Durand", "Zoe Park"]);
  });

  it("links only to LinkedIn repost URLs", () => {
    const members = [
      member(1, { linkedinUrl: "javascript:alert(1)" }),
      member(2, { linkedinUrl: "https://evil.example.com/x" }),
      member(3, { linkedinUrl: "https://www.linkedin.com/feed/update/urn:li:share:3" }),
    ];
    render(<PostPerformanceBoard data={{ ...withPeople, selected: { ...withPeople.selected!, members } }} onSelect={() => undefined} detailOpen />);
    expect(screen.queryByRole("link", { name: "Member 01's repost on LinkedIn" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Member 02's repost on LinkedIn" })).toBeNull();
    expect(screen.getByRole("link", { name: "Member 03's repost on LinkedIn" })).toBeTruthy();
  });

  it("lists a person once when an older API puts them in both repost lists, as a repost with comments", () => {
    const ada = { employeeId: "e1", displayName: "Ada Lovelace", email: "ada@example.com" };
    render(
      <PostPerformanceBoard
        data={{ ...withPeople, selected: { ...withPeople.selected!, members: undefined, people: { reposts: [ada], withComments: [ada] } } }}
        onSelect={() => undefined}
        detailOpen
      />,
    );
    const table = screen.getByRole("table", { name: "People on this post" });
    const rows = bodyRows(table);
    expect(rows).toHaveLength(1);
    expect(within(rows[0]).getByLabelText("With comments")).toBeTruthy();
    expect(screen.getByText("1 reposted, 1 with comments")).toBeTruthy();
  });

  it("says when the API cut the list at 2,000 people", () => {
    render(
      <PostPerformanceBoard data={{ ...withPeople, selected: { ...withPeople.selected!, members: [member(1)], membersTruncated: true } }} onSelect={() => undefined} detailOpen />,
    );
    expect(screen.getByText(/Showing the first 2,000 people/)).toBeTruthy();
  });

  it("gives each category a Reposts and a With comments column", () => {
    render(
      <PostPerformanceBoard
        data={{ ...campaigns, byCategory: [{ code: "PRODUCT", label: "Product", reposts: 45, repostsWithCommentary: 12 }, { code: "EVENT", label: "Event", reposts: 10 }] }}
        onSelect={() => undefined}
      />,
    );
    const table = screen.getByRole("table", { name: "Reposts by category" });
    const product = within(table).getByRole("rowheader", { name: "Product" }).parentElement!;
    expect(within(product).getByText("33")).toBeTruthy();
    expect(within(product).getByText("12")).toBeTruthy();
    const event = within(table).getByRole("rowheader", { name: "Event" }).parentElement!;
    expect(within(event).getByText("10")).toBeTruthy();
    expect(within(event).getByText("0")).toBeTruthy();
  });
});

describe("PersonDetailDialog", () => {
  // My Team lists everyone in the directory team; a member Amplify holds no id for comes with `employeeId: null`.
  // Staging and prod, 6 Nov: clicking one asked for `/dashboards/people/` (gateway 404, shown as a CORS error).
  it.each([null, ""])("shows the directory header and a note, not the board, for a person with no id (%s)", (employeeId) => {
    render(<PersonDetailDialog person={{ employeeId, displayName: "Ada Lovelace", email: "ada@example.com" }} onClose={() => undefined} />);
    expect(screen.getByText("Ada Lovelace Amplify Details")).toBeTruthy();
    expect(screen.getByText(/Team: Digital Engineering/)).toBeTruthy();
    expect(screen.getByText("Amplify has no activity for this person yet.")).toBeTruthy();
    expect(screen.queryByText("Points this month")).toBeNull();
  });

  it("shows the board for a person with an id", () => {
    render(<PersonDetailDialog person={{ employeeId: "e1", displayName: "Ada Lovelace", email: "ada@example.com" }} onClose={() => undefined} />);
    expect(screen.queryByText("Amplify has no activity for this person yet.")).toBeNull();
    expect(screen.getByText("Points this month")).toBeTruthy();
  });
});

describe("Participation", () => {
  const funnel: DashboardParticipation = {
    asOf: "2026-10-22T09:15:00Z",
    funnel: { employees: 830, connected: 150, reposted: 128, active30Days: 104, expired: 4 },
  };
  const board: GroupBoard = {
    period: "ALL",
    by: "TEAM",
    asOf: "2026-10-22T09:15:00Z",
    totals: { headcount: 95, participants: 30, points: 412 },
    entries: [
      { rank: 1, key: "Eng/Digital", name: "Digital Engineering", businessUnit: "Engineering", points: 412, participants: 30, headcount: 95, participationRate: 0.316 },
    ],
    unassigned: { participants: 2, points: 20 },
  };

  it("shows the funnel with expired connections and never-connected employees", () => {
    render(<Funnel data={funnel} />);
    expect(screen.getByText("150 · 18%")).toBeTruthy();
    expect(screen.getByText("128")).toBeTruthy();
    expect(screen.queryByText(/of connected/)).toBeNull();
    expect(screen.getByText(/4 connections have expired\./)).toBeTruthy();
    expect(screen.getByText(/680 employees are not connected/)).toBeTruthy();
  });

  // Staging, 5 Nov: one person reposted and then disconnected, so reposted (3) was above connected (2) and the old
  // board said "150% of connected".
  it("shows more reposters than connections as counts, with no share over 100%", () => {
    render(<Funnel data={{ asOf: funnel.asOf, funnel: { employees: 912, connected: 2, reposted: 3, active30Days: 3, expired: 0 } }} />);
    expect(screen.getByText("2 · <1%")).toBeTruthy();
    expect(screen.getAllByText("3")).toHaveLength(2);
    expect(screen.queryByText(/150%|of connected/)).toBeNull();
    expect(screen.getByText(/910 employees are not connected/)).toBeTruthy();
  });

  it("shows the team leaderboard with no BU pills and no BU column", () => {
    render(<TeamTable board={board} sort="rank" dir="asc" onSort={vi.fn()} />);
    expect(screen.getByText("Team leaderboard")).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Business unit" })).toBeNull();
    expect(screen.queryByRole("columnheader", { name: "BU" })).toBeNull();
    expect(screen.queryByText("Engineering")).toBeNull();
    expect(screen.getByText("Digital Engineering")).toBeTruthy();
    expect(screen.getByText(/2 people with 20 points aren't placed/)).toBeTruthy();
  });

  it("shows a dash, not a shared rank, for a team with no points yet", () => {
    const zero = { ...board, entries: [
      { ...board.entries[0], rank: 1, points: 30 },
      { ...board.entries[0], key: "z", name: "No points yet", rank: 2, points: 0, participants: 0, participationRate: 0 },
    ] };
    render(<TeamTable board={zero} sort="rank" dir="asc" onSort={vi.fn()} />);
    const rows = screen.getAllByRole("row").slice(1);
    expect(within(rows[0]).getAllByRole("cell")[0].textContent).toBe("1");
    expect(within(rows[1]).getAllByRole("cell")[0].textContent).toBe("–");
  });

  it("says <1% for a team with one participant in hundreds, not 0%", () => {
    const tiny = { ...board, entries: [{ ...board.entries[0], points: 45, participants: 1, headcount: 263, participationRate: 1 / 263 }] };
    render(<TeamTable board={tiny} sort="rank" dir="asc" onSort={vi.fn()} />);
    expect(screen.getAllByText("<1%").length).toBeGreaterThan(0);
  });

  it("shows a house leaderboard like the team one, without a BU column", () => {
    const onSort = vi.fn();
    render(<HouseTable board={{ ...board, by: "HOUSE" }} sort="rank" dir="asc" onSort={onSort} />);
    expect(screen.getByText("House leaderboard")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: /House/ })).toBeTruthy();
    expect(screen.queryByRole("columnheader", { name: "BU" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Points/ }));
    expect(onSort).toHaveBeenCalledWith("points");
  });

  it("makes every sortable header a button with aria-sort and an arrow on the active one", () => {
    const onSort = vi.fn();
    render(<TeamTable board={board} sort="points" dir="desc" onSort={onSort} />);
    const points = screen.getByRole("columnheader", { name: /Points/ });
    expect(points.getAttribute("aria-sort")).toBe("descending");
    expect(points.textContent).toContain("↓");
    expect(screen.getByRole("columnheader", { name: /Team/ }).getAttribute("aria-sort")).toBe("none");
    for (const name of ["#", "Team", "Points", "Participants", "Headcount", "Participation"]) {
      fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${name}`) }));
    }
    expect(onSort.mock.calls.map((c) => c[0])).toEqual(["rank", "name", "points", "participants", "headcount", "participation"]);
  });

  it("starts numeric columns largest-first, names A to Z, and toggles the active one", () => {
    expect(nextSort({ sort: "rank", dir: "asc" }, "points")).toEqual({ sort: "points", dir: "desc" });
    expect(nextSort({ sort: "rank", dir: "asc" }, "participation")).toEqual({ sort: "participation", dir: "desc" });
    expect(nextSort({ sort: "points", dir: "desc" }, "name")).toEqual({ sort: "name", dir: "asc" });
    expect(nextSort({ sort: "name", dir: "asc" }, "name")).toEqual({ sort: "name", dir: "desc" });
    expect(nextSort({ sort: "points", dir: "desc" }, "points")).toEqual({ sort: "points", dir: "asc" });
    expect(nextSort({ sort: "points", dir: "desc" }, "rank")).toEqual({ sort: "rank", dir: "asc" });
  });
});

describe("GlanceBoard", () => {
  const glance: DashboardGlance = {
    asOf: "2026-10-22T09:15:00Z",
    month: "2026-10",
    reposts: { thisMonth: 612, previousMonth: 443 },
    monthly: [
      { monthStart: "2026-09-01", reposts: 21 },
      { monthStart: "2026-10-01", reposts: 187 },
    ],
    participants: 128,
    headcount: 830,
    campaignsLive: 6,
    campaignsReachingTarget: { reached: 4, live: 6, thresholdPercent: 25 },
    shareSuccess: { published: 187, attempts: 192 },
    bestCampaign: { campaignId: "c1", title: "Launch", categoryLabel: "Product", isPriority: true, reposts: 112 },
  };

  it("shows medal pills for 1st, 2nd and 3rd, and plain numbers after", () => {
    render(
      <GlanceBoard
        data={glance}
        people={[
          { employeeId: "a", displayName: "A", email: "a@example.com", points: 30, rank: 1 },
          { employeeId: "b", displayName: "B", email: "b@example.com", points: 20, rank: 2 },
          { employeeId: "c", displayName: "C", email: "c@example.com", points: 10, rank: 3 },
        ]}
        teams={[{ rank: 4, key: "k", name: "Fourth", points: 1, participants: 1, headcount: 2, participationRate: 0.5 }]}
      />,
    );
    expect(screen.getByRole("img", { name: "1st place" }).textContent).toBe("1");
    expect(screen.getByRole("img", { name: "2nd place" }).textContent).toBe("2");
    expect(screen.getByRole("img", { name: "3rd place" }).textContent).toBe("3");
    expect(screen.getByRole("img", { name: "1st place" }).querySelector("svg")).not.toBeNull();
    const widths = ["1st place", "2nd place", "3rd place"].map((n) => getComputedStyle(screen.getByRole("img", { name: n })).width);
    expect(new Set(widths).size).toBe(1);
    expect(widths[0]).toBe("36px");
    expect(screen.getByRole("img", { name: "2nd place" }).querySelector("svg")).toBeNull();
    expect(screen.getByText("4")).toBeTruthy();
  });

  it("shows a dash for a team with no points in the top three", () => {
    render(
      <GlanceBoard
        data={glance}
        people={[]}
        teams={[
          { rank: 1, key: "a", name: "Leading", points: 45, participants: 1, headcount: 263, participationRate: 0.004 },
          { rank: 2, key: "b", name: "Not yet", points: 0, participants: 0, headcount: 7, participationRate: 0 },
        ]}
      />,
    );
    expect(screen.getByRole("img", { name: "1st place" })).toBeTruthy();
    expect(screen.queryByRole("img", { name: "2nd place" })).toBeNull();
    expect(screen.getByText("–")).toBeTruthy();
  });

  it("shows the directory name for a person, never the id or the API's fallback", () => {
    render(
      <GlanceBoard
        data={glance}
        people={[{ employeeId: "emp-7f3a", displayName: "Person emp-7f3a", email: "J@WSO2.com", points: 120, rank: 1 }]}
        teams={[]}
        directory={new Map([["j@wso2.com", { name: "Jane Doe", photoUrl: null }]])}
      />,
    );
    expect(screen.getByText("Jane Doe")).toBeTruthy();
    expect(screen.queryByText(/emp-7f3a/)).toBeNull();
  });

  it("shows the month, top people and top teams from the API data", () => {
    render(
      <GlanceBoard
        data={glance}
        people={[{ employeeId: "e1", displayName: "Jane Doe", email: "j@wso2.com", points: 120, rank: 1 }]}
        teams={[{ rank: 1, key: "k", name: "Marketing", points: 366, participants: 22, headcount: 30, participationRate: 0.73 }]}
      />,
    );
    expect(screen.getByText("612")).toBeTruthy();
    expect(screen.getByText(/\+38% on last month/)).toBeTruthy();
    expect(screen.getByText("Jane Doe")).toBeTruthy();
    expect(screen.getByText("Marketing")).toBeTruthy();
    expect(screen.getByText("97%")).toBeTruthy();
  });

  it("says so with no best post, people or teams", () => {
    render(<GlanceBoard data={{ ...glance, bestCampaign: null }} people={[]} teams={[]} />);
    expect(screen.getByText(/No reposts this month yet/)).toBeTruthy();
    expect(screen.getByText(/No points yet/)).toBeTruthy();
    expect(screen.getByText(/No teams to show/)).toBeTruthy();
  });
});

describe("ScorecardBoard", () => {
  const card: DashboardScorecard = {
    asOf: "2026-10-22T09:15:00Z",
    measures: [
      { key: "connected", label: "Employees connected", unit: "PERCENT", value: 18, numerator: 150, denominator: 830, target: 25, comparison: "AT_LEAST", status: "WATCH" },
      { key: "expired", label: "Connections expired", unit: "PERCENT", value: 2.7, numerator: 4, denominator: 150, target: 5, comparison: "AT_MOST", status: "ON_TRACK" },
    ],
  };

  it("renders value, target and the API's status, with no Novera box", () => {
    render(<ScorecardBoard data={card} />);
    expect(screen.getByText("At least 25%")).toBeTruthy();
    expect(screen.getByText("At most 5%")).toBeTruthy();
    expect(screen.getByText("Watch", { selector: "span" })).toBeTruthy();
    expect(screen.getByText("1 on track")).toBeTruthy();
    expect(screen.queryByText(/novera/i)).toBeNull();
  });

  it("gives every measure a progress bar with words, in the status colour's place as well as beside the chip", () => {
    render(<ScorecardBoard data={card} />);
    const bars = screen.getAllByRole("progressbar");
    expect(bars).toHaveLength(2);
    expect(bars[0].getAttribute("aria-valuetext")).toBe("18% of 25% target");
    expect(bars[0].getAttribute("aria-valuemin")).toBe("0");
    expect(bars[0].getAttribute("aria-valuemax")).toBe("100");
    expect(bars[0].getAttribute("aria-valuenow")).toBe("18");
    expect(bars[1].getAttribute("aria-valuetext")).toBe("2.7% against a 5% ceiling");
    expect(screen.getByText("Watch", { selector: "span" })).toBeTruthy();
    expect(screen.getByText("Target 25%")).toBeTruthy();
    expect(screen.getByText("Ceiling 5%")).toBeTruthy();
    expect(screen.getByText("Bar = current value. Line = target (or ceiling for expired).")).toBeTruthy();
  });

  it("says so with no measures", () => {
    render(<ScorecardBoard data={{ ...card, measures: [] }} />);
    expect(screen.getByText(/No measures yet/)).toBeTruthy();
  });
});

describe("Export", () => {
  const thursday = new Date("2026-10-22T20:00:00Z");

  it("turns each pill into a UTC date range ending today", () => {
    expect(exportRange("day", thursday)).toEqual({ from: "2026-10-22", to: "2026-10-22" });
    expect(exportRange("week", thursday)).toEqual({ from: "2026-10-19", to: "2026-10-22" });
    expect(exportRange("month", thursday)).toEqual({ from: "2026-10-01", to: "2026-10-22" });
    expect(exportRange("year", thursday)).toEqual({ from: "2026-01-01", to: "2026-10-22" });
    expect(exportRange("week", new Date("2026-10-18T10:00:00Z")).from).toBe("2026-10-12");
  });

  it("refuses ranges the API would", () => {
    expect(exportRangeProblem("2026-10-01", "2026-10-22")).toBeNull();
    expect(exportRangeProblem("", "2026-10-22")).toBe("Pick both dates.");
    expect(exportRangeProblem("2026-10-22", "2026-10-01")).toMatch(/before/);
    expect(exportRangeProblem("2025-01-01", "2026-10-22")).toMatch(/at most 366/);
  });

  it("downloads the chosen range as a CSV and follows the pill", async () => {
    const created = vi.fn(() => "blob:csv");
    Object.assign(URL, { createObjectURL: created, revokeObjectURL: vi.fn() });
    const onExport = vi.fn().mockResolvedValue(new Blob(["a,b"], { type: "text/csv" }));
    render(<ExportPanel onExport={onExport} now={thursday} />);
    expect((screen.getByLabelText("From") as HTMLInputElement).value).toBe("2026-10-01");
    fireEvent.click(screen.getByRole("button", { name: "Week" }));
    expect((screen.getByLabelText("From") as HTMLInputElement).value).toBe("2026-10-19");
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-10-20" } });
    expect(screen.getByRole("button", { name: "Week" }).getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: "Download CSV" }));
    await waitFor(() => expect(onExport).toHaveBeenCalledWith("2026-10-19", "2026-10-20"));
    await waitFor(() => expect(created).toHaveBeenCalled());
  });

  it("blocks the download for a bad range and reports a failed one", async () => {
    const onExport = vi.fn().mockRejectedValue(new Error("boom"));
    render(<ExportPanel onExport={onExport} now={thursday} />);
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-09-01" } });
    expect((screen.getByRole("button", { name: "Download CSV" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("alert").textContent).toMatch(/before/);
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-10-22" } });
    fireEvent.click(screen.getByRole("button", { name: "Download CSV" }));
    await waitFor(() => expect(showError).toHaveBeenCalledWith("boom"));
  });
});

describe("reach, reactions and comments", () => {
  const reach = (impressions: number) => ({ impressions, membersReached: Math.round(impressions / 3), measuredReposts: 4, approximate: true as const });
  const withReach: DashboardCampaigns = {
    ...campaigns,
    campaigns: [
      { ...campaigns.campaigns[0], reactions: 640, comments: 88, reach: reach(168_000) },
      { ...campaigns.campaigns[1], reactions: 0, comments: 0 },
    ],
    monthTotals: { month: "2026-10", reposts: 613, reactions: 1535, comments: 192, reach: reach(412_000), reachConsenting: 188 },
  };

  it("shows this month's reposts, reactions, comments and reach", () => {
    render(<PostPerformanceBoard data={withReach} onSelect={() => {}} />);
    expect(within(screen.getByRole("region", { name: "Reposts" })).getByText("613")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Reactions" })).getByText("1,535")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Comments" })).getByText("192")).toBeTruthy();
    const tile = screen.getByRole("region", { name: "Reach" });
    expect(within(tile).getByText("412k")).toBeTruthy();
    expect(within(tile).getByText("Impressions on employee reposts")).toBeTruthy();
  });

  it("lists each post's reposts, reactions, comments and reach, approximate with the consenting count", () => {
    const onSelect = vi.fn();
    render(<PostPerformanceBoard data={withReach} onSelect={onSelect} />);
    const table = screen.getByRole("table", { name: "Reactions, comments and reach per post" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows[0].textContent).toBe("Launch11264088168k");
    expect(rows[1].textContent).toBe("Hiring2200—");
    expect(
      screen.getByText("Reach is approximate: it counts only employees who allowed it in My points & Coins (188 this month)."),
    ).toBeTruthy();
    fireEvent.click(within(rows[1]).getByRole("button", { name: "Hiring" }));
    expect(onSelect).toHaveBeenCalledWith("c2");
  });

  it("adds LinkedIn's counts on employees' own posts when the API sends them, labelled approximate", () => {
    const counted = { ...reach(168_000), reactions: 310, comments: 41, reshares: 9 };
    const withCounts: DashboardCampaigns = {
      ...withReach,
      campaigns: [{ ...withReach.campaigns[0], reach: counted }, withReach.campaigns[1]],
      monthTotals: { ...withReach.monthTotals!, reach: { ...reach(412_000), reactions: 1200, comments: 150, reshares: 30 } },
    };
    render(<PostPerformanceBoard data={withCounts} onSelect={() => {}} />);
    const tile = screen.getByRole("region", { name: "On employees' posts" });
    expect(within(tile).getByText("1,200 reactions")).toBeTruthy();
    expect(within(tile).getByText(/150 comments · 30 reshares on employees' LinkedIn posts \(approx\., Reach-connected only\)/)).toBeTruthy();
    const table = screen.getByRole("table", { name: "Reactions, comments and reach per post" });
    const rows = within(table).getAllByRole("row");
    expect(within(rows[0]).getByText("Reshares of reposts")).toBeTruthy();
    expect(rows[1].textContent).toBe("Launch11264088168k310419");
    expect(rows[2].textContent).toBe("Hiring2200————");
  });

  it("keeps the older layout when the API sends no counts on employees' posts", () => {
    render(<PostPerformanceBoard data={withReach} onSelect={() => {}} />);
    expect(screen.queryByRole("region", { name: "On employees' posts" })).toBeNull();
    expect(screen.queryByText("Reshares of reposts")).toBeNull();
  });

  it("leaves the tiles and the table out while the amplifyPhase3 preview flag is off, whatever the API sends", () => {
    flag.phase3 = false;
    try {
      render(<PostPerformanceBoard data={withReach} onSelect={() => {}} />);
      expect(screen.queryByRole("region", { name: "Reach" })).toBeNull();
      expect(screen.queryByRole("region", { name: "Reactions" })).toBeNull();
      expect(screen.queryByRole("table", { name: "Reactions, comments and reach per post" })).toBeNull();
    } finally {
      flag.phase3 = true;
    }
  });

  it("leaves the tiles and the table out while the API sends none of it", () => {
    render(<PostPerformanceBoard data={campaigns} onSelect={() => {}} />);
    expect(screen.queryByRole("region", { name: "Reach" })).toBeNull();
    expect(screen.queryByRole("table", { name: "Reactions, comments and reach per post" })).toBeNull();
  });

  it("shows participation by location, with the group size note", () => {
    const data: DashboardParticipation = {
      asOf: "2026-10-22T09:15:00Z",
      funnel: { employees: 830, connected: 150, reposted: 128, active30Days: 104, expired: 4 },
      minGroupSize: 5,
      reachConsenting: 40,
      byLocation: [
        { location: "Colombo", size: 540, connected: 400, reposted: 356, active30Days: 300, pointsThisMonth: 900, reach: { membersReached: 1000, approximate: true } },
        { location: "Other", size: 12, connected: 4, reposted: 0, active30Days: 0, pointsThisMonth: 0, reach: { membersReached: 0, approximate: true } },
      ],
    };
    render(<LocationTable data={data} />);
    const rows = within(screen.getByRole("table", { name: "Participation by location" })).getAllByRole("row");
    expect(rows.map((r) => r.textContent)).toEqual([
      "LocationHeadcountParticipantsParticipation",
      "Colombo54035666%",
      "Other1200%",
    ]);
    expect(screen.getByText(/Locations under 5 people are grouped into Other\./)).toBeTruthy();
  });

  it("leaves the location board out without locations", () => {
    const { container } = render(
      <LocationTable data={{ asOf: "x", funnel: { connected: 1, reposted: 1, active30Days: 1, expired: 0 } }} />,
    );
    expect(container.textContent).toBe("");
  });
});

describe("InfluenceBoard", () => {
  const board: DashboardInfluence = {
    days: 30,
    asOf: "2026-12-15T06:00:00Z",
    newUsers: 48,
    answered: 36,
    skipped: 4,
    namedColleague: 21,
    channels: [
      { channel: "COLLEAGUE", count: 21, pct: 58.3 },
      { channel: "NOVERA", count: 11, pct: 30.6 },
      { channel: "MANAGER", count: 3, pct: 8.3 },
      { channel: "OTHER", count: 1, pct: 2.8 },
    ],
    influencers: [{ employeeId: "e-jordan", displayName: "Jordan Lee", team: "Marketing", namedBy: 6, shares: 11 }],
  };

  it("shows the totals, every channel with its count, and who was named", () => {
    render(<InfluenceBoard data={board} />);
    expect(screen.getByRole("region", { name: "New Amplify users" }).textContent).toContain("48");
    expect(screen.getByRole("region", { name: "Answered the question" }).textContent).toContain("4 skipped");
    expect(screen.getByRole("img", { name: "A colleague: 21 of 36" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Novera notification: 11 of 36" })).toBeTruthy();
    const row = screen.getByRole("row", { name: /Jordan Lee/ });
    expect(within(row).getByText("Marketing")).toBeTruthy();
    expect(within(row).getByText("6")).toBeTruthy();
    expect(within(row).getByText("11")).toBeTruthy();
  });

  it("says so when nobody has answered yet", () => {
    render(<InfluenceBoard data={{ ...board, answered: 0, skipped: 0, namedColleague: 0, influencers: [] }} />);
    expect(screen.getByText("No answers in this period yet.")).toBeTruthy();
    expect(screen.getByText("Nobody has been named in this period yet.")).toBeTruthy();
  });
});
