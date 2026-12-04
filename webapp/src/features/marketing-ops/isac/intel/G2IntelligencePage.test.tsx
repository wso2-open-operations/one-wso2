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
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";
import IsacG2IntelligencePage from "./G2IntelligencePage";

const m = vi.hoisted(() => ({
  alertArgs: [] as [number, string][],
  analyticsArgs: [] as string[],
  alertsStale: false,
  trendsStale: false,
}));
vi.mock("../components/IsacShell", () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));
// jsdom can't measure a container, so charts get a fixed size.
vi.mock("recharts", async (importOriginal) => {
  const recharts = await importOriginal<typeof import("recharts")>();
  const { cloneElement } = await import("react");
  return {
    ...recharts,
    ResponsiveContainer: ({ children }: { children: React.ReactElement<{ width?: number; height?: number }> }) =>
      cloneElement(children, { width: 600, height: 300 }),
  };
});

const base = { compare_views: 0, signals: 0, activity_intensity: 5, last_seen: null, also_viewing_wso2: false, is_customer: false, is_prospect: false, is_lost: false, sf_owner: null, domain: null, product: "WSO2 API Platform" };
const ALERTS = {
  total_companies: 4,
  days: 30,
  customer_count: 2,
  prospect_count: 1,
  lost_count: 0,
  alerts: [
    { ...base, company: "Calm Co", stage: "awareness", competitor_views: 1, is_customer: true },
    { ...base, company: "Hot Co", stage: "decision", competitor_views: 6, is_customer: true, sf_owner: "Kim" },
    { ...base, company: "Pro Co", stage: "consideration", competitor_views: 2, also_viewing_wso2: true, is_prospect: true },
    { ...base, company: "Stray Co", stage: null, competitor_views: 1 },
  ],
};
vi.mock("./useIntel", () => ({
  useCompetitiveAlerts: (days: number, product: string) => {
    m.alertArgs.push([days, product]);
    return { data: ALERTS, isPending: false, isError: false, isPlaceholderData: m.alertsStale };
  },
  useCompetitiveTrends: () => ({
    data: {
      days: 30,
      by_product: [
        { product: "WSO2 API Platform", competitor_views: 1273, comparison_views: 40, signals: 5, companies: 9 },
        { product: "WSO2 Identity Platform", competitor_views: 0, comparison_views: 37, signals: 0, companies: 2 },
      ],
      monthly_trend: [],
      competitor_vs_wso2: { both_viewing: 223, competitor_only: 2919, total: 3142 },
    },
    isError: false,
    isPlaceholderData: m.trendsStale,
  }),
  useG2SignalAnalytics: (product: string) => {
    m.analyticsArgs.push(product);
    return {
      data: {
        summary: {
          wso2_interest: { profile_views: 30, pricing_views: 12, sponsored_views: 3, total: 45 },
          competitor_activity: { comparison_views: 20, competitor_views: 10, competitive_signals: 7, total: 30 },
          category_browsing: { category_views: 9, total_pageviews: 120 },
          unique_companies: 64,
          decision_companies: 5,
          consideration_companies: 11,
          awareness_companies: 48,
        },
        by_product: [{ product: "WSO2 API Platform", wso2_interest: 45, competitor_views: 10, category_views: 9, unique_companies: 64 }],
        monthly_trend: [],
        top_wso2_interest: [{ company: "Acme", views: 9 }],
        top_competitor_activity: [{ company: "Globex", competitor_views: 4, signals: 2 }],
      },
      isPending: false,
      isError: false,
      isPlaceholderData: false,
    };
  },
}));

function Url() {
  return <div data-testid="url">{useLocation().search}</div>;
}
const open = (qs = "") =>
  render(
    <MemoryRouter initialEntries={[`/marketing-ops/isac/g2-intelligence${qs}`]}>
      <IsacG2IntelligencePage />
      <Url />
    </MemoryRouter>,
  );

beforeEach(() => {
  m.alertsStale = false;
  m.trendsStale = false;
  m.alertArgs = [];
  m.analyticsArgs = [];
});

describe("G2 Intelligence", () => {
  it("groups competitor evaluations, riskiest first, with the metric strip", () => {
    open();
    expect(m.alertArgs[m.alertArgs.length - 1]).toEqual([30, ""]);
    expect(screen.getByText("7%")).toBeInTheDocument();
    expect(screen.getByText("223 comparing / 2,919 competitor-only")).toBeInTheDocument();
    const churn = screen.getByRole("heading", { name: "Customer churn risk (2)" }).closest(".MuiPaper-root") as HTMLElement;
    const names = within(churn).getAllByText(/ Co$/).map((n) => n.textContent);
    expect(names).toEqual(["Hot Co", "Calm Co"]);
    expect(within(churn).getByText("High risk")).toBeInTheDocument();
    expect(within(churn).getByText("Owner: Kim")).toBeInTheDocument();
    expect(screen.getByText("No lost accounts are back in market.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /1 other companies/ })).toBeInTheDocument();
  });

  it("drafts the alert email in Gmail without sending anything", () => {
    open();
    const churn = screen.getByRole("heading", { name: "Customer churn risk (2)" }).closest(".MuiPaper-root") as HTMLElement;
    const draft = within(churn).getByRole("link", { name: "Draft alert email" });
    expect(draft.getAttribute("href")).toMatch(/^https:\/\/mail\.google\.com\/mail\/\?view=cm/);
    expect(decodeURIComponent(draft.getAttribute("href")!)).toContain("1. Hot Co");
    expect(draft).toHaveAttribute("target", "_blank");
  });

  it("keeps the time window, product and view in the address", async () => {
    open();
    await userEvent.click(screen.getByRole("button", { name: "Last 7 days" }));
    expect(m.alertArgs[m.alertArgs.length - 1]).toEqual([7, ""]);
    expect(screen.getByTestId("url")).toHaveTextContent("?days=7");

    await userEvent.click(screen.getByRole("tab", { name: "Signal overview" }));
    expect(screen.queryByRole("button", { name: "Last 7 days" })).not.toBeInTheDocument();
    expect(screen.getByText("Companies tracked")).toBeInTheDocument();
    expect(screen.getByText("64", { selector: "h6" })).toBeInTheDocument();
    expect(screen.getByText("Globex")).toBeInTheDocument();
  });

  it("ignores a time window it doesn't offer", () => {
    open("?days=999");
    expect(m.alertArgs[m.alertArgs.length - 1]).toEqual([30, ""]);
  });

  it("writes each bar's value on the bar, not only on hover", async () => {
    const { container } = open();
    // The values appear once the bars finish animating in.
    await waitFor(
      () => {
        const labels = [...container.querySelectorAll(".recharts-label-list text")].map((t) => t.textContent);
        // Comparison plus competitor views: the whole stacked bar.
        expect(labels).toContain("1,313");
        expect(labels).not.toContain("1,273");
        // No competitor views: the comparison bar alone still carries the total.
        expect(labels).toContain("37");
        expect(labels).toContain("5");
      },
      { timeout: 4000 },
    );
  });

  it("won't draft an email from the previous window's alerts while the new ones load", () => {
    m.alertsStale = true;
    open();
    const churn = screen.getByRole("heading", { name: "Customer churn risk (2)" }).closest(".MuiPaper-root") as HTMLElement;
    const draft = within(churn).getByRole("button", { name: "Draft alert email" });
    expect(draft).toHaveAttribute("aria-disabled", "true");
    expect(draft).not.toHaveAttribute("href");
  });

  it("dims the view while the trends are still the previous window's", () => {
    m.trendsStale = true;
    open();
    expect(screen.getByText("Last 30 days").closest(".MuiStack-root")).toHaveStyle({ opacity: "0.6" });
  });
});
