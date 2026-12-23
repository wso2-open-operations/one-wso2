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
import { HttpError } from "@api/http";
import type { RewardsMe } from "@features/rewards/api/rewardsTypes";
import { me } from "@features/rewards/testing/fixtures";

// NothingHere comes from PerspectiveLanding, whose visibility hook pulls
// @asgardeo/browser into the module graph; stubbed as the other shell tests do.
vi.mock("@components/side-rail/usePerspectiveVisibility", () => ({
  usePerspectiveVisibility: () => ({
    resolveVisible: () => true,
    isResolving: false,
    visibleLeaves: [],
    isError: false,
    retry: () => {},
  }),
}));

const state = vi.hoisted(() => ({
  configured: true,
  me: { data: undefined as unknown, isPending: false, isLoading: false, isError: false, error: null as unknown },
}));
const refetch = vi.fn();
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isRewardsBackendConfigured: () => state.configured,
}));
vi.mock("@features/rewards/api/useRewardsUserInfo", () => ({
  useRewardsUserInfo: () => ({ ...state.me, refetch }),
}));
// The page has its own test; here it only needs to say which tab it was given, and hold the drawer's outlet.
vi.mock("@features/rewards/admin/pages/ApprovalsPage", () => ({
  default: ({ tab }: { tab: string }) => (
    <>
      <h1>Approvals page: {tab}</h1>
      <Outlet />
    </>
  ),
}));
// The catalog pages have their own tests; here each only needs to say which one it is.
vi.mock("@features/rewards/admin/pages/CatalogPage", () => ({ default: () => <h1>Catalog page</h1> }));
vi.mock("@features/rewards/admin/pages/CatalogHistoryPage", () => ({ default: () => <h1>Catalog history page</h1> }));
// Payments has its own test; here it only needs to say which page it is.
vi.mock("@features/rewards/admin/pages/PaymentsPage", () => ({ default: () => <h1>Payments page</h1> }));
// The drawer has its own test; here it only needs to say which claim and tab it was given.
vi.mock("@features/rewards/admin/components/ApprovalDrawerRoute", () => ({
  default: function ApprovalDrawerRoute({ tab }: { tab: string }) {
    return (
      <aside aria-label="Approval drawer">
        Claim {useParams().claimNo} over {tab}
      </aside>
    );
  },
}));

import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Outlet, Route, Routes, useLocation, useParams } from "react-router";
import { rewardsAdminRoutes } from "@features/rewards/routes";
import RewardsAdminLanding from "./RewardsAdminLanding";

function Where() {
  const { pathname, search } = useLocation();
  return (
    <>
      <div data-testid="where">{pathname}</div>
      <div data-testid="search">{search}</div>
    </>
  );
}

function open(at: string) {
  return render(
    <MemoryRouter initialEntries={[at]}>
      <Where />
      <Routes>{rewardsAdminRoutes}</Routes>
    </MemoryRouter>,
  );
}

const asPerson = (overrides: Partial<RewardsMe> = {}) => {
  state.me = { data: me(overrides), isPending: false, isLoading: false, isError: false, error: null };
};

const NOTICE = /for people who approve Rewards claims/;

beforeEach(() => {
  state.configured = true;
  asPerson({ namedApprover: true });
  refetch.mockClear();
});

describe("the Rewards admin access ladder", () => {
  it("names the key to set when the backend isn't configured", () => {
    state.configured = false;
    open("/people-ops/rewards/approvals");
    expect(screen.getByText("ONE_WSO2_REWARDS_BACKEND_URL")).toBeInTheDocument();
    expect(screen.queryByText(/Approvals page/)).toBeNull();
  });

  it("holds the page and redirects nowhere while access is checked", () => {
    state.me = { data: undefined, isPending: true, isLoading: true, isError: false, error: null };
    open("/people-ops/rewards/approvals/waiting");
    expect(screen.getByText("Checking your Rewards access…")).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("/people-ops/rewards/approvals/waiting");
    expect(screen.queryByText(/Approvals page/)).toBeNull();
  });

  it("reports a failed check with Retry, never as no access", () => {
    state.me = {
      data: undefined,
      isPending: false,
      isLoading: false,
      isError: true,
      error: new HttpError("/users/me", 503, ""),
    };
    open("/people-ops/rewards/approvals");
    expect(screen.getByText(/Couldn't check your Rewards access\./)).toBeInTheDocument();
    expect(screen.queryByText(NOTICE)).toBeNull();
    screen.getByRole("button", { name: "Retry" }).click();
    expect(refetch).toHaveBeenCalled();
  });

  it("shows no page to someone outside WSO2", () => {
    state.me = {
      data: undefined,
      isPending: false,
      isLoading: false,
      isError: true,
      error: new HttpError("/users/me", 403, JSON.stringify({ message: "m", errorCode: "not_wso2" })),
    };
    open("/people-ops/rewards/approvals");
    expect(screen.getByText("Rewards is for WSO2 employees.")).toBeInTheDocument();
    expect(screen.queryByText(/Couldn't check/)).toBeNull();
    expect(screen.queryByText(/Approvals page/)).toBeNull();
    expect(screen.queryByText(NOTICE)).toBeNull();
  });
});

describe("the Rewards admin notice", () => {
  it("tells a plain employee who the screens are for, and where to ask", () => {
    asPerson();
    open("/people-ops/rewards/approvals");
    expect(screen.getByRole("heading", { level: 1, name: "Rewards" })).toBeInTheDocument();
    expect(screen.getByText(NOTICE)).toBeInTheDocument();
    expect(screen.getByText(/They open once a claim names you as its approver/)).toBeInTheDocument();
    expect(screen.getByText(/For other access, ask People Operations/)).toBeInTheDocument();
    expect(screen.queryByText(/Approvals page/)).toBeNull();
  });

  it("shows a plain employee the notice at the landing too, and leaves the address alone", () => {
    asPerson();
    open("/people-ops/rewards");
    expect(screen.getByText(NOTICE)).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/people-ops\/rewards$/);
  });

  it("shows a plain employee the notice, not the catalog, at the catalog address", () => {
    asPerson();
    open("/people-ops/rewards/catalog");
    expect(screen.getByText(NOTICE)).toBeInTheDocument();
    expect(screen.queryByText(/Catalog page/)).toBeNull();
  });
});

describe("the Rewards admin landing and page guards", () => {
  it("gives someone with no screen the notice rather than a redirect, even with no shell around it", () => {
    asPerson();
    render(
      <MemoryRouter initialEntries={["/people-ops/rewards"]}>
        <Where />
        <Routes>
          <Route path="people-ops/rewards" element={<RewardsAdminLanding />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText(NOTICE)).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/people-ops\/rewards$/);
  });

  it("lands a named approver at /people-ops/rewards on My Approvals", async () => {
    open("/people-ops/rewards");
    expect(await screen.findByRole("heading", { name: "Approvals page: mine" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("/people-ops/rewards/approvals");
    expect(screen.getByTestId("where")).not.toHaveTextContent("waiting");
  });

  it("lands a House organizer there too", async () => {
    asPerson({ roles: ["house_organizer"], organizedHouseIds: [3] });
    open("/people-ops/rewards");
    expect(await screen.findByRole("heading", { name: "Approvals page: mine" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/people-ops\/rewards\/approvals$/);
  });

  it("opens Decided by Me for a named approver", async () => {
    open("/people-ops/rewards/approvals/decided");
    expect(await screen.findByRole("heading", { name: "Approvals page: decided" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("/people-ops/rewards/approvals/decided");
  });

  it("sends a named approver from All Waiting to My Approvals, which is for People Ops only", async () => {
    open("/people-ops/rewards/approvals/waiting");
    expect(await screen.findByRole("heading", { name: "Approvals page: mine" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/people-ops\/rewards\/approvals$/);
  });

  it("sends a named approver from a claim under All Waiting the same way, as the claim is no way round", async () => {
    open("/people-ops/rewards/approvals/waiting/RW-0012");
    expect(await screen.findByRole("heading", { name: "Approvals page: mine" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/people-ops\/rewards\/approvals$/);
  });

  it("opens a claim over All Waiting for People Ops, through the route's own role check", async () => {
    asPerson({ roles: ["people_ops"] });
    open("/people-ops/rewards/approvals/waiting/RW-0012");
    expect(await screen.findByLabelText("Approval drawer")).toHaveTextContent("Claim RW-0012 over waiting");
    expect(screen.getByRole("heading", { name: "Approvals page: waiting" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/people-ops\/rewards\/approvals\/waiting\/RW-0012$/);
  });

  it("opens All Waiting for People Ops", async () => {
    asPerson({ roles: ["people_ops"] });
    open("/people-ops/rewards/approvals/waiting");
    expect(await screen.findByRole("heading", { name: "Approvals page: waiting" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("/people-ops/rewards/approvals/waiting");
  });
});

describe("the Rewards admin catalog screens", () => {
  const manager = () => asPerson({ roles: ["catalog_manager"] });

  it("a catalog manager lands on the catalog", async () => {
    manager();
    open("/people-ops/rewards");
    expect(await screen.findByRole("heading", { name: "Catalog page" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/people-ops\/rewards\/catalog$/);
    expect(screen.queryByText(NOTICE)).toBeNull();
  });

  it("opens the catalog's History for a catalog manager, narrowed to an item or not, with no redirect", async () => {
    manager();
    open("/people-ops/rewards/catalog/history?entityType=ACTIVITY&entityId=fire-marshal");
    expect(await screen.findByRole("heading", { name: "Catalog history page" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/people-ops\/rewards\/catalog\/history$/);

    cleanup();
    open("/people-ops/rewards/catalog/history");
    expect(await screen.findByRole("heading", { name: "Catalog history page" })).toBeInTheDocument();
  });

  it("sends a catalog manager from the Approvals address to the catalog, which is their one screen", async () => {
    manager();
    open("/people-ops/rewards/approvals");
    expect(await screen.findByRole("heading", { name: "Catalog page" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/people-ops\/rewards\/catalog$/);
    expect(screen.queryByText(/Approvals page/)).toBeNull();
  });

  it("sends a named approver from the catalog to My Approvals", async () => {
    open("/people-ops/rewards/catalog");
    expect(await screen.findByRole("heading", { name: "Approvals page: mine" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/people-ops\/rewards\/approvals$/);
    expect(screen.queryByText(/Catalog page/)).toBeNull();
  });

  it("opens the catalog's History for People Operations by a link, narrowed to an item or not", async () => {
    asPerson({ roles: ["people_ops"] });
    open("/people-ops/rewards/catalog/history?entityType=ACTIVITY&entityId=fire-marshal");
    expect(await screen.findByRole("heading", { name: "Catalog history page" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/people-ops\/rewards\/catalog\/history$/);
    expect(screen.getByTestId("search")).toHaveTextContent("?entityType=ACTIVITY&entityId=fire-marshal");

    cleanup();
    open("/people-ops/rewards/catalog/history");
    expect(await screen.findByRole("heading", { name: "Catalog history page" })).toBeInTheDocument();
  });

  it("sends People Operations from the catalog's Activities, where it is edited, to its History", async () => {
    asPerson({ roles: ["people_ops"] });
    open("/people-ops/rewards/catalog");
    expect(await screen.findByRole("heading", { name: "Catalog history page" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/people-ops\/rewards\/catalog\/history$/);
    expect(screen.queryByText(/Catalog page/)).toBeNull();
  });

  it("still lands People Operations on My Approvals, the first of their screens", async () => {
    asPerson({ roles: ["people_ops"] });
    open("/people-ops/rewards");
    expect(await screen.findByRole("heading", { name: "Approvals page: mine" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/people-ops\/rewards\/approvals$/);
  });

  it.each([
    ["a named approver", { namedApprover: true }],
    ["a House organizer", { roles: ["house_organizer" as const], organizedHouseIds: [3] }],
  ])("sends %s from the catalog's History to My Approvals, as neither role may read it", async (_who, overrides) => {
    asPerson(overrides);
    open("/people-ops/rewards/catalog/history?entityType=ACTIVITY&entityId=fire-marshal");
    expect(await screen.findByRole("heading", { name: "Approvals page: mine" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/people-ops\/rewards\/approvals$/);
    expect(screen.queryByText(/Catalog history page/)).toBeNull();
  });

  it("sends a House organizer from the catalog's Activities to My Approvals too", async () => {
    asPerson({ roles: ["house_organizer"], organizedHouseIds: [3] });
    open("/people-ops/rewards/catalog");
    expect(await screen.findByRole("heading", { name: "Approvals page: mine" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/people-ops\/rewards\/approvals$/);
    expect(screen.queryByText(/Catalog page|Catalog history page/)).toBeNull();
  });

  it("shows a plain employee the notice, not the History, at the History address", () => {
    asPerson();
    open("/people-ops/rewards/catalog/history");
    expect(screen.getByText(NOTICE)).toBeInTheDocument();
    expect(screen.queryByText(/Catalog history page/)).toBeNull();
  });

  it("lands someone who approves and manages the catalog on Approvals, the first of their screens", async () => {
    asPerson({ roles: ["people_ops", "catalog_manager"] });
    open("/people-ops/rewards");
    expect(await screen.findByRole("heading", { name: "Approvals page: mine" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/people-ops\/rewards\/approvals$/);
  });

  it("lets someone who approves and manages the catalog open both", async () => {
    asPerson({ roles: ["people_ops", "catalog_manager"] });
    open("/people-ops/rewards/catalog");
    expect(await screen.findByRole("heading", { name: "Catalog page" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/people-ops\/rewards\/catalog$/);
  });
});

describe("the Rewards admin payments screen", () => {
  it("opens for People Operations, with no redirect", async () => {
    asPerson({ roles: ["people_ops"] });
    open("/people-ops/rewards/payments");
    expect(await screen.findByRole("heading", { name: "Payments page" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/people-ops\/rewards\/payments$/);
  });

  it.each([
    ["a named approver", { namedApprover: true }],
    ["a House organizer", { roles: ["house_organizer" as const], organizedHouseIds: [3] }],
  ])("sends %s from Payments to My Approvals, which is theirs", async (_who, overrides) => {
    asPerson(overrides);
    open("/people-ops/rewards/payments");
    expect(await screen.findByRole("heading", { name: "Approvals page: mine" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/people-ops\/rewards\/approvals$/);
    expect(screen.queryByText(/Payments page/)).toBeNull();
  });

  it("sends a catalog manager from Payments to the catalog, which is their one screen", async () => {
    asPerson({ roles: ["catalog_manager"] });
    open("/people-ops/rewards/payments");
    expect(await screen.findByRole("heading", { name: "Catalog page" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/people-ops\/rewards\/catalog$/);
    expect(screen.queryByText(/Payments page/)).toBeNull();
  });

  it("shows a plain employee the notice, not Payments, at the Payments address", () => {
    asPerson();
    open("/people-ops/rewards/payments");
    expect(screen.getByText(NOTICE)).toBeInTheDocument();
    expect(screen.queryByText(/Payments page/)).toBeNull();
  });
});
