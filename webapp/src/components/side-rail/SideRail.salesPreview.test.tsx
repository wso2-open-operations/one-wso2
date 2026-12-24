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

import type { PerspectiveDef } from "@constants/perspectives";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PreviewFeatureValue } from "@config/previewFeatures";

// The real Sales rail, Preview badge source and membership record. Visibility and the card badge
// source are mocked at their seams: the gates call backends that have nothing to do with this.
let active: PerspectiveDef;
vi.mock("@context/perspective/PerspectiveContext", () => ({ useActivePerspective: () => active }));
vi.mock("./usePerspectiveVisibility", () => ({ usePerspectiveVisibility: () => ({ resolveVisible: () => true }) }));
/** A feature's own badges, standing in for a count on a Sales row. */
let ownBadges: Record<string, { label: string; reason: string }> = {};
vi.mock("@features/finance/cc/useCcRailBadges", () => ({ useCcRailBadges: () => ownBadges }));

const { findPerspectiveByKey } = await import("@constants/perspectives");
const { setSalesPreviewMembership } = await import("@config/salesPreview");
const { RailBadgeProvider } = await import("./RailBadgeProvider");
const { default: SideRail } = await import("./SideRail");
const { PREVIEW_BADGE } = await import("@components/preview-badge/salesPreviewBadge");

const original = window.config;

function renderSalesRail(salesDashboard: PreviewFeatureValue, member: boolean, flightDeck: PreviewFeatureValue = false) {
  window.config = {
    ...(original ?? {}),
    ONE_WSO2_PREVIEW_FEATURES: { salesDashboard, flightDeck },
  } as Window["config"];
  setSalesPreviewMembership({ sub: "user-1", member });
  active = findPerspectiveByKey("sales")!;
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <RailBadgeProvider>
          <SideRail collapsed={false} />
        </RailBadgeProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function row(label: string): HTMLElement {
  const button = screen.getByText(label).closest<HTMLElement>(".MuiListItemButton-root");
  if (!button) throw new Error(`"${label}" is not inside a rail row.`);
  return button;
}

afterEach(() => {
  window.config = original;
  ownBadges = {};
  act(() => setSalesPreviewMembership(null));
});

describe("the Sales rail with the Overview set to \"preview\"", () => {
  it("shows a member the Overview row with the Preview badge and its reason", () => {
    renderSalesRail("preview", true);
    const overview = row("Overview");
    expect(within(overview).getByText("Preview")).toBeInTheDocument();
    expect(within(overview).getByText(PREVIEW_BADGE.reason!)).toBeInTheDocument();
  });

  it("does not show the Overview row to a non-member", () => {
    renderSalesRail("preview", false);
    expect(screen.queryByText("Overview")).toBeNull();
    expect(screen.queryByText("Preview")).toBeNull();
  });

  it("shows the Overview with no badge when it is on for everyone", () => {
    renderSalesRail(true, false);
    expect(row("Overview")).toBeInTheDocument();
    expect(screen.queryByText("Preview")).toBeNull();
  });

  it("shows a feature's own badge on the row instead of the Preview badge", () => {
    ownBadges = { "sales-dashboard": { label: "3", reason: "Three deals need a look." } };
    renderSalesRail("preview", true);
    expect(within(row("Overview")).getByText("3")).toBeInTheDocument();
    expect(screen.queryByText("Preview")).toBeNull();
  });
});

describe("the Sales rail with Flight Deck set to \"preview\"", () => {
  it("badges the Flight Deck group's header once, not each of its rows, and asks for no attention", () => {
    renderSalesRail(true, true, "preview");
    const header = row("Flight Deck");
    expect(within(header).getByText("Preview")).toBeInTheDocument();
    expect(screen.getAllByText("Preview")).toHaveLength(1);
    expect(screen.queryByText("Needs attention.")).toBeNull();
  });
});
