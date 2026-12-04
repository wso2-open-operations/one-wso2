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

import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render as rtlRender, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import userEvent from "@testing-library/user-event";
import type { IsacDashboard } from "../api/isacTypes";
import IsacDashboardPage from "./DashboardPage";

// Company names link to One's company pages.
const render = (ui: ReactNode) => rtlRender(<MemoryRouter>{ui}</MemoryRouter>);

vi.mock("../components/IsacShell", () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

const DASHBOARD: IsacDashboard = {
  command_stats: { signals_7d: 12, signals_7d_g2: 9, signals_7d_linkedin: 3 },
  top_accounts: [
    {
      company_id: 4,
      company_name: "Acme",
      intent_score: 52,
      awareness_score: 30,
      heat_tier: "hot",
      buying_stage: "decision",
      industry: "Banking",
      has_g2: true,
      has_linkedin: false,
      has_pardot: true,
      has_sf: true,
      has_certs: false,
    },
  ],
  heat_tier_counts: { hot: 1, warm: 1, cold: 2 },
  source_coverage: { g2_companies: 10, linkedin_companies: 5, pardot_companies: 3, cert_companies: 1 },
  signal_feed: [{ raw_company_name: "Globex", buying_stage: "consideration", wso2_product: "API Manager" }],
};

const q = <T,>(data: T | undefined, extra: Record<string, unknown> = {}) => ({
  data,
  isPending: false,
  isError: false,
  isFetching: false,
  error: null,
  refetch: vi.fn(),
  ...extra,
});

const state = vi.hoisted(() => ({ dashboard: {} as unknown, trends: {} as unknown, follows: {} as unknown }));
vi.mock("../api/useIsac", () => ({
  useIsacDashboard: () => state.dashboard,
  useIsacTrends: () => state.trends,
  useIsacFollows: () => state.follows,
}));

beforeEach(() => {
  state.dashboard = q(DASHBOARD);
  state.trends = q([
    { month: "2026-10", aware_companies: 800, intent_companies: 80, overlap_companies: 20 },
    { month: "2026-11", aware_companies: 1000, intent_companies: 100, overlap_companies: 40 },
  ]);
  state.follows = q([]);
});

describe("ISAC dashboard", () => {
  it("shows the latest month's funnel and lets you pick another", async () => {
    render(<IsacDashboardPage />);
    expect(screen.getByText("1,000")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("combobox", { name: "Month" }));
    await userEvent.click(screen.getByRole("option", { name: /Oct/ }));
    expect(screen.getByText("800")).toBeInTheDocument();
  });

  it("draws the funnel as a graph, with a dash for each stage while it loads", () => {
    state.trends = q(undefined, { isPending: true });
    render(<IsacDashboardPage />);
    expect(screen.getByRole("img", { name: /TOTAL REACH: unknown/ })).toBeInTheDocument();
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(3);
  });

  it("labels the graph with the month's numbers", () => {
    render(<IsacDashboardPage />);
    expect(screen.getByRole("img", { name: /TOTAL REACH: 1000, SHOWING INTENT: 100, QUALIFIED: 40/ })).toBeInTheDocument();
  });

  it("shows the top accounts, coverage, heat and signals", () => {
    render(<IsacDashboardPage />);
    expect(screen.getByText("Acme")).toBeInTheDocument();
    expect(screen.getByText("52")).toBeInTheDocument();
    expect(screen.getByText("G2 buyer intent")).toBeInTheDocument();
    expect(screen.getByText("2 (50%)")).toBeInTheDocument();
    expect(screen.getByText("Globex")).toBeInTheDocument();
    expect(screen.getByText(/12 this week/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View all" })).toHaveAttribute("href", "/marketing-ops/isac/companies");
  });

  it("invites you to follow accounts when you follow none", () => {
    render(<IsacDashboardPage />);
    expect(screen.getByText(/You aren't following any accounts yet/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse companies" })).toHaveAttribute("href", "/marketing-ops/isac/companies");
  });

  it("shows a followed account's last stage move", () => {
    state.follows = q([
      {
        company_id: 9,
        canonical_name: "Initech",
        industry: null,
        funnel_stage: "pursue",
        intent_score: 30,
        heat_tier: "warm",
        previous_stage: "engage",
        stage_changed_on: "2026-11-20",
        followed_at: null,
      },
    ]);
    render(<IsacDashboardPage />);
    expect(screen.getByRole("link", { name: "Initech" })).toHaveAttribute("href", "/marketing-ops/isac/companies/9");
    expect(screen.getByText("Accounts you follow · 1")).toBeInTheDocument();
    expect(screen.getByText("▲")).toBeInTheDocument();
    expect(screen.getByText(/Engage →/)).toBeInTheDocument();
  });

  it("shows no direction for a move whose new stage is unknown", () => {
    state.follows = q([
      {
        company_id: 9,
        canonical_name: "Initech",
        industry: null,
        funnel_stage: null,
        intent_score: null,
        heat_tier: null,
        previous_stage: "engage",
        stage_changed_on: "2026-11-20",
        followed_at: null,
      },
    ]);
    render(<IsacDashboardPage />);
    expect(screen.getByText(/Engage → —/)).toBeInTheDocument();
    expect(screen.queryByText("▼")).not.toBeInTheDocument();
    expect(screen.queryByText("▲")).not.toBeInTheDocument();
  });

  it("keeps the funnel on screen and offers Retry when a refresh fails", async () => {
    const refetch = vi.fn();
    state.trends = q((state.trends as { data: unknown }).data, { isError: true, error: new Error("Failed to fetch"), refetch });
    render(<IsacDashboardPage />);
    expect(screen.getByText(/Couldn't refresh the funnel/)).toBeInTheDocument();
    expect(screen.getByText("1,000")).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("button", { name: /retry/i })[0]);
    expect(refetch).toHaveBeenCalled();
  });

  it("keeps the funnel and follows when the main dashboard call fails", () => {
    state.dashboard = q(undefined, { isError: true, error: new Error("Failed to fetch") });
    render(<IsacDashboardPage />);
    expect(screen.getByText(/Couldn't load the dashboard/)).toBeInTheDocument();
    expect(screen.getByText("1,000")).toBeInTheDocument();
  });
});
