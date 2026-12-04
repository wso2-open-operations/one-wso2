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
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { activity, catalog, fullCatalog } from "../testing/fixtures";

const http = vi.hoisted(() => ({ authedGet: vi.fn() }));
const identity = vi.hoisted(() => ({
  state: { status: "ready", sub: "sam" } as
    | { status: "loading" }
    | { status: "ready"; sub: string }
    | { status: "error"; message: string },
  retry: vi.fn(),
}));

vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@hooks/useAsgardeoSub", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@hooks/useAsgardeoSub")>()),
  useAsgardeoSub: () => ({ state: identity.state, retry: identity.retry }),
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
import ActivitiesPage from "./ActivitiesPage";

const originalConfig = window.config;

/** The address the page is at, so a test can see what a click wrote to it. */
function Where() {
  const { pathname, search } = useLocation();
  return <div data-testid="where">{`${pathname}${search}`}</div>;
}

function renderPage(path = "/rewards/activities") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Where />
        <Routes>
          <Route path="/rewards/activities" element={<ActivitiesPage />} />
          <Route path="/rewards/claims/new" element={<h1>New claim form</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const where = (): string => screen.getByTestId("where").textContent ?? "";
const category = (name: RegExp | string) => screen.getByRole("button", { name });
const cards = () => screen.getAllByRole("article");
const cardNamed = (name: string) => cards().find((c) => within(c).queryByRole("heading", { name }))!;

beforeEach(() => {
  window.config = { ...(originalConfig ?? {}), ONE_WSO2_PREVIEW_FEATURES: { rewards: true } } as Window["config"];
  http.authedGet.mockReset();
  http.authedGet.mockResolvedValue(fullCatalog());
  identity.state = { status: "ready", sub: "sam" };
  identity.retry.mockReset();
});

afterEach(() => {
  window.config = originalConfig;
});

describe("the Activities page", () => {
  it("has one h1, names the browser tab, and offers a New claim button", async () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Activities" })).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(document.title).toMatch(/^Activities · Rewards/);
    expect(screen.getByRole("link", { name: "New claim" })).toHaveAttribute("href", "/rewards/claims/new");
    await screen.findByRole("heading", { level: 2 });
  });

  it("reads the catalog once, with the caller's token", async () => {
    renderPage();
    await screen.findByRole("heading", { level: 2 });
    expect(http.authedGet).toHaveBeenCalledTimes(1);
    expect(http.authedGet).toHaveBeenCalledWith(rewardsServiceUrls.catalog, "token");
  });

  it("opens on the first category and All of its sub-categories", async () => {
    renderPage();
    expect(await screen.findByRole("heading", { level: 2, name: "House: all activities" })).toBeInTheDocument();
    expect(category(/^House/)).toHaveAttribute("aria-pressed", "true");
    expect(category(/^All/)).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("2 activities")).toBeInTheDocument();
    expect(cards()).toHaveLength(2);
  });

  it("gives every category button aria-pressed, true only on the selected one", async () => {
    renderPage("/rewards/activities?category=learning");
    await screen.findByRole("heading", { level: 2 });
    const group = screen.getByRole("group", { name: "Category" });
    const buttons = within(group).getAllByRole("button");
    expect(buttons.map((b) => b.textContent)).toEqual([
      "HouseRoles and wins",
      "LearningCertifications, hackathons",
      "SustainabilityVolunteering, mentoring, CSR",
      "CultureOnboarding, safety",
      "TenureAdded automatically",
      "AchievementsNational, titles, competitions",
    ]);
    expect(buttons.map((b) => b.getAttribute("aria-pressed"))).toEqual([
      "false",
      "true",
      "false",
      "false",
      "false",
      "false",
    ]);
  });

  it("shows a certification, its coins and a Claim this link for Learning then Certifications", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("heading", { level: 2 });

    await user.click(category(/^Learning/));
    await user.click(screen.getByRole("button", { name: /^Certifications/ }));

    expect(screen.getByRole("heading", { level: 2, name: "Learning › Certifications" })).toBeInTheDocument();
    expect(screen.getByText("1 activity")).toBeInTheDocument();
    const card = cardNamed("External certification passed (job-related)");
    expect(within(card).getByText("10 coins")).toBeInTheDocument();
    expect(within(card).getByText("Learning › Certifications")).toBeInTheDocument();
    expect(within(card).getByText("No yearly limit")).toBeInTheDocument();
    expect(within(card).getByText("Approved by your lead")).toBeInTheDocument();
    expect(within(card).getByRole("link", { name: "Claim this" })).toHaveAttribute(
      "href",
      "/rewards/claims/new?activity=external-certification",
    );
    expect(where()).toBe("/rewards/activities?category=learning&sub=certifications");
  });

  it("describes each Claim this link by its activity, so the links tell apart", async () => {
    renderPage("/rewards/activities?category=learning");
    await screen.findByRole("heading", { level: 2 });
    const links = screen.getAllByRole("link", { name: "Claim this" });
    expect(links).toHaveLength(3);
    expect(links[1]).toHaveAccessibleDescription("Take part in a hackathon");
  });

  it("goes to the New claim form with the activity when Claim this is followed", async () => {
    const user = userEvent.setup();
    renderPage("/rewards/activities?category=learning&sub=certifications");
    await user.click(await screen.findByRole("link", { name: "Claim this" }));
    expect(screen.getByRole("heading", { level: 1, name: "New claim form" })).toBeInTheDocument();
    expect(where()).toBe("/rewards/claims/new?activity=external-certification");
  });

  it("reads each sub-category chip with its coin range", async () => {
    renderPage("/rewards/activities?category=learning");
    await screen.findByRole("heading", { level: 2 });
    expect(screen.getByRole("button", { name: /^Hackathons/ })).toHaveTextContent("8–10 coins");
    expect(screen.getByRole("button", { name: /^Certifications/ })).toHaveTextContent("10 coins");
    expect(screen.getByRole("button", { name: "All" })).toHaveTextContent(/^All$/);
  });

  it("lists both hackathon activities, with their coins and the hint on the first", async () => {
    const user = userEvent.setup();
    renderPage("/rewards/activities?category=learning");
    await screen.findByRole("heading", { level: 2 });
    await user.click(screen.getByRole("button", { name: /^Hackathons/ }));

    expect(screen.getByRole("heading", { level: 2, name: "Learning › Hackathons" })).toBeInTheDocument();
    expect(screen.getByText("2 activities")).toBeInTheDocument();
    const takePart = cardNamed("Take part in a hackathon");
    expect(within(takePart).getByText("8 coins")).toBeInTheDocument();
    expect(within(takePart).getByText("Approved by People Operations")).toBeInTheDocument();
    expect(within(takePart).getByText(/Won it\? Claim "Win a hackathon" instead/)).toBeInTheDocument();
    expect(within(cardNamed("Win a hackathon")).getByText("10 coins")).toBeInTheDocument();
  });

  it("returns to every sub-category with All, and drops sub from the address", async () => {
    const user = userEvent.setup();
    renderPage("/rewards/activities?category=learning&sub=hackathons");
    await screen.findByRole("heading", { level: 2, name: "Learning › Hackathons" });
    await user.click(screen.getByRole("button", { name: "All" }));
    expect(screen.getByRole("heading", { level: 2, name: "Learning: all activities" })).toBeInTheDocument();
    expect(screen.getByText("3 activities")).toBeInTheDocument();
    expect(where()).toBe("/rewards/activities?category=learning");
  });

  it("starts a new category on All, even when the last one had a sub-category open", async () => {
    const user = userEvent.setup();
    renderPage("/rewards/activities?category=learning&sub=hackathons");
    await screen.findByRole("heading", { level: 2 });
    await user.click(category(/^Culture/));
    expect(screen.getByRole("heading", { level: 2, name: "Culture: all activities" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
    expect(where()).toBe("/rewards/activities?category=culture");
  });

  it("renders the selection a link carries", async () => {
    renderPage("/rewards/activities?category=learning&sub=hackathons");
    expect(await screen.findByRole("heading", { level: 2, name: "Learning › Hackathons" })).toBeInTheDocument();
    expect(category(/^Learning/)).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /^Hackathons/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "false");
    expect(cards()).toHaveLength(2);
  });

  it("falls back to the first category and All for a link it does not know, without a word", async () => {
    renderPage("/rewards/activities?category=nope&sub=nada");
    expect(await screen.findByRole("heading", { level: 2, name: "House: all activities" })).toBeInTheDocument();
    expect(category(/^House/)).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("falls back to All for a sub-category that belongs to another category", async () => {
    renderPage("/rewards/activities?category=learning&sub=house-roles");
    expect(await screen.findByRole("heading", { level: 2, name: "Learning: all activities" })).toBeInTheDocument();
  });

  it("shows Tenure as information: Added automatically, the note, and no Claim this", async () => {
    renderPage("/rewards/activities?category=tenure");
    expect(await screen.findByRole("heading", { level: 2, name: "Tenure: all activities" })).toBeInTheDocument();

    const note = screen.getAllByRole("note").find((n) => /tenure coins/.test(n.textContent ?? ""))!;
    expect(note).toHaveTextContent("Added automatically. You don't claim tenure coins.");
    expect(note).toHaveTextContent("They are listed so you know what to expect.");

    expect(cards()).toHaveLength(2);
    for (const card of cards()) {
      expect(within(card).getByText("Added automatically")).toBeInTheDocument();
      expect(within(card).queryByRole("link", { name: "Claim this" })).toBeNull();
      expect(within(card).queryByText(/^Approved by/)).toBeNull();
    }
    expect(screen.queryByRole("link", { name: "Claim this" })).toBeNull();
    const anniversary = cardNamed("Every work anniversary from 12 months");
    expect(within(cardNamed("3 months of service (once)")).getByText("Once")).toBeInTheDocument();
    expect(within(anniversary).getByText("Every anniversary")).toBeInTheDocument();
    expect(within(anniversary).getByText("5 coins")).toBeInTheDocument();
  });

  it("shows the information note only for a category that is added automatically", async () => {
    renderPage("/rewards/activities?category=learning");
    await screen.findByRole("heading", { level: 2 });
    expect(screen.queryByText(/You don't claim tenure coins/)).toBeNull();
  });

  it("words yearly limits and says 1 coin in the singular", async () => {
    http.authedGet.mockResolvedValue(
      catalog({
        categories: [
          {
            id: "culture",
            name: "Culture",
            caption: "Onboarding, safety",
            subcategories: [
              {
                id: "safety",
                name: "Safety",
                activities: [
                  activity({ id: "fire-marshal", name: "Fire Marshal (for the year)", coins: 1, maxPerYear: 1 }),
                  activity({ id: "buddy", name: "Onboarding buddy", coins: 5, maxPerYear: 2 }),
                ],
              },
            ],
          },
        ],
      }),
    );
    renderPage();
    const marshal = await screen.findByRole("article", { name: "Fire Marshal (for the year)" });
    expect(within(marshal).getByText("1 coin")).toBeInTheDocument();
    expect(within(marshal).getByText("Once a year")).toBeInTheDocument();
    expect(within(cardNamed("Onboarding buddy")).getByText("Up to twice a year")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Safety/ })).toHaveTextContent("1–5 coins");
  });

  it("shows a sub-category with no activities without a coin range", async () => {
    http.authedGet.mockResolvedValue(
      catalog({
        categories: [
          {
            id: "culture",
            name: "Culture",
            caption: "Onboarding, safety",
            subcategories: [
              { id: "safety", name: "Safety", activities: [] },
              { id: "onboarding", name: "Onboarding", activities: [activity({ coins: 5 })] },
            ],
          },
        ],
      }),
    );
    renderPage();
    const chip = await screen.findByRole("button", { name: /^Safety/ });
    expect(chip).toHaveTextContent(/^Safety$/);
    expect(screen.getByRole("button", { name: /^Onboarding/ })).toHaveTextContent("5 coins");
  });

  it("says when claiming opened, how far back a claim may reach, and that a wallet is needed", async () => {
    http.authedGet.mockResolvedValue(fullCatalog({ claimWindowDays: 90 }));
    renderPage();
    const note = await screen.findByText(/You can claim activities completed on or after/);
    expect(note).toHaveTextContent(
      "You can claim activities completed on or after 1 Dec 2026, when Rewards launched, and within the last " +
        "90 days. You need a WSO2 wallet to claim.",
    );
  });

  it("says 1 day in the singular for a one-day claim window", async () => {
    http.authedGet.mockResolvedValue(fullCatalog({ claimWindowDays: 1 }));
    renderPage();
    const note = await screen.findByText(/You can claim activities completed on or after/);
    expect(note).toHaveTextContent("when Rewards launched, and within the last 1 day. You need a WSO2 wallet");
    expect(note).not.toHaveTextContent("1 days");
  });

  it("names no claim window when the catalog sets none", async () => {
    http.authedGet.mockResolvedValue(fullCatalog({ claimWindowDays: 0 }));
    renderPage();
    const note = await screen.findByText(/You can claim activities completed on or after/);
    expect(note).toHaveTextContent(
      "You can claim activities completed on or after 1 Dec 2026, when Rewards launched. " +
        "You need a WSO2 wallet to claim.",
    );
    expect(note).not.toHaveTextContent(/within the last/);
  });
});

describe("the Activities page while the catalog loads, fails or is empty", () => {
  it("shows placeholders, not the lists, until the catalog arrives", async () => {
    let answer: (value: unknown) => void = () => {};
    http.authedGet.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderPage();
    expect(screen.getByRole("status", { name: "Loading activities" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("heading", { level: 1, name: "Activities" })).toBeInTheDocument();
    expect(screen.queryByRole("article")).toBeNull();
    expect(screen.queryByRole("group", { name: "Category" })).toBeNull();

    answer(fullCatalog());
    expect(await screen.findByRole("heading", { level: 2 })).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "Loading activities" })).toBeNull();
  });

  it("says what failed, with the server's words and a Retry that reads again", async () => {
    const user = userEvent.setup();
    http.authedGet.mockRejectedValue(new HttpError("/catalog", 500, JSON.stringify({ message: "database is down" })));
    renderPage();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Couldn't load the activities.");
    expect(alert).toHaveTextContent("database is down");
    expect(screen.getByRole("link", { name: "New claim" })).toBeInTheDocument();

    http.authedGet.mockResolvedValue(fullCatalog());
    await user.click(within(alert).getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("heading", { level: 2, name: "House: all activities" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the identity failure with a Retry that retries the lookup, never the loading state", async () => {
    const user = userEvent.setup();
    identity.state = { status: "error", message: "Couldn't confirm who you are." };
    renderPage();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Couldn't load the activities.");
    expect(alert).toHaveTextContent("Couldn't confirm who you are.");
    expect(screen.queryByRole("status", { name: "Loading activities" })).toBeNull();
    expect(http.authedGet).not.toHaveBeenCalled();

    await user.click(within(alert).getByRole("button", { name: "Retry" }));
    expect(identity.retry).toHaveBeenCalledTimes(1);
    expect(http.authedGet).not.toHaveBeenCalled();
  });

  it("falls back to a status line when the failure has no message", async () => {
    http.authedGet.mockRejectedValue(new HttpError("/catalog", 502, "<html>bad gateway</html>"));
    renderPage();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Something went wrong (HTTP 502).");
    expect(alert).not.toHaveTextContent("<html>");
  });

  it("says there are no activities yet for an empty catalog", async () => {
    http.authedGet.mockResolvedValue(catalog({ categories: [] }));
    renderPage();
    expect(await screen.findByText("No activities yet.")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Category" })).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    await waitFor(() => expect(screen.queryByRole("status", { name: "Loading activities" })).toBeNull());
  });
});
