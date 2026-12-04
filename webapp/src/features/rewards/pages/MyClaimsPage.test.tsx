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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Link, MemoryRouter, Route, Routes, useLocation, useNavigationType } from "react-router";
import type {
  RewardsClaimApprover,
  RewardsClaimList,
  RewardsClaimStatus,
  RewardsClaimSummary,
} from "../api/rewardsTypes";
import { claimCounts, claimSummary } from "../testing/fixtures";
import { sentState } from "../util/claimView";

const http = vi.hoisted(() => ({ authedGet: vi.fn() }));

vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@hooks/useAsgardeoSub", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@hooks/useAsgardeoSub")>()),
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "sam" }, retry: vi.fn() }),
}));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isRewardsBackendConfigured: () => true,
}));
vi.mock("@api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@api/http")>()),
  authedGet: http.authedGet,
}));

import { HttpError } from "@api/http";
import { rewardsServiceUrls } from "@config/apiConfig";
import MyClaimsPage from "./MyClaimsPage";

const originalConfig = window.config;

/** A moment at noon on the viewer's own calendar date, so a test reads the same in every timezone. */
const noon = (year: number, month: number, day: number): string => new Date(year, month - 1, day, 12).toISOString();

const waitingLead = claimSummary({
  claimNo: "RW-0012",
  createdAt: noon(2027, 3, 3),
  dateCompleted: "2027-03-02",
});
const waitingOrganizer = claimSummary({
  claimNo: "RW-0010",
  activity: {
    id: "volunteer",
    name: "Take part in a CSR, community, environmental or blood donation activity",
    category: "Sustainability",
    subcategory: "Volunteering",
  },
  coins: 5,
  approver: { kind: "ORGANIZER", name: "Amaya Silva", house: null },
  createdAt: noon(2027, 2, 21),
  dateCompleted: "2027-02-20",
});
const approved = claimSummary({
  claimNo: "RW-0011",
  status: "APPROVED",
  coins: 5,
  decision: { outcome: "APPROVED", reason: null, byName: "Nimal Perera", at: noon(2027, 2, 14) },
  createdAt: noon(2027, 2, 11),
  dateCompleted: "2027-02-10",
});
const rejected = claimSummary({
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
const withdrawn = claimSummary({
  claimNo: "RW-0003",
  status: "WITHDRAWN",
  updatedAt: noon(2027, 1, 10),
  createdAt: noon(2027, 1, 9),
  dateCompleted: "2027-01-08",
});
const SIX = [waitingLead, waitingOrganizer, approved, rejected, withdrawn];

/** What the backend answers, which a test changes before the page asks. */
const server = { claims: SIX as readonly RewardsClaimSummary[], fail: undefined as Error | undefined };

/** GET /claims as the backend answers it: filtered, paged, counted over every claim. */
function list(url: string): RewardsClaimList {
  const params = new URLSearchParams(url.split("?")[1]);
  const status = params.get("status") as RewardsClaimStatus | null;
  const offset = Number(params.get("offset") ?? 0);
  const limit = Number(params.get("limit") ?? 50);
  const matching = server.claims.filter((c) => !status || c.status === status);
  const counts: Record<RewardsClaimStatus, number> = { ...claimCounts() };
  for (const c of server.claims) counts[c.status] += 1;
  return { items: matching.slice(offset, offset + limit), total: matching.length, counts };
}

const listCalls = () => http.authedGet.mock.calls.map(([url]) => String(url));

/** `count` waiting claims, newest first, numbered down from `count`. */
const many = (count: number): RewardsClaimSummary[] =>
  Array.from({ length: count }, (_, i) => claimSummary({ claimNo: `RW-${String(count - i).padStart(4, "0")}` }));

/** Holds the answer to the next request until the returned function is called. */
function holdNextList(): () => void {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  http.authedGet.mockImplementationOnce(async (url: string) => {
    await gate;
    return list(url);
  });
  return release;
}

/** The address the page is at, so a test can see what a click wrote to it. */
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
/** How the router last moved: POP for the first address, PUSH or REPLACE after. */
const how = (): string => screen.getByTestId("how").textContent ?? "";

function renderPage(path: string | { pathname: string; search: string; state: unknown } = "/rewards/claims") {
  // The app's own refetch defaults (AppWithConfig.tsx), so a hook's own `refetchOnMount` is what counts.
  const client = new QueryClient({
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
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Where />
        <Link to="/rewards/claims?sent=RW-0013">Send another</Link>
        <Routes>
          <Route path="/rewards/claims" element={<MyClaimsPage />}>
            <Route path=":claimNo" element={<p>The drawer would open here.</p>} />
          </Route>
          <Route path="/rewards/claims/new" element={<h1>New claim form</h1>} />
          <Route path="/rewards/activities" element={<h1>Activities</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

/** The table's body rows, once the claims are in. */
const rows = async () => {
  const table = await screen.findByRole("table", { name: "Your claims" });
  return within(table).getAllByRole("row").slice(1);
};
const rowOf = async (claimNo: string) => (await rows()).find((r) => within(r).queryByRole("link", { name: claimNo }))!;
const filter = (name: string | RegExp) => screen.getByRole("button", { name });
const chipIn = (row: HTMLElement) => within(row).getByText(/^(Waiting|Approved|Rejected|Withdrawn)$/);

beforeEach(() => {
  server.claims = SIX;
  server.fail = undefined;
  http.authedGet.mockReset().mockImplementation(async (url: string) => {
    if (server.fail) throw server.fail;
    if (!url.startsWith(rewardsServiceUrls.claims)) throw new Error(`Unexpected GET ${url}`);
    return list(url);
  });
  window.config = { ...(originalConfig ?? {}), ONE_WSO2_PREVIEW_FEATURES: { rewards: true } } as Window["config"];
});

afterEach(() => {
  window.config = originalConfig;
});

describe("MyClaimsPage", () => {
  it("has one h1, a help line, a New claim button and names the browser tab", async () => {
    renderPage();
    await rows();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "My claims" })).toBeInTheDocument();
    expect(screen.getByText(/Where each claim stands\./)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "New claim" })).toHaveAttribute("href", "/rewards/claims/new");
    expect(document.title).toMatch(/^My claims · Rewards/);
  });

  it("holds the page with a loading state until the claims arrive", async () => {
    renderPage();
    expect(screen.getByLabelText("Loading your claims")).toBeInTheDocument();
    await rows();
    expect(screen.queryByLabelText("Loading your claims")).not.toBeInTheDocument();
  });

  describe("the claims", () => {
    it("lists each claim with its activity, dates, coins, status and where it stands", async () => {
      renderPage();
      const row = await rowOf("RW-0012");
      expect(within(row).getByRole("link", { name: "RW-0012" })).toHaveAttribute("href", "/rewards/claims/RW-0012");
      expect(row).toHaveTextContent("Sent 3 Mar 2027");
      expect(row).toHaveTextContent("External certification passed (job-related)");
      expect(row).toHaveTextContent("Learning › Certifications");
      expect(row).toHaveTextContent("2 Mar 2027");
      expect(within(row).getByText("10")).toBeInTheDocument();
      expect(chipIn(row)).toHaveTextContent("Waiting");
      expect(row).toHaveTextContent("Waiting for your lead, Nimal Perera");
    });

    it("keeps the order the backend sends, newest first", async () => {
      renderPage();
      const numbers = (await rows()).map((r) => within(r).getAllByRole("link")[0].textContent);
      expect(numbers).toEqual(["RW-0012", "RW-0010", "RW-0011", "RW-0007", "RW-0003"]);
    });

    it("says who a claim waits for, by the approver the backend resolved", async () => {
      renderPage();
      expect(await rowOf("RW-0010")).toHaveTextContent("Waiting for the organizer, Amaya Silva");
    });

    it("says when a claim was approved", async () => {
      renderPage();
      const row = await rowOf("RW-0011");
      expect(chipIn(row)).toHaveTextContent("Approved");
      expect(row).toHaveTextContent("Approved 14 Feb 2027");
    });

    it("shows the reason a claim was rejected, in its own box", async () => {
      renderPage();
      const row = await rowOf("RW-0007");
      expect(chipIn(row)).toHaveTextContent("Rejected");
      expect(row).toHaveTextContent("Rejected by Nimal Perera on 6 Feb 2027");
      expect(row).toHaveTextContent("Reason: Certificate is not job-related");
      expect(within(row).getByText("Reason:")).toBeInTheDocument();
    });

    it("shows no reason box on a claim that was not rejected", async () => {
      renderPage();
      for (const claimNo of ["RW-0012", "RW-0011", "RW-0003"]) {
        expect(await rowOf(claimNo)).not.toHaveTextContent("Reason:");
      }
    });

    it("says when the caller withdrew a claim", async () => {
      renderPage();
      const row = await rowOf("RW-0003");
      expect(chipIn(row)).toHaveTextContent("Withdrawn");
      expect(row).toHaveTextContent("You withdrew it on 10 Jan 2027");
    });

    it("shows the hackathon a claim was for", async () => {
      server.claims = [claimSummary({ claimNo: "RW-0020", eventName: "Choreo Hack 2027" })];
      renderPage();
      expect(await rowOf("RW-0020")).toHaveTextContent("Choreo Hack 2027");
    });

    it("shows a claim's text as text, never as markup", async () => {
      server.claims = [claimSummary({ claimNo: "RW-0020", eventName: "<img src=x onerror=alert(1)>" })];
      renderPage();
      const row = await rowOf("RW-0020");
      expect(row).toHaveTextContent("<img src=x onerror=alert(1)>");
      expect(row.querySelector("img")).toBeNull();
    });

    it("shows no email address anywhere", async () => {
      renderPage();
      await rows();
      expect(document.body.textContent).not.toMatch(/@/);
    });

    it("scrolls sideways inside its own box, which a keyboard can reach", async () => {
      renderPage();
      await rows();
      const box = screen.getByRole("region", { name: "Your claims" });
      expect(box).toHaveAttribute("tabindex", "0");
      expect(within(box).getByRole("table", { name: "Your claims" })).toBeInTheDocument();
    });
  });

  describe("the status filter", () => {
    it("offers All and each state with its count, and presses All to begin with", async () => {
      renderPage();
      await rows();
      const group = screen.getByRole("group", { name: "Filter by status" });
      expect(within(group).getAllByRole("button").map((b) => b.textContent)).toEqual([
        "All 5",
        "Waiting 2",
        "Approved 1",
        "Rejected 1",
        "Withdrawn 1",
      ]);
      expect(filter("All 5")).toHaveAttribute("aria-pressed", "true");
      expect(filter("Waiting 2")).toHaveAttribute("aria-pressed", "false");
    });

    it("filters by a state, writes it to the address, and asks the backend for it", async () => {
      const user = renderPage();
      await rows();
      await user.click(filter("Waiting 2"));
      await waitFor(() => expect(where()).toBe("/rewards/claims?status=waiting"));
      await waitFor(async () => expect((await rows()).map((r) => r.textContent).join()).not.toMatch(/RW-0011/));
      expect(listCalls().some((url) => url.includes("status=WAITING"))).toBe(true);
      expect((await rows()).map((r) => within(r).getAllByRole("link")[0].textContent)).toEqual(["RW-0012", "RW-0010"]);
      expect(filter("Waiting 2")).toHaveAttribute("aria-pressed", "true");
      expect(filter("All 5")).toHaveAttribute("aria-pressed", "false");
    });

    it("keeps every count while one state is shown, as the backend counts every claim", async () => {
      const user = renderPage();
      await rows();
      await user.click(filter("Rejected 1"));
      await waitFor(() => expect(filter("Rejected 1")).toHaveAttribute("aria-pressed", "true"));
      expect(filter("All 5")).toBeInTheDocument();
      expect(filter("Waiting 2")).toBeInTheDocument();
      expect(filter("Approved 1")).toBeInTheDocument();
      expect(filter("Withdrawn 1")).toBeInTheDocument();
    });

    it("keeps the counts and the rows it has, dimmed, and hides Load more while another state loads", async () => {
      server.claims = many(60);
      const user = renderPage();
      expect(await rows()).toHaveLength(50);
      const region = () => screen.getByRole("region", { name: "Your claims" });
      expect(region()).toHaveAttribute("aria-busy", "false");
      expect(screen.getByRole("button", { name: "Load more" })).toBeInTheDocument();

      const release = holdNextList();
      await user.click(filter("Waiting 60"));
      await waitFor(() => expect(where()).toBe("/rewards/claims?status=waiting"));

      // Nothing has come back for Waiting yet, and the page has not gone blank or lost its counts.
      expect(screen.queryByLabelText("Loading your claims")).not.toBeInTheDocument();
      expect(filter("All 60")).toBeInTheDocument();
      expect(filter("Waiting 60")).toHaveAttribute("aria-pressed", "true");
      expect(within(region()).getAllByRole("row")).toHaveLength(51);
      expect(region()).toHaveAttribute("aria-busy", "true");
      expect(screen.queryByRole("button", { name: /Load more/ })).not.toBeInTheDocument();

      release();
      await waitFor(() => expect(region()).toHaveAttribute("aria-busy", "false"));
      expect(await rows()).toHaveLength(50);
      expect(screen.getByRole("button", { name: "Load more" })).toBeInTheDocument();
    });

    it("starts a state from its first fifty, not on from where All had got to", async () => {
      server.claims = many(60);
      const user = renderPage();
      await rows();
      await user.click(screen.getByRole("button", { name: "Load more" }));
      await waitFor(async () => expect(await rows()).toHaveLength(60));
      expect(listCalls()).toContain(`${rewardsServiceUrls.claims}?limit=50&offset=50`);

      await user.click(filter("Waiting 60"));
      await waitFor(() => expect(where()).toBe("/rewards/claims?status=waiting"));
      await waitFor(() =>
        expect(listCalls()).toContain(`${rewardsServiceUrls.claims}?status=WAITING&limit=50&offset=0`),
      );
      await waitFor(async () => expect(await rows()).toHaveLength(50));
      expect(listCalls().filter((url) => url.includes("status=WAITING"))).toEqual([
        `${rewardsServiceUrls.claims}?status=WAITING&limit=50&offset=0`,
      ]);
      expect(screen.getByRole("button", { name: "Load more" })).toBeInTheDocument();
    });

    it("goes back to All with a bare address", async () => {
      const user = renderPage("/rewards/claims?status=waiting");
      await rows();
      await user.click(filter("All 5"));
      await waitFor(() => expect(where()).toBe("/rewards/claims"));
      await waitFor(async () => expect(await rows()).toHaveLength(5));
    });

    it.each([
      ["waiting", "Waiting 2", "WAITING"],
      ["approved", "Approved 1", "APPROVED"],
      ["rejected", "Rejected 1", "REJECTED"],
      ["withdrawn", "Withdrawn 1", "WITHDRAWN"],
    ])("opens at ?status=%s with that filter pressed and only that state asked for", async (param, name, wire) => {
      renderPage(`/rewards/claims?status=${param}`);
      await rows();
      expect(filter(name)).toHaveAttribute("aria-pressed", "true");
      expect(listCalls()[0]).toContain(`status=${wire}`);
    });

    it("reads a status it does not know as All, without a word about it", async () => {
      renderPage("/rewards/claims?status=bogus");
      expect(await rows()).toHaveLength(5);
      expect(filter("All 5")).toHaveAttribute("aria-pressed", "true");
      expect(listCalls()[0]).not.toContain("status=");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("keeps the filter on each claim's link, so the list is as it was when the claim closes", async () => {
      renderPage("/rewards/claims?status=waiting");
      const row = await rowOf("RW-0012");
      expect(within(row).getByRole("link", { name: "RW-0012" })).toHaveAttribute(
        "href",
        "/rewards/claims/RW-0012?status=waiting",
      );
    });
  });

  describe("a claim opened over the list", () => {
    it("keeps the list on screen and shows what the claim's route renders below it", async () => {
      renderPage("/rewards/claims/RW-0012");
      expect(await rows()).toHaveLength(5);
      expect(screen.getByText("The drawer would open here.")).toBeInTheDocument();
    });

    it("keeps the list, and does not ask for it again, when a claim is opened", async () => {
      const user = renderPage();
      const row = await rowOf("RW-0012");
      const before = listCalls().length;
      await user.click(within(row).getByRole("link", { name: "RW-0012" }));
      expect(await screen.findByText("The drawer would open here.")).toBeInTheDocument();
      expect(where()).toBe("/rewards/claims/RW-0012");
      expect(await rows()).toHaveLength(5);
      expect(listCalls()).toHaveLength(before);
    });

    it("changes the filter without closing the claim", async () => {
      const user = renderPage("/rewards/claims/RW-0012");
      await rows();
      await user.click(filter("Waiting 2"));
      await waitFor(() => expect(where()).toBe("/rewards/claims/RW-0012?status=waiting"));
      expect(screen.getByText("The drawer would open here.")).toBeInTheDocument();
    });
  });

  describe("the sent banner", () => {
    it("says which claim was just sent, as a status that can be dismissed", async () => {
      const user = renderPage("/rewards/claims?sent=RW-0012");
      const banner = await screen.findByRole("status");
      expect(banner).toHaveTextContent("Claim RW-0012 sent.");
      await user.click(within(banner).getByRole("button", { name: "Dismiss" }));
      expect(screen.queryByText(/Claim RW-0012 sent\./)).not.toBeInTheDocument();
    });

    it("sent banner shows once", async () => {
      renderPage("/rewards/claims?sent=RW-0012");
      expect(await screen.findByText(/^Claim RW-0012 sent\./)).toBeInTheDocument();
      // The address no longer carries it ...
      await waitFor(() => expect(where()).toBe("/rewards/claims"));
      // ... so the banner stays while the page is open, but a reload finds none.
      expect(screen.getByText(/^Claim RW-0012 sent\./)).toBeInTheDocument();
      const reloadedAt = where();
      cleanup();
      renderPage(reloadedAt);
      await rows();
      expect(screen.queryByText(/sent\./)).not.toBeInTheDocument();
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });

    it("takes it out of the address with a replace, so back does not bring it again", async () => {
      renderPage("/rewards/claims?sent=RW-0012");
      await screen.findByText(/^Claim RW-0012 sent\./);
      await waitFor(() => expect(where()).toBe("/rewards/claims"));
      expect(how()).toBe("REPLACE");
    });

    it("keeps the filter when it takes the banner out of the address", async () => {
      renderPage("/rewards/claims?status=waiting&sent=RW-0012");
      expect(await screen.findByText(/^Claim RW-0012 sent\./)).toBeInTheDocument();
      await waitFor(() => expect(where()).toBe("/rewards/claims?status=waiting"));
      expect(filter("Waiting 2")).toHaveAttribute("aria-pressed", "true");
    });

    it("keeps a claim open when it takes the banner out of the address", async () => {
      renderPage("/rewards/claims/RW-0012?sent=RW-0012");
      await screen.findByText(/^Claim RW-0012 sent\./);
      await waitFor(() => expect(where()).toBe("/rewards/claims/RW-0012"));
    });

    it("announces a claim sent while the page is open, in place of the first", async () => {
      const user = renderPage("/rewards/claims?sent=RW-0012");
      await screen.findByText(/^Claim RW-0012 sent\./);
      await user.click(screen.getByRole("link", { name: "Send another" }));
      expect(await screen.findByText(/^Claim RW-0013 sent\./)).toBeInTheDocument();
      expect(screen.queryByText(/^Claim RW-0012 sent\./)).not.toBeInTheDocument();
      await waitFor(() => expect(where()).toBe("/rewards/claims"));
    });

    it("shows a claim number of more than four digits", async () => {
      renderPage("/rewards/claims?sent=RW-123456");
      expect(await screen.findByText(/^Claim RW-123456 sent\./)).toBeInTheDocument();
    });

    it("stays after the filter changes, until it is dismissed", async () => {
      const user = renderPage("/rewards/claims?sent=RW-0012");
      await screen.findByText(/^Claim RW-0012 sent\./);
      await rows();
      await user.click(filter("Waiting 2"));
      await waitFor(() => expect(where()).toBe("/rewards/claims?status=waiting"));
      expect(screen.getByText(/^Claim RW-0012 sent\./)).toBeInTheDocument();
    });

    it.each([
      ["no value", "/rewards/claims?sent="],
      ["something that is not a claim number", "/rewards/claims?sent=hello"],
      ["too few digits", "/rewards/claims?sent=RW-12"],
      ["a number with text after it", "/rewards/claims?sent=RW-0012%20now"],
      ["markup", "/rewards/claims?sent=%3Cb%3ERW-0012%3C%2Fb%3E"],
    ])("shows no banner for %s, and still takes it out of the address", async (_what, path) => {
      renderPage(path);
      await rows();
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
      expect(screen.queryByText(/sent\./)).not.toBeInTheDocument();
      await waitFor(() => expect(where()).toBe("/rewards/claims"));
    });

    describe("who the claim waits for", () => {
      const banner = () => screen.findByRole("status");
      const lead: RewardsClaimApprover = { kind: "LEAD", name: "Nimal Perera", house: null };
      const sentFrom = (claimNo: string, approver: RewardsClaimApprover, search = `?sent=${claimNo}`) => ({
        pathname: "/rewards/claims",
        search,
        state: sentState({ claimNo, approver }),
      });

      it.each<[string, RewardsClaimApprover, string]>([
        ["a lead", lead, "Claim RW-0013 sent. It is waiting for your lead, Nimal Perera."],
        [
          "People Operations",
          { kind: "PEOPLE_OPS", name: null, house: null },
          "Claim RW-0013 sent. It is waiting for People Operations.",
        ],
        [
          "a House organizer or People Operations",
          { kind: "HOUSE_OR_PEOPLE_OPS", name: null, house: "Phoenix" },
          "Claim RW-0013 sent. It is waiting for the Phoenix organizer or People Operations.",
        ],
        [
          "an organizer",
          { kind: "ORGANIZER", name: "Amaya Silva", house: null },
          "Claim RW-0013 sent. It is waiting for the organizer, Amaya Silva.",
        ],
      ])("says who it waits for when the send named %s", async (_what, approver, text) => {
        renderPage(sentFrom("RW-0013", approver));
        expect(await banner()).toHaveTextContent(text);
        expect((await banner()).textContent).toBe(text);
      });

      it("says it in the words of Where it stands, from one helper, so the two cannot drift", async () => {
        const approver: RewardsClaimApprover = { kind: "HOUSE_OR_PEOPLE_OPS", name: null, house: "Phoenix" };
        server.claims = [claimSummary({ claimNo: "RW-0013", approver })];
        renderPage(sentFrom("RW-0013", approver));
        const row = await rowOf("RW-0013");
        const stands = within(row).getByText(/^Waiting for /).textContent ?? "";
        expect((await banner()).textContent).toBe(
          `Claim RW-0013 sent. It is ${stands.replace(/^Waiting/, "waiting")}.`,
        );
      });

      it("keeps saying it after the address is cleaned, which drops the router state", async () => {
        renderPage(sentFrom("RW-0013", lead));
        await banner();
        await waitFor(() => expect(where()).toBe("/rewards/claims"));
        expect(screen.getByRole("status")).toHaveTextContent(
          "Claim RW-0013 sent. It is waiting for your lead, Nimal Perera.",
        );
      });

      it("keeps saying it while the filter changes, until it is dismissed", async () => {
        const user = renderPage(sentFrom("RW-0013", lead));
        await banner();
        await rows();
        await user.click(filter("Waiting 2"));
        await waitFor(() => expect(where()).toBe("/rewards/claims?status=waiting"));
        expect(screen.getByRole("status")).toHaveTextContent("It is waiting for your lead, Nimal Perera.");
      });

      it("takes the approver of the router state over the list's, which is as fresh or older", async () => {
        server.claims = [claimSummary({ claimNo: "RW-0013", approver: lead })];
        renderPage(sentFrom("RW-0013", { kind: "PEOPLE_OPS", name: null, house: null }));
        await rows();
        expect((await banner()).textContent).toBe("Claim RW-0013 sent. It is waiting for People Operations.");
      });

      it("falls back to the claim in the loaded list when there is no router state (a shared link)", async () => {
        // RW-0012 is in the list, waiting for its lead, and the address carries only its number.
        renderPage("/rewards/claims?sent=RW-0012");
        await rows();
        await waitFor(() =>
          expect(screen.getByRole("status").textContent).toBe(
            "Claim RW-0012 sent. It is waiting for your lead, Nimal Perera.",
          ),
        );
      });

      it("falls back to the organizer of the claim in the list", async () => {
        renderPage("/rewards/claims?sent=RW-0010");
        await rows();
        await waitFor(() =>
          expect(screen.getByRole("status").textContent).toBe(
            "Claim RW-0010 sent. It is waiting for the organizer, Amaya Silva.",
          ),
        );
      });

      it("says only that the claim was sent when no state or listed claim names an approver", async () => {
        renderPage("/rewards/claims?sent=RW-0099");
        await rows();
        expect((await banner()).textContent).toBe("Claim RW-0099 sent.");
      });

      it("says only that the claim was sent when the listed claim is no longer waiting", async () => {
        // RW-0011 was approved since: it waits for nobody, so naming its approver would be wrong.
        renderPage("/rewards/claims?sent=RW-0011");
        await rows();
        expect((await banner()).textContent).toBe("Claim RW-0011 sent.");
      });

      it("ignores router state that was left by the send of another claim", async () => {
        renderPage(sentFrom("RW-0013", lead, "?sent=RW-0099"));
        await rows();
        expect((await banner()).textContent).toBe("Claim RW-0099 sent.");
      });

      it("shows no email address, whatever the router state carries", async () => {
        const approver = { ...lead, email: "nimal@wso2.com" } as RewardsClaimApprover;
        renderPage(sentFrom("RW-0013", approver));
        await rows();
        expect((await banner()).textContent).not.toContain("@");
      });
    });

    it("shows none when nothing was sent", async () => {
      renderPage();
      await rows();
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });
  });

  describe("when there is nothing to list", () => {
    it("says there are no claims yet, and points to the activities", async () => {
      server.claims = [];
      const user = renderPage();
      expect(await screen.findByText("No claims yet")).toBeInTheDocument();
      expect(screen.queryByRole("table")).not.toBeInTheDocument();
      expect(screen.queryByRole("group", { name: "Filter by status" })).not.toBeInTheDocument();
      await user.click(screen.getByRole("link", { name: "Browse activities" }));
      expect(where()).toBe("/rewards/activities");
    });

    it("still says it for a filter when the caller has no claims at all", async () => {
      server.claims = [];
      renderPage("/rewards/claims?status=waiting");
      expect(await screen.findByText("No claims yet")).toBeInTheDocument();
    });

    it("says no claims have the state when the caller has some, but none in that state", async () => {
      server.claims = [waitingLead];
      renderPage("/rewards/claims?status=approved");
      expect(await screen.findByText("No claims with this status.")).toBeInTheDocument();
      expect(screen.queryByText("No claims yet")).not.toBeInTheDocument();
      expect(filter("Approved 0")).toHaveAttribute("aria-pressed", "true");
      expect(filter("All 1")).toBeInTheDocument();
    });

    it("keeps the sent banner above the empty state", async () => {
      server.claims = [];
      renderPage("/rewards/claims?sent=RW-0012");
      expect(await screen.findByText("No claims yet")).toBeInTheDocument();
      expect(screen.getByText(/^Claim RW-0012 sent\./)).toBeInTheDocument();
    });
  });

  describe("load more", () => {
    it("shows no Load more when every claim fits in the first page", async () => {
      renderPage();
      await rows();
      expect(screen.queryByRole("button", { name: /Load more/ })).not.toBeInTheDocument();
    });

    it("shows fifty, and Load more asks for the next page at offset=50", async () => {
      server.claims = many(60);
      const user = renderPage();
      expect(await rows()).toHaveLength(50);
      expect(listCalls()).toEqual([`${rewardsServiceUrls.claims}?limit=50&offset=0`]);
      await user.click(screen.getByRole("button", { name: "Load more" }));
      await waitFor(async () => expect(await rows()).toHaveLength(60));
      expect(listCalls()).toContain(`${rewardsServiceUrls.claims}?limit=50&offset=50`);
      expect(screen.queryByRole("button", { name: /Load more/ })).not.toBeInTheDocument();
    });

    it("keeps the state filter on the next page", async () => {
      server.claims = many(60);
      const user = renderPage("/rewards/claims?status=waiting");
      await rows();
      await user.click(screen.getByRole("button", { name: "Load more" }));
      await waitFor(() =>
        expect(listCalls()).toContain(`${rewardsServiceUrls.claims}?status=WAITING&limit=50&offset=50`),
      );
    });

    it("says it is loading while the next page comes, and cannot be pressed twice", async () => {
      server.claims = many(60);
      const user = renderPage();
      await rows();
      const release = holdNextList();
      await user.click(screen.getByRole("button", { name: "Load more" }));
      const pending = await screen.findByRole("button", { name: "Loading…" });
      expect(pending).toBeDisabled();
      release();
      await waitFor(async () => expect(await rows()).toHaveLength(60));
    });
  });

  describe("when the next page cannot be had", () => {
    it("keeps the claims it has, says so, and Retry asks for that page again", async () => {
      server.claims = Array.from({ length: 60 }, (_, i) =>
        claimSummary({ claimNo: `RW-${String(60 - i).padStart(4, "0")}` }),
      );
      const user = renderPage();
      await rows();
      http.authedGet.mockRejectedValueOnce(new HttpError(rewardsServiceUrls.claims, 403, "{}"));
      await user.click(screen.getByRole("button", { name: "Load more" }));
      const notice = await screen.findByRole("alert");
      expect(notice).toHaveTextContent("Couldn't load more claims.");
      expect(await rows()).toHaveLength(50);

      await user.click(within(notice).getByRole("button", { name: /Retry/ }));
      await waitFor(async () => expect(await rows()).toHaveLength(60));
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(listCalls().filter((url) => url.endsWith("offset=50"))).toHaveLength(2);
    });
  });

  describe("when the claims cannot be had", () => {
    it("says so, with Retry that asks again", async () => {
      server.fail = new HttpError(rewardsServiceUrls.claims, 403, JSON.stringify({ message: "Not for you." }));
      const user = renderPage();
      const notice = await screen.findByRole("alert");
      expect(notice).toHaveTextContent("Couldn't load your claims.");
      expect(screen.queryByRole("table")).not.toBeInTheDocument();

      server.fail = undefined;
      await user.click(within(notice).getByRole("button", { name: /Retry/ }));
      expect(await rows()).toHaveLength(5);
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("still shows the heading and the New claim button", async () => {
      server.fail = new HttpError(rewardsServiceUrls.claims, 403, "{}");
      renderPage();
      await screen.findByRole("alert");
      expect(screen.getByRole("heading", { level: 1, name: "My claims" })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "New claim" })).toBeInTheDocument();
    });
  });
});
