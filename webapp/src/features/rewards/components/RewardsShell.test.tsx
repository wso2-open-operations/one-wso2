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
import { me } from "../testing/fixtures";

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
const userInfo = vi.fn();
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isRewardsBackendConfigured: () => state.configured,
}));
vi.mock("../api/useRewardsUserInfo", () => ({
  useRewardsUserInfo: () => {
    userInfo();
    return { ...state.me, refetch };
  },
}));
// The pages have their own tests; here each only needs to say it rendered.
vi.mock("../pages/ActivitiesPage", () => ({ default: () => <h1>Activities page</h1> }));
vi.mock("../pages/NewClaimPage", () => ({ default: () => <h1>New claim page</h1> }));
vi.mock("../pages/MyClaimsPage", () => ({ default: () => <h1>My claims page</h1> }));

import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, useLocation } from "react-router";
import { rewardsRoutes } from "../routes";

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

function open(at: string) {
  return render(
    <MemoryRouter initialEntries={[at]}>
      <Where />
      <Routes>{rewardsRoutes}</Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  state.configured = true;
  state.me = { data: me(), isPending: false, isLoading: false, isError: false, error: null };
  refetch.mockClear();
  userInfo.mockClear();
});

describe("the Rewards access ladder", () => {
  it("names the key to set when the backend isn't configured, and asks for nothing", () => {
    state.configured = false;
    open("/rewards");
    expect(screen.getByRole("heading", { level: 1, name: "Rewards" })).toBeInTheDocument();
    expect(screen.getByText(/isn.t connected yet/)).toBeInTheDocument();
    expect(screen.getByText("ONE_WSO2_REWARDS_BACKEND_URL")).toBeInTheDocument();
    expect(screen.queryByText("Activities page")).toBeNull();
    expect(screen.getByTestId("where").textContent).toBe("/rewards");
    expect(userInfo).not.toHaveBeenCalled();
  });

  it("holds the page, and redirects nothing, while access is being checked", () => {
    state.me = { ...state.me, data: undefined, isPending: true };
    open("/rewards");
    expect(screen.getByRole("status")).toHaveTextContent("Checking your Rewards access…");
    expect(screen.getByTestId("where").textContent).toBe("/rewards");
    expect(screen.queryByText("Activities page")).toBeNull();
  });

  it("offers Retry when the check itself failed, rather than claiming no access", () => {
    state.me = { ...state.me, data: undefined, isError: true, error: new HttpError("/users/me", 503, "{}") };
    open("/rewards");
    expect(screen.getByText(/Couldn't check your Rewards access\./)).toBeInTheDocument();
    screen.getByRole("button", { name: "Retry" }).click();
    expect(refetch).toHaveBeenCalled();
    expect(screen.queryByText("Nothing here for you yet")).toBeNull();
  });

  it("treats a gateway 403 with no Rewards code as a failure, not a denial", () => {
    state.me = { ...state.me, data: undefined, isError: true, error: new HttpError("/users/me", 403, "Forbidden") };
    open("/rewards");
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("shows the shared no-access card to someone outside WSO2", () => {
    const denial = new HttpError("/users/me", 403, JSON.stringify({ message: "m", errorCode: "not_wso2" }));
    state.me = { ...state.me, data: undefined, isError: true, error: denial };
    open("/rewards");
    expect(screen.getByText("Nothing here for you yet")).toBeInTheDocument();
    expect(screen.getByText("Rewards is for WSO2 employees.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });

  it("lands /rewards on Activities once allowed", async () => {
    open("/rewards");
    expect(await screen.findByRole("heading", { name: "Activities page" })).toBeInTheDocument();
    expect(screen.getByTestId("where").textContent).toBe("/rewards/activities");
  });

  it("asks who the caller is, from the shell, once it is configured", () => {
    open("/rewards/activities");
    expect(userInfo).toHaveBeenCalled();
  });
});

describe("the Rewards routes", () => {
  it("opens Activities", async () => {
    open("/rewards/activities");
    expect(await screen.findByRole("heading", { name: "Activities page" })).toBeInTheDocument();
  });

  it("opens New claim at claims/new, not as a claim number", async () => {
    open("/rewards/claims/new");
    expect(await screen.findByRole("heading", { name: "New claim page" })).toBeInTheDocument();
    expect(screen.queryByText("My claims page")).toBeNull();
  });

  it("opens My claims at claims", async () => {
    open("/rewards/claims");
    expect(await screen.findByRole("heading", { name: "My claims page" })).toBeInTheDocument();
  });

  it("opens My claims, for its drawer, at a claim number", async () => {
    open("/rewards/claims/RW-0012");
    expect(await screen.findByRole("heading", { name: "My claims page" })).toBeInTheDocument();
  });
});
