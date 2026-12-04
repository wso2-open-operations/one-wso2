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
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import type { RewardsCatalog, RewardsLimit, RewardsMe } from "../api/rewardsTypes";
import { claim, employee, evidenceUpload, fullCatalog, limit, me, wallet } from "../testing/fixtures";

const http = vi.hoisted(() => ({
  authedGet: vi.fn(),
  authedPost: vi.fn(),
  authedPostForm: vi.fn(),
  authedDelete: vi.fn(),
}));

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
  authedPost: http.authedPost,
  authedPostForm: http.authedPostForm,
  authedDelete: http.authedDelete,
}));

import { HttpError } from "@api/http";
import { rewardsServiceUrls } from "@config/apiConfig";
import * as claimForm from "../util/claimForm";
import NewClaimPage from "./NewClaimPage";

const originalConfig = window.config;

/** What the backend answers, which a test changes before the page asks. */
const server = {
  me: me() as RewardsMe,
  catalog: fullCatalog() as RewardsCatalog | Promise<RewardsCatalog>,
  catalogFails: false,
  wallets: [wallet()],
  limits: {} as Record<number, RewardsLimit[]>,
  /** Overrides `limits` when a test needs an answer that changes between asks. */
  limitsFor: undefined as ((year: number) => RewardsLimit[]) | undefined,
  employees: [employee()],
};

function answer(url: string): unknown {
  const [path, query = ""] = url.split("?");
  const params = new URLSearchParams(query);
  switch (path) {
    case rewardsServiceUrls.catalog:
      if (server.catalogFails) throw new HttpError(url, 403, JSON.stringify({ message: "Not for you." }));
      return server.catalog;
    case rewardsServiceUrls.me:
      return server.me;
    case rewardsServiceUrls.wallets:
      return server.wallets;
    case rewardsServiceUrls.limits:
      return server.limitsFor?.(Number(params.get("year"))) ?? server.limits[Number(params.get("year"))] ?? [];
    case rewardsServiceUrls.employees:
      return server.employees;
    default:
      throw new Error(`Unexpected GET ${url}`);
  }
}

const calls = (url: string) => http.authedGet.mock.calls.filter(([called]) => String(called).split("?")[0] === url);
const limitYears = () => calls(rewardsServiceUrls.limits).map(([url]) => String(url).split("year=")[1]);

/** The address the page is at, so a test can see where a send took it. */
function Where() {
  const { pathname, search, state } = useLocation();
  return (
    <>
      <div data-testid="where">{`${pathname}${search}`}</div>
      <div data-testid="state">{JSON.stringify(state)}</div>
    </>
  );
}
const where = (): string => screen.getByTestId("where").textContent ?? "";
/** The router state the last move carried, as JSON. */
const stateOf = (): unknown => JSON.parse(screen.getByTestId("state").textContent || "null");

const NEW = "/rewards/claims/new";
const CERT = `${NEW}?activity=external-certification`;

let client: QueryClient;
function renderPage(path = NEW) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Where />
        <Routes>
          <Route path={NEW} element={<NewClaimPage />} />
          <Route path="/rewards/claims" element={<h1>My claims</h1>} />
          <Route path="/rewards/claims/:claimNo" element={<h1>One claim</h1>} />
          <Route path="/rewards/activities" element={<h1>Activities</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return userEvent.setup({ applyAccept: false });
}

const combo = (name: string) => screen.getByRole("combobox", { name });
const submit = () => screen.getByRole("button", { name: /^(Submit claim|Sending…)$/ });
const date = () => screen.getByLabelText(/Date completed/) as HTMLInputElement;
const setDate = (value: string) => fireEvent.change(date(), { target: { value } });
const note = () => screen.getByLabelText(/What should the approver know\?/);
const chooser = () => screen.getByLabelText("Choose evidence files");
const pdf = (name = "certificate.pdf") => new File(["x"], name, { type: "application/pdf" });

/** Open a select and choose one of its options. */
async function pick(user: ReturnType<typeof userEvent.setup>, select: string, option: string | RegExp) {
  await user.click(combo(select));
  await user.click(await screen.findByRole("option", { name: option }));
}

/** The form once the catalog and the wallets are in. */
const formReady = () => screen.findByRole("combobox", { name: "Wallet" });

/** A date, one link and a note: everything a valid claim for a lead-approved activity still needs. */
async function fillValid(user: ReturnType<typeof userEvent.setup>) {
  setDate("2026-12-02");
  await user.click(screen.getByLabelText("Link 1"));
  await user.paste("https://example.com/badge/123");
  await user.click(note());
  await user.paste("Passed the exam on the first attempt.");
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const TOO_LONG = "note must be 500 characters or fewer";
const failure = (status: number, body: unknown) =>
  new HttpError(rewardsServiceUrls.claims, status, JSON.stringify(body));

beforeEach(() => {
  window.config = { ...(originalConfig ?? {}), ONE_WSO2_PREVIEW_FEATURES: { rewards: true } } as Window["config"];
  // 10 Jan 2027: after the launch date of the fixtures (1 Dec 2026), so a date either side of New Year is one the
  // form takes. Only the clock's date is faked, so timers and the debounce run as they do.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2027, 0, 10, 12));
  server.me = me();
  server.catalog = fullCatalog();
  server.catalogFails = false;
  server.wallets = [wallet()];
  server.limits = {};
  server.limitsFor = undefined;
  server.employees = [employee()];
  http.authedGet.mockReset().mockImplementation(async (url: string) => answer(url));
  http.authedPost.mockReset().mockResolvedValue(claim({ claimNo: "RW-0012" }));
  http.authedPostForm.mockReset().mockImplementation(async (_url: string, _token: string, form: FormData) =>
    evidenceUpload({ id: "upload-1", fileName: (form.get("file") as File).name }),
  );
  http.authedDelete.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
  window.config = originalConfig;
});

describe("NewClaimPage", () => {
  describe("the page", () => {
    it("has one h1, names the browser tab, and has the five sections of the wireframe", async () => {
      renderPage(CERT);
      await formReady();
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      expect(screen.getByRole("heading", { level: 1, name: "New claim" })).toBeInTheDocument();
      expect(document.title).toMatch(/^New claim · Rewards/);
      expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
        "1. What did you do?",
        "2. When did you complete it?",
        "3. Evidence",
        "4. Note",
        "5. Where should the coins go?",
      ]);
      expect(screen.queryByText("This page is coming in the next update.")).not.toBeInTheDocument();
    });

    it("offers Submit claim, and Cancel and a back link to Activities", async () => {
      const user = renderPage(CERT);
      await formReady();
      expect(submit()).toHaveTextContent("Submit claim");
      expect(screen.getByRole("link", { name: "Cancel" })).toHaveAttribute("href", "/rewards/activities");
      await user.click(screen.getByRole("link", { name: "Activities" }));
      expect(where()).toBe("/rewards/activities");
    });

    it("is a form that does not let the browser judge it, so the Rewards copy is what shows", async () => {
      renderPage(CERT);
      await formReady();
      expect(submit().closest("form")).toHaveAttribute("novalidate");
    });

    it("shows a placeholder shaped like the form while the catalog loads, and no picker", () => {
      server.catalog = new Promise<RewardsCatalog>(() => {});
      renderPage(CERT);
      expect(screen.getByRole("status", { name: "Loading the claim form" })).toBeInTheDocument();
      expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    });

    it("says what failed, with Retry, when the catalog cannot be read", async () => {
      server.catalogFails = true;
      const user = renderPage(CERT);
      expect(await screen.findByText(/Couldn't load the activities\. Not for you\./)).toBeInTheDocument();
      expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
      server.catalogFails = false;
      await user.click(screen.getByRole("button", { name: "Retry" }));
      await formReady();
    });
  });

  describe("access", () => {
    it("says only current employees can claim, instead of the form, when HR says they cannot", async () => {
      server.me = me({ canClaim: false, employeeStatus: "Resigned", leadName: null, house: null });
      renderPage(CERT);
      expect(await screen.findByText("Only current employees can claim coins.")).toBeInTheDocument();
      expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Submit claim" })).not.toBeInTheDocument();
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      expect(calls(rewardsServiceUrls.wallets)).toHaveLength(0);
      expect(limitYears()).toEqual([]);
    });

    it("shows the form when HR could not be read, and says only 'Your lead'", async () => {
      server.me = me({
        hrAvailable: false,
        employeeStatus: null,
        canClaim: null,
        leadName: null,
        house: null,
      });
      renderPage(CERT);
      await formReady();
      expect(screen.getByText(/Approved by:/).parentElement).toHaveTextContent("Approved by: Your lead");
    });
  });

  describe("what did you do", () => {
    it("opens on the first category, sub-category and activity the shelf has to claim", async () => {
      renderPage();
      await formReady();
      expect(combo("Category")).toHaveTextContent("House");
      expect(combo("Sub-category")).toHaveTextContent("Roles");
      expect(combo("Activity")).toHaveTextContent("House Captain or Committee role (for the year)");
    });

    it("leaves the automatic Tenure category out, and says why", async () => {
      const user = renderPage();
      await formReady();
      await user.click(combo("Category"));
      const names = screen.getAllByRole("option").map((o) => o.textContent);
      expect(names).toEqual(["House", "Learning", "Sustainability", "Culture", "Achievements"]);
      expect(screen.getByText("Tenure is added automatically, so it is not listed here.")).toBeInTheDocument();
    });

    it("prefill waits for the catalog: the pickers show ?activity= once it loads, not the first one", async () => {
      const catalog = deferred<RewardsCatalog>();
      server.catalog = catalog.promise;
      renderPage(`${NEW}?activity=hackathon-win`);
      // The catalog is pending: nothing is picked, and in particular the first activity is not.
      await waitFor(() => expect(calls(rewardsServiceUrls.catalog)).toHaveLength(1));
      expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
      expect(screen.queryByText("House Captain or Committee role (for the year)")).not.toBeInTheDocument();

      catalog.resolve(fullCatalog());
      await formReady();
      expect(combo("Category")).toHaveTextContent("Learning");
      expect(combo("Sub-category")).toHaveTextContent("Hackathons");
      expect(combo("Activity")).toHaveTextContent("Win a hackathon");
      expect(screen.getByText("10 coins")).toBeInTheDocument();
    });

    it.each([
      ["an unknown id", "no-such-activity"],
      ["an automatic activity", "tenure-anniversary"],
    ])("ignores %s in ?activity= and opens on the first activity", async (_what, id) => {
      renderPage(`${NEW}?activity=${id}`);
      await formReady();
      expect(combo("Category")).toHaveTextContent("House");
      expect(combo("Activity")).toHaveTextContent("House Captain or Committee role (for the year)");
    });

    it("applies ?activity= once: a later catalog refetch does not put the pickers back", async () => {
      const user = renderPage(`${NEW}?activity=hackathon-win`);
      await formReady();
      await pick(user, "Category", "Culture");
      expect(combo("Activity")).toHaveTextContent("Onboarding buddy");
      await client.invalidateQueries({ queryKey: ["rewards", "sam", "catalog"] });
      await waitFor(() => expect(calls(rewardsServiceUrls.catalog).length).toBeGreaterThan(1));
      expect(combo("Category")).toHaveTextContent("Culture");
      expect(combo("Activity")).toHaveTextContent("Onboarding buddy");
    });

    it("changing the category resets the sub-category and the activity to their first", async () => {
      const user = renderPage(`${NEW}?activity=hackathon-win`);
      await formReady();
      await pick(user, "Category", "Sustainability");
      expect(combo("Sub-category")).toHaveTextContent("Volunteering");
      expect(combo("Activity")).toHaveTextContent("Take part in a CSR, community, environmental or blood donation");
    });

    it("changing the sub-category resets the activity to its first, and leaves the category", async () => {
      const user = renderPage(`${NEW}?activity=hackathon-win`);
      await formReady();
      await pick(user, "Category", "Sustainability");
      await pick(user, "Sub-category", "Mentoring");
      expect(combo("Category")).toHaveTextContent("Sustainability");
      expect(combo("Activity")).toHaveTextContent("Mentor students or a community group");
    });

    it("lists only the activities of the sub-category, and picking one changes what it earns", async () => {
      const user = renderPage(`${NEW}?activity=hackathon-take-part`);
      await formReady();
      expect(screen.getByText("8 coins")).toBeInTheDocument();
      await pick(user, "Activity", "Win a hackathon");
      expect(screen.getByText("10 coins")).toBeInTheDocument();
    });

    it("shows what it earns, who approves and the limit, in the earn panel", async () => {
      renderPage(CERT);
      await formReady();
      expect(screen.getByText("10 coins")).toBeInTheDocument();
      expect(screen.getByText(/Approved by:/).parentElement).toHaveTextContent("Approved by: Your lead, Nimal Perera");
      expect(screen.getByText(/Limit:/).parentElement).toHaveTextContent("Limit: No yearly limit");
    });

    it("names the House for an activity a House organizer approves", async () => {
      renderPage();
      await formReady();
      expect(screen.getByText(/Approved by:/).parentElement).toHaveTextContent(
        "Approved by: The Phoenix organizer or People Operations",
      );
    });
  });

  describe("the hackathon name", () => {
    it("is asked for by hackathon activities only, with its help", async () => {
      const user = renderPage(CERT);
      await formReady();
      expect(screen.queryByLabelText(/Hackathon name/)).not.toBeInTheDocument();
      await pick(user, "Category", "Learning");
      expect(screen.queryByLabelText(/Hackathon name/)).not.toBeInTheDocument();
      await pick(user, "Sub-category", "Hackathons");
      expect(screen.getByLabelText(/Hackathon name/)).toBeInTheDocument();
      const help = "One claim per hackathon. Use the event's official name. If you won, claim Win a hackathon only.";
      expect(screen.getByText(help)).toBeInTheDocument();
    });

    it("is required for a hackathon, in Rewards' words, whatever the browser's own validation says", async () => {
      const user = renderPage(`${NEW}?activity=hackathon-win`);
      await formReady();
      await fillValid(user);
      await user.click(submit());
      expect(await screen.findByText("Enter the hackathon's name.")).toBeInTheDocument();
      expect(screen.getByLabelText(/Hackathon name/)).toHaveFocus();
      expect(http.authedPost).not.toHaveBeenCalled();
    });

    it("sends it, trimmed, with a hackathon claim", async () => {
      const user = renderPage(`${NEW}?activity=hackathon-win`);
      await formReady();
      await fillValid(user);
      await user.type(screen.getByLabelText(/Hackathon name/), "  WSO2 Hackathon 2027 ");
      await user.click(submit());
      await waitFor(() => expect(http.authedPost).toHaveBeenCalledTimes(1));
      expect(http.authedPost.mock.calls[0][2]).toMatchObject({
        activityId: "hackathon-win",
        eventName: "WSO2 Hackathon 2027",
      });
    });

    it("is not required, and not sent, for another activity, even after a hackathon name was typed", async () => {
      const user = renderPage(`${NEW}?activity=hackathon-win`);
      await formReady();
      await user.type(screen.getByLabelText(/Hackathon name/), "WSO2 Hackathon 2027");
      await pick(user, "Sub-category", "Certifications");
      await fillValid(user);
      await user.click(submit());
      await waitFor(() => expect(http.authedPost).toHaveBeenCalledTimes(1));
      const sent = http.authedPost.mock.calls[0][2];
      expect(sent.activityId).toBe("external-certification");
      expect(sent).not.toHaveProperty("eventName");
    });
  });

  describe("an organizer", () => {
    const approver = () => screen.getByText(/Approved by:/).parentElement;

    it("is offered for an activity that takes one, and is optional", async () => {
      const user = renderPage(`${NEW}?activity=volunteer`);
      await formReady();
      expect(screen.getByRole("combobox", { name: "Organizer" })).toBeInTheDocument();
      expect(approver()).toHaveTextContent("Approved by: People Operations");
      await fillValid(user);
      await user.click(submit());
      await waitFor(() => expect(http.authedPost).toHaveBeenCalledTimes(1));
      expect(http.authedPost.mock.calls[0][2]).not.toHaveProperty("organizerEmail");
    });

    it("is not offered for an activity that takes none", async () => {
      renderPage(CERT);
      await formReady();
      expect(screen.queryByRole("combobox", { name: "Organizer" })).not.toBeInTheDocument();
    });

    it("names the person picked as the approver, and sends their email", async () => {
      const user = renderPage(`${NEW}?activity=volunteer`);
      await formReady();
      await user.type(screen.getByRole("combobox", { name: "Organizer" }), "kam");
      await user.click(await screen.findByRole("option", { name: /Kamal Silva/ }));
      expect(approver()).toHaveTextContent("Approved by: The organizer you name below");
      await fillValid(user);
      await user.click(submit());
      await waitFor(() => expect(http.authedPost).toHaveBeenCalledTimes(1));
      expect(http.authedPost.mock.calls[0][2].organizerEmail).toBe("kamal.silva@wso2.com");
    });
  });

  describe("the date and the limit", () => {
    it("takes dates from the launch date, or the claim window if later, to today", async () => {
      renderPage(CERT);
      await formReady();
      expect(date()).toHaveAttribute("min", "2026-12-01");
      expect(date()).toHaveAttribute("max", "2027-01-10");
      expect(screen.getByText("On or after 1 Dec 2026, when Rewards launched. Not in the future.")).toBeInTheDocument();
    });

    it("stays inside the window when that is later than the launch", async () => {
      server.catalog = fullCatalog({ claimWindowDays: 30 });
      renderPage(CERT);
      await formReady();
      expect(date()).toHaveAttribute("min", "2026-12-11");
    });

    it("limit follows the date's year: December asks for 2026, January for 2027", async () => {
      server.limits = {
        2026: [limit({ activityId: "house-role", maxPerYear: 1, used: 1 })],
        2027: [limit({ activityId: "house-role", maxPerYear: 1, used: 0 })],
      };
      renderPage();
      await formReady();
      // No date yet: the year of the browser's today, which the faked clock says is 2027.
      await waitFor(() => expect(limitYears()).toEqual(["2027"]));
      expect(await screen.findByText(/0 of 1 used in 2027/)).toBeInTheDocument();

      setDate("2026-12-31");
      await waitFor(() => expect(limitYears()).toContain("2026"));
      expect(await screen.findByText(/1 of 1 used in 2026/)).toBeInTheDocument();

      setDate("2027-01-02");
      await waitFor(() => expect(screen.getByText(/0 of 1 used in 2027/)).toBeInTheDocument());
      expect(screen.queryByText(/1 of 1 used in 2026/)).not.toBeInTheDocument();
    });

    it("asks for no year the backend would refuse, while a date is half typed", async () => {
      renderPage();
      await formReady();
      await waitFor(() => expect(limitYears()).toEqual(["2027"]));
      setDate("");
      expect(limitYears()).toEqual(["2027"]);
    });

    it("a date before launch blocks Send, with the Rewards copy under the date", async () => {
      const user = renderPage(CERT);
      await formReady();
      await fillValid(user);
      setDate("2026-11-15");
      const copy =
        "Pick a date on or after 1 Dec 2026. That is when Rewards launched, and earlier activities do not earn coins.";
      expect(await screen.findByText(copy)).toBeInTheDocument();
      expect(date()).toBeInvalid();
      await user.click(submit());
      expect(http.authedPost).not.toHaveBeenCalled();
      expect(date()).toHaveFocus();
    });

    it("blocks a date in the future, which the picker would not offer but typing can reach", async () => {
      const user = renderPage(CERT);
      await formReady();
      await fillValid(user);
      setDate("2027-02-01");
      expect(await screen.findByText("The date cannot be in the future.")).toBeInTheDocument();
      await user.click(submit());
      expect(http.authedPost).not.toHaveBeenCalled();
    });

    it("a used limit blocks Send, and the earn panel says so with the Rewards copy", async () => {
      server.limits = { 2027: [limit({ activityId: "house-role", maxPerYear: 1, used: 1 })] };
      renderPage();
      await formReady();
      expect(await screen.findByText(/You have already claimed this for 2027 \(1 of 1\)\./)).toBeInTheDocument();
      expect(screen.getByText(/If a claim is rejected or withdrawn, you can claim again\./)).toBeInTheDocument();
      expect(submit()).toBeDisabled();
    });

    it("leaves Send on while a limit still has a slot", async () => {
      server.limits = { 2027: [limit({ activityId: "house-role", maxPerYear: 2, used: 1 })] };
      renderPage();
      await formReady();
      expect(await screen.findByText(/1 of 2 used in 2027/)).toBeInTheDocument();
      expect(submit()).toBeEnabled();
    });
  });

  describe("evidence and the note", () => {
    it("sends the ids of the finished uploads and the links that were typed", async () => {
      const user = renderPage(CERT);
      await formReady();
      setDate("2026-12-02");
      await user.type(note(), "Passed.");
      await user.upload(chooser(), pdf());
      await screen.findByText("Uploaded");
      await user.type(screen.getByLabelText("Link 1"), "https://example.com/a");
      await user.click(submit());
      await waitFor(() => expect(http.authedPost).toHaveBeenCalledTimes(1));
      expect(http.authedPost.mock.calls[0][2]).toMatchObject({
        evidenceIds: ["upload-1"],
        links: ["https://example.com/a"],
      });
    });

    it("keeps Send disabled while an upload is running, says why, and enables it once the file lands", async () => {
      const upload = deferred<ReturnType<typeof evidenceUpload>>();
      http.authedPostForm.mockReset().mockReturnValue(upload.promise);
      const user = renderPage(CERT);
      await formReady();
      await fillValid(user);
      await user.upload(chooser(), pdf());
      await screen.findByText("Uploading…");
      expect(submit()).toBeDisabled();
      expect(screen.getByText("Waiting for your files to finish uploading.")).toBeInTheDocument();
      expect(http.authedPost).not.toHaveBeenCalled();

      upload.resolve(evidenceUpload({ id: "upload-9" }));
      await waitFor(() => expect(submit()).toBeEnabled());
      expect(screen.queryByText("Waiting for your files to finish uploading.")).not.toBeInTheDocument();
    });

    it("keeps the waiting status in the page throughout, so a change of its text is announced", async () => {
      const upload = deferred<ReturnType<typeof evidenceUpload>>();
      http.authedPostForm.mockReset().mockReturnValue(upload.promise);
      const user = renderPage(CERT);
      await formReady();
      const waiting = document.getElementById(submit().getAttribute("aria-describedby") ?? "") as HTMLElement;
      expect(waiting).toHaveAttribute("role", "status");
      expect(waiting).toBeEmptyDOMElement();

      await user.upload(chooser(), pdf());
      await waitFor(() => expect(waiting).toHaveTextContent("Waiting for your files to finish uploading."));
      expect(waiting).toBeInTheDocument();

      upload.resolve(evidenceUpload({ id: "upload-9" }));
      await waitFor(() => expect(waiting).toBeEmptyDOMElement());
      expect(waiting).toBeInTheDocument();
      expect(document.getElementById(submit().getAttribute("aria-describedby") ?? "")).toBe(waiting);
    });

    it("asks for a file or a link, and for a note, in Rewards' words", async () => {
      const user = renderPage(CERT);
      await formReady();
      setDate("2026-12-02");
      await user.click(submit());
      expect(screen.getByText("Add at least one file or link.")).toBeInTheDocument();
      expect(screen.getByText("Add a note about what you did.")).toBeInTheDocument();
      expect(http.authedPost).not.toHaveBeenCalled();
    });

    it("refuses a link that is not https, under the links", async () => {
      const user = renderPage(CERT);
      await formReady();
      await fillValid(user);
      await user.clear(screen.getByLabelText("Link 1"));
      await user.type(screen.getByLabelText("Link 1"), "http://example.com");
      await user.click(submit());
      expect(await screen.findByText("Use a full link that starts with https://.")).toBeInTheDocument();
      expect(screen.getByLabelText("Link 1")).toHaveFocus();
      expect(http.authedPost).not.toHaveBeenCalled();
    });

    it("counts the note out of 500", async () => {
      const user = renderPage(CERT);
      await formReady();
      expect(screen.getByText("0 / 500")).toBeInTheDocument();
      await user.type(note(), "Passed.");
      expect(screen.getByText("7 / 500")).toBeInTheDocument();
    });

    it("refuses a note of more than 500 characters", async () => {
      const user = renderPage(CERT);
      await formReady();
      await fillValid(user);
      fireEvent.change(note(), { target: { value: "x".repeat(501) } });
      await user.click(submit());
      expect(await screen.findByText("Keep the note to 500 characters or fewer.")).toBeInTheDocument();
      expect(note()).toHaveFocus();
    });
  });

  describe("checking the form", () => {
    it("names every broken rule under its field and moves focus to the first one on the page", async () => {
      const user = renderPage(`${NEW}?activity=hackathon-win`);
      await formReady();
      await user.click(submit());
      expect(screen.getByText("Enter the hackathon's name.")).toBeInTheDocument();
      expect(screen.getByText("Pick the date you completed it.")).toBeInTheDocument();
      expect(screen.getByText("Add at least one file or link.")).toBeInTheDocument();
      expect(screen.getByText("Add a note about what you did.")).toBeInTheDocument();
      expect(screen.getByLabelText(/Hackathon name/)).toHaveFocus();
      expect(http.authedPost).not.toHaveBeenCalled();
    });

    it("focuses the date when it is the first broken rule", async () => {
      const user = renderPage(CERT);
      await formReady();
      await user.click(submit());
      expect(date()).toHaveFocus();
    });

    it("focuses the note when it is the only broken rule", async () => {
      const user = renderPage(CERT);
      await formReady();
      setDate("2026-12-02");
      await user.type(screen.getByLabelText("Link 1"), "https://example.com/a");
      await user.click(submit());
      expect(note()).toHaveFocus();
    });

    it("sends nothing while any rule is broken, even one the focus order does not list", async () => {
      // `activityId` is a key of the form's errors that no field of the page shows a message for or focuses.
      // A new object each time: the form adds to the one it is given.
      const rules = vi
        .spyOn(claimForm, "validateClaim")
        .mockImplementation(() => ({ activityId: "Pick an activity." }));
      try {
        const user = renderPage(CERT);
        await formReady();
        await fillValid(user);
        await user.click(submit());
        // The send goes out after the token is awaited, so a send that wrongly went ahead needs a moment to show.
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(rules).toHaveBeenCalled();
        expect(http.authedPost).not.toHaveBeenCalled();
        expect(where()).toBe(CERT);
        expect(submit()).toBeEnabled();
      } finally {
        rules.mockRestore();
      }
    });

    it("clears a message as soon as the rule is met", async () => {
      const user = renderPage(CERT);
      await formReady();
      await user.click(submit());
      expect(screen.getByText("Add a note about what you did.")).toBeInTheDocument();
      await user.type(note(), "Passed.");
      expect(screen.queryByText("Add a note about what you did.")).not.toBeInTheDocument();
    });

    it("shows nothing broken before the claimant has tried to send", async () => {
      renderPage(CERT);
      await formReady();
      expect(screen.queryByText("Add a note about what you did.")).not.toBeInTheDocument();
      expect(screen.queryByText("Pick the date you completed it.")).not.toBeInTheDocument();
      expect(screen.queryByText("Add at least one file or link.")).not.toBeInTheDocument();
    });
  });

  describe("the wallet", () => {
    it("preselects the default wallet, and sends it", async () => {
      const user = renderPage(CERT);
      expect(await formReady()).toHaveTextContent("Default wallet · …8F3A · 120 coins");
      await fillValid(user);
      await user.click(submit());
      await waitFor(() => expect(http.authedPost).toHaveBeenCalledTimes(1));
      expect(http.authedPost.mock.calls[0][2].walletAddress).toBe(wallet().walletAddress);
    });

    it("sends the wallet that was picked instead", async () => {
      const other = wallet({
        walletAddress: "0x22222222222222222222222222222222222221C7",
        balance: "30.00",
        defaultWallet: false,
      });
      server.wallets = [wallet(), other];
      const user = renderPage(CERT);
      await formReady();
      await pick(user, "Wallet", "Wallet …21C7 · 30 coins");
      await fillValid(user);
      await user.click(submit());
      await waitFor(() => expect(http.authedPost).toHaveBeenCalledTimes(1));
      expect(http.authedPost.mock.calls[0][2].walletAddress).toBe(other.walletAddress);
    });

    it("shows the no-wallet card instead of the form, and Check again asks for the wallets again", async () => {
      server.wallets = [];
      const user = renderPage(CERT);
      const card = await screen.findByRole("heading", { level: 2, name: "You need a wallet to claim coins" });
      expect(card).toBeInTheDocument();
      expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Submit claim" })).not.toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Browse activities" })).toHaveAttribute("href", "/rewards/activities");
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      expect(calls(rewardsServiceUrls.wallets)).toHaveLength(1);

      server.wallets = [wallet()];
      await user.click(screen.getByRole("button", { name: "Check again" }));
      expect(await formReady()).toHaveTextContent("Default wallet · …8F3A · 120 coins");
      expect(calls(rewardsServiceUrls.wallets)).toHaveLength(2);
      expect(screen.queryByText("You need a wallet to claim coins")).not.toBeInTheDocument();
    });

    it("keeps the card when Check again finds no wallet yet", async () => {
      server.wallets = [];
      const user = renderPage(CERT);
      await screen.findByText("You need a wallet to claim coins");
      await user.click(screen.getByRole("button", { name: "Check again" }));
      await waitFor(() => expect(calls(rewardsServiceUrls.wallets)).toHaveLength(2));
      expect(screen.getByText("You need a wallet to claim coins")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Check again" })).toBeEnabled();
    });

    it("says why when the wallets cannot be read, with Retry", async () => {
      http.authedGet.mockImplementation(async (url: string) => {
        if (url === rewardsServiceUrls.wallets) throw new HttpError(url, 403, JSON.stringify({ message: "Nope." }));
        return answer(url);
      });
      renderPage(CERT);
      expect(await screen.findByText(/Couldn't load your wallets\. Nope\./)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    });
  });

  describe("sending", () => {
    it("201 navigates to My claims with the claim number, and sends the body the backend takes", async () => {
      const user = renderPage(CERT);
      await formReady();
      await fillValid(user);
      await user.click(submit());
      await waitFor(() => expect(where()).toBe("/rewards/claims?sent=RW-0012"));
      expect(http.authedPost).toHaveBeenCalledTimes(1);
      const [url, token, body] = http.authedPost.mock.calls[0];
      expect(url).toBe(rewardsServiceUrls.claims);
      expect(token).toBe("token");
      expect(body).toEqual({
        clientRequestId: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/),
        activityId: "external-certification",
        dateCompleted: "2026-12-02",
        note: "Passed the exam on the first attempt.",
        walletAddress: wallet().walletAddress,
        evidenceIds: [],
        links: ["https://example.com/badge/123"],
      });
    });

    it("hands My claims the claim's approver, so its banner can say who the claim waits for", async () => {
      http.authedPost.mockResolvedValue(
        claim({ claimNo: "RW-0012", approver: { kind: "HOUSE_OR_PEOPLE_OPS", name: null, house: "Phoenix" } }),
      );
      const user = renderPage(CERT);
      await formReady();
      await fillValid(user);
      await user.click(submit());
      await waitFor(() => expect(where()).toBe("/rewards/claims?sent=RW-0012"));
      expect(stateOf()).toEqual({
        sentClaim: { claimNo: "RW-0012", approver: { kind: "HOUSE_OR_PEOPLE_OPS", name: null, house: "Phoenix" } },
      });
    });

    it("treats a 200, a replay of the first send, as sent too", async () => {
      http.authedPost.mockResolvedValue(claim({ claimNo: "RW-0007" }));
      const user = renderPage(CERT);
      await formReady();
      await fillValid(user);
      await user.click(submit());
      await waitFor(() => expect(where()).toBe("/rewards/claims?sent=RW-0007"));
    });

    it("marks the claim, the claims lists and the limits stale, and never seeds the detail cache", async () => {
      const user = renderPage(CERT);
      await formReady();
      const invalidate = vi.spyOn(client, "invalidateQueries");
      await fillValid(user);
      await user.click(submit());
      await waitFor(() => expect(where()).toBe("/rewards/claims?sent=RW-0012"));
      expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([
        ["rewards", "sam", "claim", "RW-0012"],
        ["rewards", "sam", "claims"],
        ["rewards", "sam", "limits"],
      ]);
      expect(client.getQueryData(["rewards", "sam", "claim", "RW-0012"])).toBeUndefined();
    });

    it("disables Send as 'Sending…' and locks the evidence while the claim goes, and sends it once", async () => {
      const sent = deferred<ReturnType<typeof claim>>();
      http.authedPost.mockReset().mockReturnValue(sent.promise);
      const user = renderPage(CERT);
      await formReady();
      setDate("2026-12-02");
      await user.type(note(), "Passed.");
      await user.upload(chooser(), pdf());
      await screen.findByText("Uploaded");
      await user.click(submit());
      expect(await screen.findByRole("button", { name: "Sending…" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Browse for files" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Remove certificate.pdf" })).toBeDisabled();
      // Enter in a field submits the form too; that must not send the claim a second time.
      fireEvent.submit(submit().closest("form") as HTMLFormElement);
      expect(http.authedPost).toHaveBeenCalledTimes(1);

      sent.resolve(claim({ claimNo: "RW-0012" }));
      await waitFor(() => expect(where()).toBe("/rewards/claims?sent=RW-0012"));
    });

    it("a network error then Retry sends the same clientRequestId, and is sent once it lands", async () => {
      http.authedPost.mockReset().mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValue(claim());
      const user = renderPage(CERT);
      await formReady();
      await fillValid(user);
      await user.click(submit());
      expect(await screen.findByText(/We couldn't reach Rewards\./)).toBeInTheDocument();
      expect(where()).toBe(NEW + "?activity=external-certification");
      expect(submit()).toHaveTextContent("Submit claim");
      expect(submit()).toBeEnabled();

      await user.click(screen.getByRole("button", { name: "Retry" }));
      await waitFor(() => expect(where()).toBe("/rewards/claims?sent=RW-0012"));
      expect(http.authedPost).toHaveBeenCalledTimes(2);
      const [first, second] = http.authedPost.mock.calls.map((c) => c[2]);
      expect(second.clientRequestId).toBe(first.clientRequestId);
      expect(second).toEqual(first);
    });

    it("keeps the same clientRequestId when Send is pressed again after a failure", async () => {
      http.authedPost
        .mockReset()
        .mockRejectedValueOnce(failure(503, { message: "Down.", errorCode: "hr_unavailable" }))
        .mockResolvedValue(claim());
      const user = renderPage(CERT);
      await formReady();
      await fillValid(user);
      await user.click(submit());
      expect(
        await screen.findByText("We can't check your employee record right now. Try again in a minute."),
      ).toBeInTheDocument();
      await user.click(submit());
      await waitFor(() => expect(where()).toBe("/rewards/claims?sent=RW-0012"));
      const [first, second] = http.authedPost.mock.calls.map((c) => c[2]);
      expect(second.clientRequestId).toBe(first.clientRequestId);
    });

    describe("the clientRequestId after a failed send", () => {
      const networkError = () => new TypeError("Failed to fetch");
      const ids = () => http.authedPost.mock.calls.map((c) => c[2].clientRequestId as string);

      /** A form whose first send is lost on the way, with the second answered. */
      async function afterLostSend() {
        http.authedPost.mockReset().mockRejectedValueOnce(networkError()).mockResolvedValue(claim());
        const user = renderPage(CERT);
        await formReady();
        await fillValid(user);
        await user.click(submit());
        await screen.findByText(/We couldn't reach Rewards\./);
        return user;
      }

      it("is kept by a Retry that changes nothing", async () => {
        const user = await afterLostSend();
        await user.click(screen.getByRole("button", { name: "Retry" }));
        await waitFor(() => expect(where()).toBe("/rewards/claims?sent=RW-0012"));
        expect(new Set(ids()).size).toBe(1);
      });

      it("is kept when only whitespace around the note changes, which the body does not carry", async () => {
        const user = await afterLostSend();
        await user.type(note(), "   ");
        await user.click(submit());
        await waitFor(() => expect(where()).toBe("/rewards/claims?sent=RW-0012"));
        expect(new Set(ids()).size).toBe(1);
      });

      it("is replaced when the note changes before the next send", async () => {
        const user = await afterLostSend();
        await user.type(note(), " I use it every day.");
        await user.click(submit());
        await waitFor(() => expect(where()).toBe("/rewards/claims?sent=RW-0012"));
        const [first, second] = ids();
        expect(second).not.toBe(first);
        expect(second).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
        expect(http.authedPost.mock.calls[1][2].note).toBe("Passed the exam on the first attempt. I use it every day.");
      });

      it.each([
        ["the date", () => setDate("2026-12-03")],
        [
          "a link",
          async (user: ReturnType<typeof userEvent.setup>) => {
            await user.type(screen.getByLabelText("Link 1"), "/a");
          },
        ],
        [
          "the evidence",
          async (user: ReturnType<typeof userEvent.setup>) => {
            await user.upload(chooser(), pdf());
            await screen.findByText("Uploaded");
          },
        ],
      ])("is replaced when %s is changed before the next send", async (_what, change) => {
        const user = await afterLostSend();
        await change(user);
        await user.click(submit());
        await waitFor(() => expect(where()).toBe("/rewards/claims?sent=RW-0012"));
        const [first, second] = ids();
        expect(second).not.toBe(first);
      });

      it("is replaced when another activity is picked, and then kept by the retry after that", async () => {
        http.authedPost
          .mockReset()
          .mockRejectedValueOnce(networkError())
          .mockRejectedValueOnce(networkError())
          .mockResolvedValue(claim());
        const user = renderPage(CERT);
        await formReady();
        await fillValid(user);
        await user.click(submit());
        await screen.findByText(/We couldn't reach Rewards\./);
        await pick(user, "Category", "Culture");
        await user.click(submit());
        await waitFor(() => expect(http.authedPost).toHaveBeenCalledTimes(2));
        await user.click(await screen.findByRole("button", { name: "Retry" }));
        await waitFor(() => expect(where()).toBe("/rewards/claims?sent=RW-0012"));
        const [first, second, third] = ids();
        expect(second).not.toBe(first);
        expect(third).toBe(second);
      });

      it("is replaced after a 2xx, and not made again for each press", async () => {
        const made = vi.spyOn(crypto, "randomUUID");
        try {
          const user = renderPage(CERT);
          await formReady();
          // One for the form, made on mount.
          expect(made).toHaveBeenCalledTimes(1);
          await fillValid(user);
          await user.click(submit());
          await waitFor(() => expect(where()).toBe("/rewards/claims?sent=RW-0012"));
          expect(made).toHaveBeenCalledTimes(2);
          expect(http.authedPost.mock.calls[0][2].clientRequestId).toBe(made.mock.results[0].value);
        } finally {
          made.mockRestore();
        }
      });
    });

    describe("when the backend refuses it", () => {
      it.each([
        [
          "date_outside_window",
          "This is older than 90 days. Claims must be sent within 90 days of the activity.",
          () => date(),
        ],
        ["invalid_link", "Use a full link that starts with https://.", () => screen.getByLabelText("Link 1")],
        ["note_too_long", TOO_LONG, () => note()],
        [
          "evidence_not_usable",
          "An upload is not yours, or is too old.",
          () => screen.getByRole("button", { name: "Browse for files" }),
        ],
      ])("400 %s puts the message on its field and moves focus there", async (errorCode, text, field) => {
        http.authedPost.mockReset().mockRejectedValue(failure(400, { message: text, errorCode }));
        const user = renderPage(CERT);
        await formReady();
        await fillValid(user);
        await user.click(submit());
        expect(await screen.findByText(text)).toBeInTheDocument();
        expect(field()).toHaveFocus();
        expect(where()).toContain(NEW);
      });

      it("400 event_name_required puts the message on the hackathon name, and focuses it", async () => {
        http.authedPost
          .mockReset()
          .mockRejectedValue(failure(400, { message: "eventName is required", errorCode: "event_name_required" }));
        const user = renderPage(`${NEW}?activity=hackathon-win`);
        await formReady();
        await fillValid(user);
        await user.type(screen.getByLabelText(/Hackathon name/), "WSO2 Hackathon 2027");
        await user.click(submit());
        expect(await screen.findByText("Enter the hackathon's name.")).toBeInTheDocument();
        expect(screen.getByLabelText(/Hackathon name/)).toHaveFocus();
      });

      it("400 organizer_not_found puts the message on the organizer, and focuses it", async () => {
        http.authedPost
          .mockReset()
          .mockRejectedValue(failure(400, { message: "No such person.", errorCode: "organizer_not_found" }));
        const user = renderPage(`${NEW}?activity=volunteer`);
        await formReady();
        await fillValid(user);
        await user.click(submit());
        expect(
          await screen.findByText("We couldn't find that person. Leave it blank and People Operations will review it."),
        ).toBeInTheDocument();
        expect(screen.getByRole("combobox", { name: "Organizer" })).toHaveFocus();
      });

      it("clears the message when the claimant edits that field", async () => {
        http.authedPost
          .mockReset()
          .mockRejectedValue(failure(400, { message: TOO_LONG, errorCode: "note_too_long" }));
        const user = renderPage(CERT);
        await formReady();
        await fillValid(user);
        await user.click(submit());
        expect(await screen.findByText(TOO_LONG)).toBeInTheDocument();
        await user.type(note(), " More.");
        expect(screen.queryByText(TOO_LONG)).not.toBeInTheDocument();
      });

      it("409 event_already_claimed puts the server message on the hackathon name, claim linked", async () => {
        const message = "You already claimed this hackathon in RW-0009.";
        http.authedPost.mockReset().mockRejectedValue(failure(409, { message, errorCode: "event_already_claimed" }));
        const user = renderPage(`${NEW}?activity=hackathon-win`);
        await formReady();
        await fillValid(user);
        await user.type(screen.getByLabelText(/Hackathon name/), "WSO2 Hackathon 2027");
        await user.click(submit());
        const link = await screen.findByRole("link", { name: "RW-0009" });
        expect(link).toHaveAttribute("href", "/rewards/claims/RW-0009");
        expect(link.closest("[role=alert]")).toHaveTextContent(message);
        expect(screen.getByLabelText(/Hackathon name/)).toBeInvalid();
        expect(screen.getByLabelText(/Hackathon name/)).toHaveFocus();
      });

      it("409 limit_reached asks for the limits again, and the earn panel then blocks Send", async () => {
        http.authedPost
          .mockReset()
          .mockRejectedValue(failure(409, { message: "Limit used.", errorCode: "limit_reached" }));
        // Another claim took the last slot after the form read the limits: the first answer has one left.
        let asked = 0;
        server.limitsFor = (year) =>
          year === 2026 ? [limit({ activityId: "house-role", maxPerYear: 1, used: asked++ === 0 ? 0 : 1 })] : [];
        const user = renderPage();
        await formReady();
        await fillValid(user);
        expect(await screen.findByText(/0 of 1 used in 2026/)).toBeInTheDocument();
        await user.click(submit());
        expect(await screen.findByText(/You have already claimed this for 2026 \(1 of 1\)\./)).toBeInTheDocument();
        expect(limitYears().filter((year) => year === "2026")).toHaveLength(2);
        expect(submit()).toBeDisabled();
        // One notice of it, in the earn panel, not a second one above the button.
        expect(screen.queryByText("Limit used.")).not.toBeInTheDocument();
      });

      it("403 wallet_not_owned asks for the wallets again, and says so by the wallet", async () => {
        http.authedPost
          .mockReset()
          .mockRejectedValue(failure(403, { message: "Not yours.", errorCode: "wallet_not_owned" }));
        const user = renderPage(CERT);
        await formReady();
        await fillValid(user);
        await user.click(submit());
        expect(await screen.findByText("That wallet isn't one of yours any more. Pick another.")).toBeInTheDocument();
        await waitFor(() => expect(calls(rewardsServiceUrls.wallets)).toHaveLength(2));
        expect(combo("Wallet")).toHaveFocus();
      });

      it("409 no_wallet asks for the wallets again; the card replaces the form but keeps what was typed", async () => {
        http.authedPost
          .mockReset()
          .mockRejectedValue(failure(409, { message: "No wallet.", errorCode: "no_wallet" }));
        const user = renderPage(CERT);
        await formReady();
        await fillValid(user);
        // The caller's last wallet is gone by the time the claim is sent.
        server.wallets = [];
        await user.click(submit());
        expect(
          await screen.findByRole("heading", { level: 2, name: "You need a wallet to claim coins" }),
        ).toBeInTheDocument();
        expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
        expect(calls(rewardsServiceUrls.wallets)).toHaveLength(2);

        server.wallets = [wallet()];
        await user.click(screen.getByRole("button", { name: "Check again" }));
        await formReady();
        expect(note()).toHaveValue("Passed the exam on the first attempt.");
        expect(screen.getByLabelText("Link 1")).toHaveValue("https://example.com/badge/123");
      });

      it("403 not_active_employee says so above the button, with no Retry", async () => {
        http.authedPost
          .mockReset()
          .mockRejectedValue(failure(403, { message: "Server words.", errorCode: "not_active_employee" }));
        const user = renderPage(CERT);
        await formReady();
        await fillValid(user);
        await user.click(submit());
        const alerts = await screen.findAllByRole("alert");
        expect(alerts.map((a) => a.textContent)).toContain("Only current employees can claim coins.");
        expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
        expect(submit()).toBeEnabled();
      });

      it("503 shows the message above the button with Retry, which sends the claim again", async () => {
        http.authedPost
          .mockReset()
          .mockRejectedValueOnce(failure(503, { message: "Down.", errorCode: "hr_unavailable" }))
          .mockResolvedValue(claim());
        const user = renderPage(CERT);
        await formReady();
        await fillValid(user);
        await user.click(submit());
        await screen.findByText("We can't check your employee record right now. Try again in a minute.");
        await user.click(screen.getByRole("button", { name: "Retry" }));
        await waitFor(() => expect(where()).toBe("/rewards/claims?sent=RW-0012"));
      });

      it("shows the server's message for a refusal it has no row for, and never a raw body", async () => {
        http.authedPost
          .mockReset()
          .mockRejectedValue(failure(409, { message: "That activity is retired.", errorCode: "activity_inactive" }));
        const user = renderPage(CERT);
        await formReady();
        await fillValid(user);
        await user.click(submit());
        expect(await screen.findByText("That activity is retired.")).toBeInTheDocument();
        expect(screen.queryByText(/activity_inactive/)).not.toBeInTheDocument();
      });

      it("keeps what was typed, so the claimant can fix it and send again, under a new id", async () => {
        http.authedPost
          .mockReset()
          .mockRejectedValueOnce(failure(400, { message: "Server words.", errorCode: "invalid_link" }))
          .mockResolvedValue(claim());
        const user = renderPage(CERT);
        await formReady();
        await fillValid(user);
        await user.click(submit());
        await screen.findByText("Use a full link that starts with https://.");
        expect(note()).toHaveValue("Passed the exam on the first attempt.");
        expect(screen.getByLabelText("Link 1")).toHaveValue("https://example.com/badge/123");
        await user.type(screen.getByLabelText("Link 1"), "x");
        await user.click(submit());
        await waitFor(() => expect(where()).toBe("/rewards/claims?sent=RW-0012"));
        const [first, second] = http.authedPost.mock.calls.map((c) => c[2]);
        expect(second.clientRequestId).not.toBe(first.clientRequestId);
        expect(second.links).toEqual(["https://example.com/badge/123x"]);
      });

      describe("a message that no longer describes the form is gone", () => {
        it("the no-wallet message does not outlive the card: Check again brings the form back clean", async () => {
          http.authedPost
            .mockReset()
            .mockRejectedValue(failure(409, { message: "No wallet.", errorCode: "no_wallet" }));
          const user = renderPage(CERT);
          await formReady();
          await fillValid(user);
          server.wallets = [];
          await user.click(submit());
          await screen.findByRole("heading", { level: 2, name: "You need a wallet to claim coins" });

          server.wallets = [wallet()];
          await user.click(screen.getByRole("button", { name: "Check again" }));
          await formReady();
          expect(screen.queryByText("You need a wallet to claim coins.")).not.toBeInTheDocument();
          expect(combo("Wallet")).toBeValid();
        });

        it("the wallet message stays while the wallet list is the same, and goes when it changes", async () => {
          http.authedPost
            .mockReset()
            .mockRejectedValue(failure(403, { message: "Not yours.", errorCode: "wallet_not_owned" }));
          const user = renderPage(CERT);
          await formReady();
          await fillValid(user);
          await user.click(submit());
          const message = "That wallet isn't one of yours any more. Pick another.";
          await screen.findByText(message);
          await waitFor(() => expect(calls(rewardsServiceUrls.wallets)).toHaveLength(2));
          expect(screen.getByText(message)).toBeInTheDocument();

          // The caller got a second wallet: the list is not the one the message was about.
          const second = wallet({ walletAddress: "0x2222222222222222222222222222222222222222", defaultWallet: false });
          server.wallets = [wallet(), second];
          await client.refetchQueries({ queryKey: ["rewards", "sam", "wallets"] });
          await waitFor(() => expect(screen.queryByText(message)).not.toBeInTheDocument());
        });

        it("the evidence message goes when the file is removed", async () => {
          http.authedPost
            .mockReset()
            .mockRejectedValue(failure(400, { message: "An upload is too old.", errorCode: "evidence_not_usable" }));
          const user = renderPage(CERT);
          await formReady();
          setDate("2026-12-02");
          await user.click(note());
          await user.paste("Passed.");
          await user.upload(chooser(), pdf());
          await screen.findByText("Uploaded");
          await user.click(submit());
          await screen.findByText("An upload is too old.");

          await user.click(screen.getByRole("button", { name: "Remove certificate.pdf" }));
          expect(screen.queryByText("An upload is too old.")).not.toBeInTheDocument();
        });

        it("the evidence message goes when another file is added", async () => {
          http.authedPost
            .mockReset()
            .mockRejectedValue(failure(400, { message: "An upload is too old.", errorCode: "evidence_not_usable" }));
          const user = renderPage(CERT);
          await formReady();
          setDate("2026-12-02");
          await user.click(note());
          await user.paste("Passed.");
          await user.upload(chooser(), pdf());
          await screen.findByText("Uploaded");
          await user.click(submit());
          await screen.findByText("An upload is too old.");

          await user.upload(chooser(), pdf("second.pdf"));
          await waitFor(() => expect(screen.queryByText("An upload is too old.")).not.toBeInTheDocument());
        });

        /** The default activity has a limit of one, which the form believes is free; the backend says it is not. */
        async function afterLimitRefusal() {
          http.authedPost
            .mockReset()
            .mockRejectedValue(failure(409, { message: "Limit used.", errorCode: "limit_reached" }));
          const user = renderPage();
          await formReady();
          await fillValid(user);
          await user.click(submit());
          await screen.findByText("Limit used.");
          return user;
        }

        it("the limit notice goes when another activity is picked", async () => {
          const user = await afterLimitRefusal();
          await pick(user, "Sub-category", "Wins");
          expect(screen.queryByText("Limit used.")).not.toBeInTheDocument();
        });

        it("the limit notice goes when the date changes, which may be to another year", async () => {
          await afterLimitRefusal();
          setDate("2027-01-02");
          expect(screen.queryByText("Limit used.")).not.toBeInTheDocument();
        });
      });
    });
  });
});
