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
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { HttpError } from "@api/http";
import type { CoinWallet, ExternalShare, LedgerEntry } from "../api/amplifyTypes";

const h = vi.hoisted(() => ({
  heldPoints: 0,
  monthly: null as Record<string, unknown> | null,
  monthPoints: [] as { month: string; points: number; actions: number }[],
  convertedPoints: undefined as number | undefined,
  myId: "e-1" as string | undefined,
  activityIds: [] as unknown[],
  activity: {
    data: undefined as { pages: { items: unknown[] }[] } | undefined,
    isPending: false,
    isError: false,
    isFetching: false,
    error: null as unknown,
    hasNextPage: false,
    isFetchingNextPage: false,
    isFetchNextPageError: false,
    fetchNextPage: vi.fn(),
    refetch: vi.fn(),
  },
  claims: { data: [] as unknown[] | undefined, isError: false, error: null as unknown, refetch: vi.fn() },
  walletsEnabled: false,
  wallet: null as CoinWallet | null,
  capture: { mutate: vi.fn(), isSuccess: false, isError: false, error: null as unknown },
}));

vi.mock("../api/useAmplifyData", () => ({
  isAmplifyBackendConfigured: () => true,
  useAmplifyMe: () => ({
    data: h.myId ? { employee: { employeeId: h.myId } } : undefined,
    isPending: !h.myId,
    isError: false,
  }),
  useMyActivity: (id: unknown) => {
    h.activityIds.push(id);
    return h.activity;
  },
  useMyExternalShares: () => h.claims,
  useMyPoints: () => ({
    data: {
      period: "ALL",
      standing: { employeeId: "e-1", points: 1240, rank: 12, inTopN: false },
      coins: {
        walletsEnabled: h.walletsEnabled,
        blockPoints: 100,
        blockCoins: 10,
        schedule: "WEEKLY",
        heldPoints: h.heldPoints,
        carryPoints: 40,
        pointsTowardNext: 40,
        coinsReceived: 120,
        wallet: h.wallet,
        ...(h.convertedPoints === undefined ? {} : { convertedPoints: h.convertedPoints }),
        ...(h.monthly ?? {}),
      },
      monthly: h.monthPoints,
    },
  }),
}));
vi.mock("../components/ReachPanels", () => ({ ReachCard: () => <div>reach card</div>, ReachConnectionRow: () => <div>reach row</div> }));
vi.mock("../api/useAmplifyMutations", () => ({ useCaptureCoinsWallet: () => h.capture }));
vi.mock("../components/MyOwnPostsPanel", () => ({ default: () => <div>your posts</div> }));
vi.mock("../components/AmplifyShell", () => ({
  default: ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) => (
    <div>
      <h1>{title}</h1>
      {action}
      {children}
    </div>
  ),
  AmplifyPanel: ({ title, children }: { title: string; children: ReactNode }) => (
    <section aria-label={title}>{children}</section>
  ),
}));

import MyPointsPage from "./MyPointsPage";

const row = (reference: string, points: number, extra: Partial<LedgerEntry> = {}): LedgerEntry => ({
  reference,
  employeeId: "e-1",
  sourceType: "ENGAGEMENT",
  action: "REPOST",
  points,
  createdAt: "2026-11-20T10:00:00Z",
  settlement: "HELD",
  reversedBy: null,
  ...extra,
});

const claim = (id: string, status: ExternalShare["status"], extra: Partial<ExternalShare> = {}): ExternalShare => ({
  id,
  employeeId: "e-1",
  action: "OWN_POST",
  evidenceUrl: `https://www.linkedin.com/feed/update/urn:li:activity:${id}/`,
  evidenceHost: "www.linkedin.com",
  evidenceProvider: "linkedin",
  status,
  createdAt: "2026-11-22T10:00:00Z",
  version: 1,
  ...extra,
});

const history = [
  row("REV-1", -2, { sourceType: "REVERSAL", action: null, reason: "No longer on LinkedIn", reversesReference: "ENG-3" }),
  row("ADJ-1", 30, { sourceType: "ADJUSTMENT", action: null, reason: "Event bonus", settlement: "PAID" }),
  row("OWN-1", 10, { sourceType: "EXTERNAL_SHARE", action: "OWN_POST", settlement: "ACTION_REQUIRED" }),
  row("ENG-3", 2, { campaignTitle: "Integrator launch", reversedBy: "REV-1" }),
  row("ENG-2", 1, { action: "REACTION", campaignTitle: "Integrator launch" }),
  row("ENG-1", 5, { action: "REPOST_COMMENTARY", campaignTitle: "Choreo GA", settlement: "PAID" }),
];

beforeEach(() => {
  h.convertedPoints = undefined;
  h.monthly = null;
  h.monthPoints = [];
  h.myId = "e-1";
  h.activityIds.length = 0;
  h.activity = {
    ...h.activity,
    data: { pages: [{ items: history }] },
    isPending: false,
    isError: false,
    error: null,
    hasNextPage: false,
    isFetchingNextPage: false,
    isFetchNextPageError: false,
    fetchNextPage: vi.fn(),
    refetch: vi.fn(),
  };
  h.claims = { data: [claim("x-1", "PENDING"), claim("x-2", "APPROVED")], isError: false, error: null, refetch: vi.fn() };
  h.walletsEnabled = false;
  h.wallet = null;
  h.capture = { mutate: vi.fn(), isSuccess: false, isError: false, error: null };
});

const problem = (status: number, code: string) =>
  new HttpError("/me/coins/wallet", status, JSON.stringify({ status, code }));

const table = () => screen.getByRole("table", { name: "Your activity" });
const items = () =>
  within(table())
    .getAllByRole("row")
    .slice(1)
    .filter((r) => !r.hasAttribute("data-month-line"));
const monthLines = () =>
  within(table())
    .getAllByRole("row")
    .filter((r) => r.hasAttribute("data-month-line"))
    .map((r) => r.textContent);
const chip = (name: string) => screen.getByRole("button", { name });

describe("the top of My points & Coins", () => {
  it("counts only paid points as converted when the API sends them, not points waiting for the PO team", () => {
    h.convertedPoints = 1195;
    render(<MyPointsPage />);
    const band = screen.getByRole("region", { name: "Your Coins" });
    expect(band.textContent).toContain("All-time points1,240");
    expect(band.textContent).toContain("Converted to Coins1,195");
  });

  it("shows Coins received, progress to the next Coins with the rule, and the all-time numbers", () => {
    render(<MyPointsPage />);
    expect(screen.getByRole("heading", { name: "My points & Coins" })).toBeTruthy();
    const band = screen.getByRole("region", { name: "Your Coins" });
    expect(band.textContent).toContain("120 Coins");
    expect(band.textContent).toContain("40 of 100 points toward your next 10 Coins");
    expect(band.textContent).toContain("Every 100 points becomes 10 Coins, automatically.");
    expect(band.textContent).toContain("All-time points1,240");
    expect(band.textContent).toContain("Converted to Coins1,200");
    // No conversion runs while wallets are off, so no date is promised.
    expect(band.textContent).not.toContain("Next conversion");
    expect(within(band).getByRole("progressbar").getAttribute("aria-valuenow")).toBe("40");
  });

  it("shows this month against the target under the monthly rule, with when it converts", () => {
    h.walletsEnabled = true;
    h.monthly = { rule: "MONTHLY_THRESHOLD", thresholdPoints: 100, monthPoints: 60, pointsToThreshold: 40, conversionDay: 5, nextConversionOn: "2027-01-05", expiredPoints: 25 };
    try {
      render(<MyPointsPage />);
      const band = screen.getByRole("region", { name: "Your Coins" });
      expect(band.textContent).toContain("60 of 100 points this month");
      expect(band.textContent).toContain("40 more this month and all of this month's points become Coins.");
      expect(band.textContent).toContain("Points don't carry over to the next month.");
      expect(band.textContent).not.toContain("toward your next");
      expect(band.textContent).toContain("Next conversionJan 5");
      expect(band.textContent).toContain("Not converted (closed months)25");
      expect(within(band).getByRole("progressbar").getAttribute("aria-valuenow")).toBe("60");
    } finally {
      h.walletsEnabled = false;
    }
  });

  it("says the month reached its target and what it makes so far", () => {
    h.monthly = { rule: "MONTHLY_THRESHOLD", thresholdPoints: 100, monthPoints: 150, pointsToThreshold: 0, conversionDay: 5, nextConversionOn: "2027-01-05", expiredPoints: 0 };
    render(<MyPointsPage />);
    const band = screen.getByRole("region", { name: "Your Coins" });
    expect(band.textContent).toContain("15 Coins so far this month");
    expect(band.textContent).toContain("You've reached this month's target");
    expect(band.textContent).not.toContain("Not converted (closed months)");
  });

  it("shows the next conversion date once wallets are on", () => {
    h.walletsEnabled = true;
    try {
      render(<MyPointsPage />);
      expect(screen.getByRole("region", { name: "Your Coins" }).textContent).toContain("Next conversion");
    } finally {
      h.walletsEnabled = false;
    }
  });

  it("says Coins aren't sent yet while wallets are off", () => {
    render(<MyPointsPage />);
    expect(screen.getByText("Coins aren't being sent yet; your points keep counting toward them.")).toBeTruthy();
  });

  it("says where the Coins went once wallets are on", () => {
    h.walletsEnabled = true;
    render(<MyPointsPage />);
    expect(screen.queryByText(/Coins aren't being sent yet/)).toBeNull();
    expect(screen.getByText("Sent to your WSO2 Coins wallet")).toBeTruthy();
  });

  it("checks the caller's wallet once when the page opens, not on every render", () => {
    const { rerender } = render(<MyPointsPage />);
    rerender(<MyPointsPage />);
    fireEvent.click(chip("Reposts"));
    expect(h.capture.mutate).toHaveBeenCalledTimes(1);
  });

  it("shows the band while the wallet check runs, with no wallet line yet", () => {
    render(<MyPointsPage />);
    const band = screen.getByRole("region", { name: "Your Coins" });
    expect(band.textContent).toContain("120 Coins");
    expect(band.textContent).not.toMatch(/wallet 0x|Set up your WSO2 Coins wallet|couldn't be checked/);
  });

  it("names the wallet the Coins go to, masked", () => {
    h.walletsEnabled = true;
    h.wallet = { walletAddress: "0x12ab…9f3c", capturedAt: "2026-11-26T08:00:00Z" };
    h.capture = { ...h.capture, isSuccess: true };
    render(<MyPointsPage />);
    expect(screen.getByText("Sent to your WSO2 Coins wallet")).toBeTruthy();
    expect(screen.getByText("Coins go to wallet 0x12ab…9f3c")).toBeTruthy();
  });

  it("guides the caller to set up a WSO2 Coins wallet when they have none", () => {
    h.capture = { ...h.capture, isError: true, error: problem(404, "NO_WALLET") };
    render(<MyPointsPage />);
    expect(screen.getByText("Set up your WSO2 Coins wallet to receive Coins. Your points keep counting.")).toBeTruthy();
  });

  it("shows a neutral note when the Coins service can't be asked and no wallet is on record", () => {
    h.capture = { ...h.capture, isError: true, error: problem(503, "COINS_UNAVAILABLE") };
    render(<MyPointsPage />);
    expect(
      screen.getByText("Your WSO2 Coins wallet couldn't be checked just now. Your points keep counting."),
    ).toBeTruthy();
  });

  it("keeps the wallet on record when the Coins service can't be asked", () => {
    h.wallet = { walletAddress: "0x12ab…9f3c", capturedAt: "2026-11-20T08:00:00Z" };
    h.capture = { ...h.capture, isError: true, error: problem(503, "COINS_UNAVAILABLE") };
    render(<MyPointsPage />);
    expect(screen.getByText("Coins go to wallet 0x12ab…9f3c")).toBeTruthy();
    expect(screen.queryByText(/couldn't be checked/)).toBeNull();
  });

  it("lists the posts written in Amplify, with no Write a post button (writing starts on Celebrate)", () => {
    render(<MyPointsPage />);
    expect(screen.getByText("your posts")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Write a post" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Continue draft" })).toBeNull();
  });
});

describe("Coins conversions in the activity", () => {
  const conversion = (reference: string, createdAt: string, points: number, coins: number, conversionStatus = "SENT") => ({
    kind: "COIN_CONVERSION",
    reference,
    employeeId: "e-1",
    points,
    coins,
    createdAt,
    conversionStatus,
    transferReference: conversionStatus === "SENT" ? `TX-${reference}` : null,
  });

  beforeEach(() => {
    h.claims = { ...h.claims, data: [] };
    h.activity = {
      ...h.activity,
      data: {
        pages: [
          {
            items: [
              row("ENG-9", 5, { createdAt: "2026-11-21T10:00:00Z", campaignTitle: "KubeCon" }),
              conversion("CNV-2", "2026-11-01T02:00:00Z", 800, 80),
              row("ENG-8", 2, { createdAt: "2026-10-20T10:00:00Z", settlement: "PAID", coinReference: "CNV-2" }),
              conversion("CNV-1", "2026-10-01T02:00:00Z", 400, 40, "IN_PROGRESS"),
            ],
          },
        ],
      },
    };
  });

  it("shows a conversion as Converted to Coins, points to Coins, the points taken and a Coins sent pill", () => {
    render(<MyPointsPage />);
    const rows = items();
    expect(rows).toHaveLength(4);
    expect(rows[1].textContent).toContain("Nov 1");
    expect(rows[1].textContent).toContain("Converted to Coins");
    expect(rows[1].textContent).toContain("800 points → 80 Coins");
    expect(rows[1].textContent).toContain("—");
    expect(rows[1].textContent).toContain("−800");
    expect(rows[1].textContent).toContain("80 Coins sent");
  });

  it("shows a conversion still being sent with a neutral pill", () => {
    render(<MyPointsPage />);
    expect(items()[3].textContent).toContain("Sending 40 Coins");
    expect(items()[3].textContent).not.toContain("40 Coins sent");
  });

  it("lists the conversions and the paid activity under Coins", () => {
    render(<MyPointsPage />);
    fireEvent.click(chip("Coins"));
    expect(items().map((r) => r.textContent)).toEqual([
      expect.stringContaining("80 Coins sent"),
      expect.stringContaining("Oct 20"),
      expect.stringContaining("Sending 40 Coins"),
    ]);
    // The paid row itself carries no "Coins sent": the conversion row does.
    expect(items()[1].textContent).not.toContain("Coins sent");
    fireEvent.click(chip("Reposts"));
    expect(items()).toHaveLength(2);
  });
});

describe("the activity list", () => {
  it("reads the caller's own history by their employee id", () => {
    render(<MyPointsPage />);
    expect(h.activityIds.at(-1)).toBe("e-1");
  });

  it("lists own posts waiting for review by date, with no points yet", () => {
    render(<MyPointsPage />);
    const first = items()[0];
    expect(first.textContent).toContain("Own post submitted");
    expect(first.textContent).toContain("Waiting for review");
    expect(first.textContent).toContain("—");
    expect(within(first).getByRole("link", { name: /Open on LinkedIn/ })).toBeTruthy();
    // Only the waiting claim; the approved one shows as its points row.
    expect(items()).toHaveLength(history.length + 1);
  });

  it("keeps the loaded activity when the next page fails, with a retry for that page", () => {
    h.activity = { ...h.activity, hasNextPage: true, isError: true, isFetchNextPageError: true, error: new Error("boom") };
    render(<MyPointsPage />);
    expect(items()).toHaveLength(history.length + 1);
    expect(screen.getByText(/Couldn't load more activity\./)).toBeTruthy();
    expect(screen.queryByText(/Couldn't load your activity/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Show more activity" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(h.activity.fetchNextPage).toHaveBeenCalled();
  });

  it("links an own post written in Amplify as Your post, and never a non-LinkedIn link", () => {
    h.claims = { ...h.claims, data: [] };
    h.activity = {
      ...h.activity,
      data: {
        pages: [
          {
            items: [
              row("OWN-2", 10, { sourceType: "ENGAGEMENT", action: "OWN_POST", ownPostUrl: "https://www.linkedin.com/feed/update/urn:li:share:7400000000000000001" }),
              row("OWN-3", 10, { sourceType: "ENGAGEMENT", action: "OWN_POST", ownPostUrl: "javascript:alert(1)" }),
            ],
          },
        ],
      },
    };
    render(<MyPointsPage />);
    const [linked, unsafe] = items();
    const link = within(linked).getByRole("link", { name: "Your post" });
    expect(link.getAttribute("href")).toBe("https://www.linkedin.com/feed/update/urn:li:share:7400000000000000001");
    expect(within(unsafe).queryByRole("link", { name: "Your post" })).toBeNull();
    expect(unsafe.textContent).toContain("Your post");
    expect(unsafe.textContent).not.toContain("—");
  });

  it("shows LinkedIn's counts on the employee's own post when the row has them, and nothing when it hasn't", () => {
    h.claims = { ...h.claims, data: [] };
    const post = { impressions: 840, membersReached: 600, reactions: 12, comments: 1, reshares: 2, measuredOn: "2026-12-18" };
    h.activity = {
      ...h.activity,
      data: {
        pages: [
          {
            items: [
              row("OWN-4", 10, { sourceType: "ENGAGEMENT", action: "OWN_POST", shareMetrics: post }),
              row("RP-5", 5, { sourceType: "ENGAGEMENT", action: "REPOST", shareMetrics: null }),
              row("RP-6", 5, { sourceType: "ENGAGEMENT", action: "REPOST" }),
            ],
          },
        ],
      },
    };
    render(<MyPointsPage />);
    const [measured, nullPost, older] = items();
    expect(within(measured).getByText("12 reactions · 1 comment · 2 reshares · 840 views, as of Dec 18")).toBeTruthy();
    expect(nullPost.textContent).not.toContain("reactions");
    expect(older.textContent).not.toContain("views");
  });

  it("lists a declined own post with the reason", () => {
    h.claims = {
      ...h.claims,
      data: [claim("x-3", "REJECTED", { decisionReason: "Not about Choreo Labs", note: "Weekend hike" })],
    };
    render(<MyPointsPage />);
    const first = items()[0];
    expect(first.textContent).toContain("Own post declined");
    expect(first.textContent).toContain("Not about Choreo Labs");
    expect(first.textContent).toContain("Weekend hike");
    expect(first.textContent).toContain("Declined");
  });

  it("shows a removed activity as removed after review, never its reason code or note", () => {
    h.activity = {
      ...h.activity,
      data: {
        pages: [
          {
            items: [
              row("REV-9", -2, {
                sourceType: "REVERSAL",
                action: "REPOST",
                reason: "Looks automated",
                removalReason: "SPAM",
                reversesReference: "ENG-9",
              }),
            ],
          },
        ],
      },
    };
    render(<MyPointsPage />);
    const rows = items().slice(1);
    expect(rows[0].textContent).toContain("Removed after review by the PO team");
    expect(rows[0].textContent).not.toContain("Looks automated");
    expect(rows[0].textContent).not.toContain("SPAM");
  });

  it("labels the one-time catch-up's earlier points, converted or under the target", () => {
    h.activity = {
      ...h.activity,
      data: {
        pages: [
          {
            items: [
              row("AMP-1", 80, { settlement: "PAID", earlierPoints: true, createdAt: "2026-06-10T10:00:00Z" }),
              row("AMP-2", 40, { settlement: "EXPIRED", earlierPoints: true, createdAt: "2026-05-10T10:00:00Z" }),
              row("AMP-3", 20, { settlement: "EXPIRED", createdAt: "2026-04-10T10:00:00Z" }),
            ],
          },
        ],
      },
    };
    render(<MyPointsPage />);
    const rows = items().slice(1);
    // Converted earlier points carry no status: the catch-up's conversion row shows the Coins.
    expect(rows[0].textContent).not.toContain("Converted: earlier points");
    expect(rows[1].textContent).toContain("Not converted: earlier points under the target");
    expect(rows[2].textContent).toContain("Not converted: month closed");
  });

  it("shows the date, what happened, the post, the signed points and the status of each row", () => {
    render(<MyPointsPage />);
    expect(within(table()).getAllByRole("columnheader").map((c) => c.textContent)).toEqual([
      "Date",
      "Activity",
      "Post",
      "Points",
      "Status",
    ]);
    const rows = items().slice(1);
    expect(rows[0].textContent).toContain("Nov 20");
    expect(rows[0].textContent).toContain("Points reversed");
    expect(rows[0].textContent).toContain("No longer on LinkedIn");
    expect(rows[0].textContent).toContain("−2");
    expect(rows[0].textContent).toContain("Reversed");
    expect(rows[1].textContent).toContain("Corrected by the PO team");
    expect(rows[1].textContent).toContain("Event bonus");
    expect(rows[1].textContent).toContain("+30");
    expect(rows[1].textContent).toContain("Corrected");
    expect(rows[2].textContent).toContain("Own post approved");
    expect(rows[2].textContent).toContain("Waiting for the PO team");
    expect(rows[3].textContent).toContain("Integrator launch");
    expect(rows[3].textContent).toContain("Reversed");
    expect(rows[4].textContent).toContain("Reacted on LinkedIn");
    expect(rows[4].textContent).not.toContain("Counts toward next Coins");
    expect(rows[5].textContent).toContain("Reposted with your thoughts");
    expect(rows[5].textContent).toContain("Choreo GA");
    expect(rows[5].textContent).toContain("+5");
    expect(rows[5].textContent).not.toContain("Coins sent");
    expect(screen.getByText(/Something look wrong\? Ask the PO team/)).toBeTruthy();
  });

  it("filters by kind with the chips", () => {
    render(<MyPointsPage />);
    expect(chip("All").getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(chip("Reposts"));
    expect(items().map((i) => i.textContent)).toEqual([
      expect.stringContaining("Reversed"),
      expect.stringContaining("Reposted with your thoughts"),
    ]);

    fireEvent.click(chip("Reactions & comments"));
    expect(items()).toHaveLength(1);
    expect(items()[0].textContent).toContain("Reacted on LinkedIn");

    fireEvent.click(chip("Own posts"));
    expect(items().map((i) => i.textContent)).toEqual([
      expect.stringContaining("Own post submitted"),
      expect.stringContaining("Own post approved"),
    ]);

    fireEvent.click(chip("Coins"));
    expect(items().map((i) => i.textContent)).toEqual([
      expect.stringContaining("Corrected by the PO team"),
      expect.stringContaining("Reposted with your thoughts"),
    ]);
  });

  it("says when a filter has nothing in the activity shown so far, and still offers more", () => {
    h.activity = { ...h.activity, data: { pages: [{ items: [row("ENG-1", 2)] }] }, hasNextPage: true };
    h.claims = { ...h.claims, data: [] };
    render(<MyPointsPage />);
    fireEvent.click(chip("Coins"));
    expect(screen.getByText("Nothing of this kind in the activity shown so far.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Show more activity" })).toBeTruthy();
  });

  it("loads the next page with Show more activity", () => {
    h.activity = { ...h.activity, hasNextPage: true };
    render(<MyPointsPage />);
    fireEvent.click(screen.getByRole("button", { name: "Show more activity" }));
    expect(h.activity.fetchNextPage).toHaveBeenCalled();
  });

  it("has no Show more once the whole history is shown", () => {
    render(<MyPointsPage />);
    expect(screen.queryByRole("button", { name: "Show more activity" })).toBeNull();
  });

  it("invites a first amplify when there are no points yet", () => {
    h.activity = { ...h.activity, data: { pages: [{ items: [] }] } };
    h.claims = { ...h.claims, data: [] };
    render(<MyPointsPage />);
    expect(screen.getByText(/No points yet/)).toBeTruthy();
  });

  it("offers a retry when the history fails, and keeps the rest of the page", () => {
    h.activity = { ...h.activity, data: undefined, isError: true, error: new Error("down") };
    render(<MyPointsPage />);
    expect(screen.getByText(/Couldn't load your activity/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(h.activity.refetch).toHaveBeenCalled();
    expect(screen.getByRole("region", { name: "Your Coins" })).toBeTruthy();
  });

  it("still lists the history when the waiting claims fail to load", () => {
    h.claims = { ...h.claims, data: undefined, isError: true, error: new Error("down") };
    render(<MyPointsPage />);
    expect(screen.getByText(/Couldn't load the own posts you sent for review/)).toBeTruthy();
    expect(items()).toHaveLength(history.length);
  });

  it("shows the Coins ready for the next conversion when the points fill whole blocks", () => {
    h.heldPoints = 160;
    render(<MyPointsPage />);
    expect(screen.getByText(/^20 Coins ready/)).toBeTruthy();
    expect(screen.getByText(/40 of 100 points toward more/)).toBeTruthy();
    h.heldPoints = 0;
  });
});

describe("month lines in the activity", () => {
  const monthlyRule = { rule: "MONTHLY_THRESHOLD", thresholdPoints: 100, monthPoints: 60, pointsToThreshold: 40, conversionDay: 5, nextConversionOn: "2027-01-05", expiredPoints: 0 };

  it("puts a line above each month: points, and under the block rule nothing about a target", () => {
    h.monthPoints = [{ month: "2026-11", points: 46, actions: 6 }];
    render(<MyPointsPage />);
    expect(monthLines()).toEqual([expect.stringMatching(/^November( 2026)? · 46 points$/)]);
    expect(within(table()).getAllByRole("row")[1].hasAttribute("data-month-line")).toBe(true);
  });

  it("says a closed month under the target didn't convert and doesn't carry over", () => {
    h.monthly = monthlyRule;
    h.monthPoints = [{ month: "2026-10", points: 60, actions: 4 }];
    h.activity = {
      ...h.activity,
      data: { pages: [{ items: [row("AMP-1", 60, { createdAt: "2026-10-10T10:00:00Z", settlement: "EXPIRED", coinReference: "EXP-2026-10" })] }] },
    };
    h.claims = { ...h.claims, data: [] };
    render(<MyPointsPage />);
    expect(monthLines()).toEqual([
      expect.stringMatching(/October( 2026)? · 60 points · not converted \(under the monthly target\); points don't carry over/),
    ]);
  });

  it("moves the current month's line on at the UTC month boundary without new data", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    try {
      vi.setSystemTime(new Date("2026-12-31T23:59:00Z"));
      h.monthly = monthlyRule;
      h.monthPoints = [{ month: "2026-12", points: 60, actions: 4 }];
      h.activity = { ...h.activity, data: { pages: [{ items: [row("AMP-1", 60, { createdAt: "2026-12-10T10:00:00Z" })] }] } };
      h.claims = { ...h.claims, data: [] };
      render(<MyPointsPage />);
      expect(monthLines()[0]).toMatch(/^December( 2026)? · 60 of 100 so far/);
      act(() => {
        vi.advanceTimersByTime(2 * 60 * 1000);
      });
      // January now: December is a closed month, no longer "so far".
      expect(monthLines()[0]).toMatch(/^December 2026 · 60 points/);
      expect(monthLines()[0]).not.toContain("so far");
    } finally {
      vi.useRealTimers();
    }
  });

  it("gives a closed month without loaded settled rows its points only while more history can load", () => {
    h.monthly = monthlyRule;
    h.monthPoints = [{ month: "2026-11", points: 150, actions: 2 }];
    h.activity = {
      ...h.activity,
      hasNextPage: true,
      data: { pages: [{ items: [row("AMP-1", 150, { createdAt: "2026-11-30T10:00:00Z" })] }] },
    };
    h.claims = { ...h.claims, data: [] };
    render(<MyPointsPage />);
    expect(monthLines()[0]).toMatch(/^November( 2026)? · 150 points$/);
  });

  it("says a converted month became the conversion's Coins", () => {
    h.monthly = monthlyRule;
    h.monthPoints = [{ month: "2026-11", points: 150, actions: 30 }];
    h.activity = {
      ...h.activity,
      data: {
        pages: [
          {
            items: [
              { kind: "COIN_CONVERSION", reference: "CNV-N", employeeId: "e-1", points: 150, coins: 15, createdAt: "2026-12-05T02:00:00Z", conversionStatus: "SENT" },
              row("AMP-1", 100, { createdAt: "2026-11-10T10:00:00Z", settlement: "PAID", coinReference: "CNV-N" }),
              row("AMP-2", 50, { createdAt: "2026-11-12T10:00:00Z", settlement: "PAID", coinReference: "CNV-N" }),
            ],
          },
        ],
      },
    };
    h.claims = { ...h.claims, data: [] };
    render(<MyPointsPage />);
    expect(monthLines()[1]).toMatch(/November( 2026)? · 150 points · converted to 15 Coins/);
  });

  it("dates each row in UTC, the month the line counts it in, either side of UTC midnight", () => {
    const tz = process.env.TZ;
    process.env.TZ = "Asia/Colombo"; // UTC+05:30: 2026-11-30T20:00Z is already Dec 1 there
    try {
      h.monthPoints = [
        { month: "2026-12", points: 2, actions: 1 },
        { month: "2026-11", points: 5, actions: 1 },
      ];
      h.activity = {
        ...h.activity,
        data: {
          pages: [
            {
              items: [
                row("AMP-DEC", 2, { createdAt: "2026-12-01T00:30:00Z" }),
                row("AMP-NOV", 5, { createdAt: "2026-11-30T20:00:00Z" }),
              ],
            },
          ],
        },
      };
      h.claims = { ...h.claims, data: [] };
      render(<MyPointsPage />);
      const rows = within(table()).getAllByRole("row").slice(1).map((r) => r.textContent ?? "");
      expect(rows[0]).toMatch(/^December/);
      expect(rows[1]).toContain("Dec 1");
      expect(rows[2]).toMatch(/^November/);
      expect(rows[3]).toContain("Nov 30");
      expect(rows[3]).not.toContain("Dec 1");
    } finally {
      process.env.TZ = tz;
    }
  });
});
