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
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation, useNavigate, useNavigationType } from "react-router";
import type { RewardsClaim, RewardsClaimList, RewardsClaimStatus } from "../api/rewardsTypes";
import { claim, claimCounts } from "../testing/fixtures";

const http = vi.hoisted(() => ({ authedGet: vi.fn(), authedPost: vi.fn() }));

vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@hooks/useAsgardeoSub", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@hooks/useAsgardeoSub")>()),
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "sam" }, retry: vi.fn() }),
}));
vi.mock("@config/previewFeatures", () => ({ isPreviewEnabled: () => true }));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isRewardsBackendConfigured: () => true,
}));
vi.mock("@api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@api/http")>()),
  authedGet: http.authedGet,
  authedPost: http.authedPost,
}));

import { rewardsServiceUrls } from "@config/apiConfig";
import MyClaimsPage from "../pages/MyClaimsPage";
import ClaimDrawerRoute from "./ClaimDrawerRoute";

/** A moment at noon on the viewer's own calendar date, so a test reads the same in every timezone. */
const noon = (year: number, month: number, day: number): string => new Date(year, month - 1, day, 12).toISOString();

const ACTIVITY = "External certification passed (job-related)";

const waiting = claim({ claimNo: "RW-0012", createdAt: noon(2027, 3, 3), dateCompleted: "2027-03-02" });
const rejected = claim({
  claimNo: "RW-0007",
  status: "REJECTED",
  decision: {
    outcome: "REJECTED",
    reason: "Certificate is not job-related",
    byName: "Nimal Perera",
    at: noon(2027, 2, 6),
  },
  createdAt: noon(2027, 1, 29),
  dateCompleted: "2027-01-28",
});

/** What the backend holds, which GET /claims and GET /claims/{claimNo} answer from. */
const server = { claims: [] as RewardsClaim[] };

/** GET /claims, filtered and counted over every claim. */
function list(url: string): RewardsClaimList {
  const status = new URLSearchParams(url.split("?")[1]).get("status") as RewardsClaimStatus | null;
  const counts = { ...claimCounts() };
  for (const c of server.claims) counts[c.status] += 1;
  const items = server.claims.filter((c) => !status || c.status === status);
  return { items, total: items.length, counts };
}

const listCalls = () => http.authedGet.mock.calls.map(([url]) => String(url)).filter((url) => url.includes("?"));
const claimCalls = () => http.authedGet.mock.calls.map(([url]) => String(url)).filter((url) => !url.includes("?"));

function Where() {
  const { pathname, search } = useLocation();
  return (
    <>
      <div data-testid="where">{`${pathname}${search}`}</div>
      <div data-testid="how">{useNavigationType()}</div>
    </>
  );
}
const where = (): string => screen.getByTestId("where").textContent ?? "";

/** A client with the app's refetch defaults (AppWithConfig.tsx), so a hook's own `refetchOnMount` is what counts. */
const newClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        refetchOnMount: false,
        retry: false,
        retryDelay: 0,
      },
    },
  });

/** The browser's Back button. */
function BackButton() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => void navigate(-1)}>
      Browser back
    </button>
  );
}
const back = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("button", { name: "Browser back", hidden: true }));

/** `path` is where the person is; `before` are the addresses they came from, so Back has somewhere to go. */
function renderAt(path: string, before: string[] = []) {
  render(
    <QueryClientProvider client={newClient()}>
      <MemoryRouter initialEntries={[...before, path]} initialIndex={before.length}>
        <Where />
        <BackButton />
        <Routes>
          <Route path="/start" element={<h1>Where they came from</h1>} />
          <Route path="/rewards/claims" element={<MyClaimsPage />}>
            <Route path=":claimNo" element={<ClaimDrawerRoute />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

/** The claim's link in the list, which is behind the open drawer once it opens. */
const linkTo = async (claimNo: string) => screen.findByRole("link", { name: claimNo });
const drawer = () => screen.findByRole("dialog", { name: ACTIVITY });
const noDrawer = () => expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

beforeEach(() => {
  server.claims = [waiting, rejected];
  http.authedGet.mockReset().mockImplementation(async (url: string) => {
    if (url.includes("?")) return list(url);
    const found = server.claims.find((c) => url === rewardsServiceUrls.claim(c.claimNo));
    if (!found) throw new Error(`Unexpected GET ${url}`);
    return found;
  });
  http.authedPost.mockReset().mockImplementation(async (url: string) => {
    const index = server.claims.findIndex((c) => url === rewardsServiceUrls.claimWithdrawal(c.claimNo));
    if (index < 0) throw new Error(`Unexpected POST ${url}`);
    server.claims = server.claims.map((c, i) => (i === index ? { ...c, status: "WITHDRAWN" } : c));
    return server.claims[index];
  });
});

describe("ClaimDrawerRoute", () => {
  it("opens the claim over the list from its link, keeping the list's filter in the address", async () => {
    const user = renderAt("/rewards/claims?status=rejected");
    await user.click(await linkTo("RW-0007"));
    expect(await drawer()).toBeInTheDocument();
    expect(where()).toBe("/rewards/claims/RW-0007?status=rejected");
    expect(claimCalls()).toEqual([rewardsServiceUrls.claim("RW-0007")]);
  });

  it("opens straight from an address with a claim number, with the list under it", async () => {
    renderAt("/rewards/claims/RW-0012");
    expect(await drawer()).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "My claims", hidden: true })).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Your claims", hidden: true })).toBeInTheDocument();
  });

  it("closes a claim opened from the list by stepping back, with the filter kept and no entry left over", async () => {
    const user = renderAt("/rewards/claims?status=rejected", ["/start"]);
    await user.click(await linkTo("RW-0007"));
    await drawer();
    expect(screen.getByTestId("how")).toHaveTextContent("PUSH");

    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(where()).toBe("/rewards/claims?status=rejected");
    expect(screen.getByTestId("how")).toHaveTextContent("POP");
    noDrawer();
    // The list never went away, so it was not asked for again.
    expect(listCalls()).toHaveLength(1);

    // History is [start, list]: one Back from here leaves My claims, rather than landing on the list again.
    await back(user);
    expect(where()).toBe("/start");
    expect(await screen.findByRole("heading", { name: "Where they came from" })).toBeInTheDocument();
  });

  it("closes a claim opened by its address by replacing the entry, so Back leaves My claims", async () => {
    const user = renderAt("/rewards/claims/RW-0007?status=rejected", ["/start"]);
    await drawer();
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(where()).toBe("/rewards/claims?status=rejected");
    expect(screen.getByTestId("how")).toHaveTextContent("REPLACE");
    noDrawer();

    await back(user);
    expect(where()).toBe("/start");
  });

  it("steps back on Escape too, as Close does", async () => {
    const user = renderAt("/rewards/claims?status=waiting", ["/start"]);
    await user.click(await linkTo("RW-0012"));
    await drawer();
    await user.keyboard("{Escape}");
    expect(where()).toBe("/rewards/claims?status=waiting");
    expect(screen.getByTestId("how")).toHaveTextContent("POP");
    await back(user);
    expect(where()).toBe("/start");
  });

  it("keeps a filter changed while the claim was open when it closes, rather than stepping back past it", async () => {
    const user = renderAt("/rewards/claims", ["/start"]);
    await user.click(await linkTo("RW-0012"));
    await drawer();
    // Changing the filter replaces the entry, and that entry no longer says the claim came from the list.
    await user.click(
      within(screen.getByRole("group", { name: "Filter by status", hidden: true })).getByRole("button", {
        name: /^Waiting/,
        hidden: true,
      }),
    );
    await waitFor(() => expect(where()).toBe("/rewards/claims/RW-0012?status=waiting"));

    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(where()).toBe("/rewards/claims?status=waiting");
    expect(screen.getByTestId("how")).toHaveTextContent("REPLACE");
    noDrawer();
  });

  it("closes back to a bare list when there was no filter, and drops a status it does not know", async () => {
    const user = renderAt("/rewards/claims/RW-0012?status=bogus");
    await drawer();
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(where()).toBe("/rewards/claims");
  });

  it("closes with Escape", async () => {
    const user = renderAt("/rewards/claims?status=waiting");
    await user.click(await linkTo("RW-0012"));
    await drawer();
    await user.keyboard("{Escape}");
    expect(where()).toBe("/rewards/claims?status=waiting");
    noDrawer();
  });

  it("gives focus back to the claim link that opened it", async () => {
    const user = renderAt("/rewards/claims");
    const link = await linkTo("RW-0012");
    await user.click(link);
    const dialog = await drawer();
    expect(dialog).toContainElement(document.activeElement as HTMLElement);

    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(link).toHaveFocus());
  });

  it("names the browser tab after the claim while it is open, and after the list once it closes", async () => {
    const user = renderAt("/rewards/claims");
    await user.click(await linkTo("RW-0012"));
    await drawer();
    expect(document.title).toBe("RW-0012 · Rewards · One App");

    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(document.title).toBe("My claims · Rewards · One App");
  });

  it("says a claim number that is not one isn't, over the list, and asks for no claim", async () => {
    const user = renderAt("/rewards/claims/RW-12x?status=waiting");
    expect(await screen.findByText("RW-12x isn't a claim number.")).toBeInTheDocument();
    expect(await screen.findByRole("table", { name: "Your claims", hidden: true })).toBeInTheDocument();
    expect(claimCalls()).toEqual([]);

    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(where()).toBe("/rewards/claims?status=waiting");
  });

  it("withdraws from the drawer and the list underneath follows", async () => {
    const user = renderAt("/rewards/claims?status=waiting");
    await user.click(await linkTo("RW-0012"));
    await drawer();
    await user.click(screen.getByRole("button", { name: "Withdraw claim" }));
    await user.click(screen.getByRole("button", { name: "Withdraw" }));

    expect(await screen.findByText(/You withdrew this claim on/)).toBeInTheDocument();
    await waitFor(() => expect(listCalls().length).toBeGreaterThan(1));

    await user.click(screen.getByRole("button", { name: "Close" }));
    // The waiting list asked again, and the claim that left it is no longer there.
    await waitFor(() => expect(screen.queryByRole("link", { name: "RW-0012" })).not.toBeInTheDocument());
    const filters = screen.getByRole("group", { name: "Filter by status" });
    expect(within(filters).getByRole("button", { name: /^Withdrawn 1/ })).toBeInTheDocument();
  });
});
