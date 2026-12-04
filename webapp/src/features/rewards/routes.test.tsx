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
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Outlet, Routes, useLocation, useOutlet } from "react-router";

const mounts = vi.hoisted(() => ({ claims: 0 }));

// The shell resolves access with the backend; here it only has to hand over to the page.
vi.mock("./components/RewardsShell", () => ({ default: () => <Outlet /> }));
vi.mock("./pages/ActivitiesPage", () => ({ default: () => <h1>Activities page</h1> }));
vi.mock("./pages/NewClaimPage", () => ({ default: () => <h1>New claim page</h1> }));
vi.mock("./components/ClaimDrawerRoute", () => ({ default: () => <aside aria-label="Claim drawer" /> }));
vi.mock("./pages/MyClaimsPage", async () => {
  const { useEffect } = await import("react");
  return {
    default: function MyClaimsPage() {
      const child = useOutlet();
      useEffect(() => {
        mounts.claims += 1;
      }, []);
      return (
        <section aria-label="My claims page" data-child-route={child === null ? "none" : "open"}>
          <h1>My claims page</h1>
          <Link to="/rewards/claims/RW-0012">Open RW-0012</Link>
          <Link to="/rewards/claims/RW-0010?status=waiting">Open RW-0010</Link>
          <Link to="/rewards/claims">Close</Link>
          <Outlet />
        </section>
      );
    },
  };
});

import { rewardsRoutes } from "./routes";

/** The address the router is at, and the claim number the open child route reads from it. */
function Where() {
  const { pathname, search } = useLocation();
  return <div data-testid="where">{`${pathname}${search}`}</div>;
}

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Where />
      <Routes>{rewardsRoutes}</Routes>
    </MemoryRouter>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  mounts.claims = 0;
});

describe("rewardsRoutes", () => {
  it("sends /rewards to Activities", async () => {
    renderAt("/rewards");
    expect(await screen.findByRole("heading", { level: 1, name: "Activities page" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("/rewards/activities");
  });

  it("renders Activities at /rewards/activities", async () => {
    renderAt("/rewards/activities");
    expect(await screen.findByRole("heading", { name: "Activities page" })).toBeInTheDocument();
  });

  it("renders My claims at /rewards/claims", async () => {
    renderAt("/rewards/claims");
    expect(await screen.findByRole("heading", { name: "My claims page" })).toBeInTheDocument();
  });

  it("renders My claims at /rewards/claims/:claimNo, as the same page", async () => {
    renderAt("/rewards/claims/RW-0012");
    expect(await screen.findByRole("heading", { name: "My claims page" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "New claim page" })).not.toBeInTheDocument();
  });

  it("matches /rewards/claims/new before :claimNo, so New claim is its own page", async () => {
    renderAt("/rewards/claims/new");
    expect(await screen.findByRole("heading", { name: "New claim page" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "My claims page" })).not.toBeInTheDocument();
  });

  it("matches /rewards/claims/new?activity=… the same way", async () => {
    renderAt("/rewards/claims/new?activity=hackathon-win");
    expect(await screen.findByRole("heading", { name: "New claim page" })).toBeInTheDocument();
  });

  it("does not remount the list when a claim opens or closes", async () => {
    const user = renderAt("/rewards/claims");
    await screen.findByRole("heading", { name: "My claims page" });
    expect(mounts.claims).toBe(1);

    await user.click(screen.getByRole("link", { name: "Open RW-0012" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/rewards/claims/RW-0012");
    await user.click(screen.getByRole("link", { name: "Open RW-0010" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/rewards/claims/RW-0010?status=waiting");
    await user.click(screen.getByRole("link", { name: "Close" }));
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/rewards\/claims$/);

    expect(mounts.claims).toBe(1);
  });

  it("gives the page a child route for the open claim, where the drawer plugs in, and none for the list", async () => {
    const user = renderAt("/rewards/claims");
    const page = await screen.findByRole("region", { name: "My claims page" });
    expect(page).toHaveAttribute("data-child-route", "none");

    await user.click(screen.getByRole("link", { name: "Open RW-0012" }));
    expect(page).toHaveAttribute("data-child-route", "open");

    await user.click(screen.getByRole("link", { name: "Close" }));
    expect(page).toHaveAttribute("data-child-route", "none");
  });

  it("opens the claim drawer in the page's outlet at /rewards/claims/:claimNo, and only there", async () => {
    renderAt("/rewards/claims/RW-0012");
    const page = await screen.findByRole("region", { name: "My claims page" });
    expect(await within(page).findByLabelText("Claim drawer")).toBeInTheDocument();

    cleanup();
    renderAt("/rewards/claims");
    const list = await screen.findByRole("region", { name: "My claims page" });
    expect(within(list).queryByLabelText("Claim drawer")).not.toBeInTheDocument();
  });

  it("gives /rewards/claims/new no child route, because it is not a claim", async () => {
    renderAt("/rewards/claims/new");
    await screen.findByRole("heading", { name: "New claim page" });
    expect(screen.queryByRole("region", { name: "My claims page" })).not.toBeInTheDocument();
  });
});
