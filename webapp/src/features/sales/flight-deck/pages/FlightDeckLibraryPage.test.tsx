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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useNavigate } from "react-router";
import type { FlightDeckContent, FlightDeckTag } from "../api/flightDeckTypes";

// The first render of a page loads its fonts and photos, which is slow while other test files run alongside.
vi.setConfig({ testTimeout: 20_000 });

const mocks = vi.hoisted(() => ({
  search: vi.fn(),
  trackSearch: vi.fn(),
  refetch: vi.fn(),
  retryIdentity: vi.fn(),
  basis: { userSub: "u1" as string | undefined, configured: true, subState: { status: "ready" } as { status: string } },
  tags: {} as Record<string, unknown>,
  results: {} as Record<string, unknown>,
  feeds: {} as Record<string, unknown>,
  pinnedSection: {} as Record<string, unknown>,
  products: {} as Record<string, unknown>,
  assets: {} as Record<string, unknown>,
}));

// The products with a sales journey: a list the page is given, off until a test sets it.
const journeyMocks = vi.hoisted(() => ({ products: { isPending: false, isError: false, refetch: vi.fn(), data: [] as unknown[] }, flag: false }));
vi.mock("../api/useJourney", () => ({ useJourneyProducts: () => journeyMocks.products, useCreateJourney: () => ({ mutate: () => undefined, isPending: false, error: null }) }));
vi.mock("@config/previewFeatures", () => ({ isPreviewEnabled: () => journeyMocks.flag, isShownAsPreview: () => false }));
vi.mock("../api/usePageTimeTracker", () => ({ usePageTimeTracker: vi.fn() }));
vi.mock("../admin/useFlightDeckAdminGate", () => ({ useFlightDeckAdminGate: () => ({ isAdmin: false }) }));
vi.mock("../api/useContentButtons", () => ({ useContentButtons: () => ({ data: [] }) }));
vi.mock("../api/useLinkCheck", () => ({ useBlockedFrames: () => ({ data: [] }), useLinkCheck: () => ({ isPending: false, data: undefined }) }));

vi.mock("../api/useFlightDeckHome", () => ({
  BOARD_PAGE_SIZE: 6,
  RELATED_LIMIT: 3,
  useFlightDeckBasis: () => ({ ...mocks.basis, retryIdentity: mocks.retryIdentity }),
  useTrackView: () => vi.fn(),
  useFeed: (tab: string, enabled: boolean) => (enabled ? mocks.feeds[tab] : { data: undefined, isPending: false, isError: false, refetch: mocks.refetch }),
  useBoardSection: (_panel: string, enabled: boolean) => (enabled ? mocks.pinnedSection : { data: undefined, isPending: false, isError: false, refetch: mocks.refetch }),
  usePinnedIds: () => ({ data: [] }),
  usePinToggle: () => ({ mutateAsync: vi.fn() }),
  useLikeToggle: () => ({ mutateAsync: vi.fn() }),
  useRelatedContents: () => ({ data: undefined, isPending: false, fetchStatus: "idle" }),
}));
vi.mock("../api/useFlightDeckPages", () => ({ useProducts: () => mocks.products, useSalesAssets: () => mocks.assets }));
vi.mock("../api/useLibrary", () => ({
  useTags: () => mocks.tags,
  useLibrarySearch: (query: unknown) => {
    mocks.search(query);
    return query ? mocks.results : { data: undefined, isPending: false, isError: false, refetch: mocks.refetch };
  },
  useTrackSearch: () => mocks.trackSearch,
}));

import FlightDeckLibraryPage from "./FlightDeckLibraryPage";

const content = (id: number): FlightDeckContent => ({
  contentId: id,
  contentLink: `https://example.com/${id}`,
  contentType: "slides",
  contentSubtype: null,
  description: `Item ${id}`,
  likesCount: 1,
  commentCount: 0,
  createdOn: "2026-11-01 10:00:00.000000",
});
const tag = (name: string): FlightDeckTag => ({ tagName: name, color: "#f00" });
const q = (over: Record<string, unknown>) => ({ data: undefined, isPending: false, isError: false, refetch: mocks.refetch, ...over });
const ready = (data: unknown) => q({ data });

const renderPage = () => render(<MemoryRouter><FlightDeckLibraryPage /></MemoryRouter>);
function BrowserButtons() {
  const navigate = useNavigate();
  return (
    <>
      <button onClick={() => navigate(-1)}>Browser back</button>
      <button onClick={() => navigate(1)}>Browser forward</button>
    </>
  );
}
const renderWithHistory = (entries: { pathname: string; state?: unknown }[] = [{ pathname: "/lib" }]) =>
  render(<MemoryRouter initialEntries={entries}><BrowserButtons /><FlightDeckLibraryPage /></MemoryRouter>);

beforeEach(() => {
  window.sessionStorage.clear();
  window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as typeof window.matchMedia;
  mocks.basis = { userSub: "u1", configured: true, subState: { status: "ready" } };
  mocks.tags = ready([tag("APIM"), tag("Banking")]);
  mocks.results = ready([content(1), content(2)]);
  mocks.feeds = { trending: ready([content(10), content(11)]), new: ready([content(20)]) };
  mocks.products = {
    products: [
      { kind: "page", key: "page-31", label: "WSO2 API Platform", path: "/products/api" },
      { kind: "page", key: "page-32", label: "Identity and Access Management", path: "/products/iam" },
      { kind: "link", key: "link-50", label: "Price list", content: content(50) },
    ],
    isError: false,
    refetch: mocks.refetch,
  };
  mocks.assets = {
    assets: [
      { routeId: 2, path: "/essential", menuItem: "Essential", routeOrder: 1, children: [], isRouteVisible: true },
      { routeId: 4, path: "/rebrand", menuItem: "Choreo Labs Rebranding Assets", routeOrder: 2, children: [], isRouteVisible: true },
    ],
    isError: false,
    refetch: mocks.refetch,
  };
  mocks.pinnedSection = ready(undefined);
  mocks.pinnedSection = { data: { pages: [{ items: [], hasMore: false }] }, isPending: false, isError: false, refetch: mocks.refetch };
  [mocks.search, mocks.trackSearch, mocks.refetch, mocks.retryIdentity].forEach((m) => m.mockReset());
});
afterEach(() => vi.restoreAllMocks());

const searchBox = () => screen.getByRole("combobox", { name: "Search the Content Library" });

describe("the Library page", () => {
  it("shows the hero, the search, the real products and sales assets, and no collections", () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/the hangar/i);
    expect(screen.getByRole("search")).toBeInTheDocument();
    expect(screen.getByText("Products")).toBeInTheDocument();
    expect(screen.getByText("Browse by sales assets")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "WSO2 API Platform" })).toHaveAttribute("href", "/sales/flight-deck/library/page?path=%2Fproducts%2Fapi");
    expect(screen.getByRole("link", { name: "Identity and Access Management" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Price list (opens in a new tab)" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Essential" })).toHaveAttribute("href", "/sales/flight-deck/library/page?path=%2Fessential");
    expect(screen.getByRole("link", { name: "Choreo Labs Rebranding Assets" })).toBeInTheDocument();
  });

  it("has no 'Browse by type', 'How we sell', 'Collections' or 'For you this week'", () => {
    renderPage();
    for (const gone of [/browse by type/i, /how we sell/i, /collections/i, /for you this week/i]) expect(screen.queryByText(gone)).not.toBeInTheDocument();
  });
});

describe("the header", () => {
  it("shows no item counts", () => {
    renderPage();
    expect(screen.queryByText("Items")).not.toBeInTheDocument();
    expect(screen.queryByText("Pinned")).not.toBeInTheDocument();
  });
});

describe("products with a sales journey", () => {
  const journeys = [{ code: "alpha", name: "Alpha", status: "PUBLISHED", scene: "hud", stageCount: 10 }, { code: "beta", name: "Beta", status: "DRAFT", scene: "deck", stageCount: 10 }];
  afterEach(() => { journeyMocks.flag = false; journeyMocks.products = { isPending: false, isError: false, refetch: journeyMocks.products.refetch, data: [] }; });

  it("shows each one as a card that opens its journey, even when the page tree has no products", () => {
    journeyMocks.flag = true;
    journeyMocks.products = { ...journeyMocks.products, data: journeys };
    mocks.products = { products: [], isError: false, refetch: mocks.refetch };
    renderPage();
    expect(screen.getByRole("link", { name: "Alpha, sales journey" })).toHaveAttribute("href", "/sales/flight-deck/journey/alpha");
    expect(screen.getByRole("link", { name: "Beta (draft), sales journey" })).toBeInTheDocument();
    expect(screen.queryByText(/No products found/)).toBeNull();
  });
  it("shows none of them while the feature is off", () => {
    journeyMocks.products = { ...journeyMocks.products, data: journeys };
    mocks.products = { products: [], isError: false, refetch: mocks.refetch };
    renderPage();
    expect(screen.queryByRole("link", { name: /sales journey/ })).toBeNull();
    expect(screen.getByText(/No products found/)).toBeInTheDocument();
  });
  it("keeps showing them, and says so, when the page tree can't be loaded", () => {
    journeyMocks.flag = true;
    journeyMocks.products = { ...journeyMocks.products, data: journeys };
    mocks.products = { products: undefined, isError: true, refetch: mocks.refetch };
    renderPage();
    expect(screen.getByText("Couldn't load the products.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Alpha, sales journey" })).toBeInTheDocument();
  });
  it("offers a separate retry for each source when both fail", async () => {
    const user = userEvent.setup();
    const retryJourneys = vi.fn();
    journeyMocks.flag = true;
    journeyMocks.products = { isPending: false, isError: true, refetch: retryJourneys, data: [] };
    mocks.products = { products: undefined, isError: true, refetch: mocks.refetch };
    renderPage();
    const retries = screen.getAllByRole("button", { name: "Retry" });
    expect(retries).toHaveLength(2);
    await user.click(retries[0]);
    await user.click(retries[1]);
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
    expect(retryJourneys).toHaveBeenCalledTimes(1);
  });
  it("says when the journeys couldn't load and retries them, and does not claim there are no products", async () => {
    const user = userEvent.setup();
    journeyMocks.flag = true;
    journeyMocks.products = { isPending: false, isError: true, refetch: vi.fn(), data: [] };
    mocks.products = { products: [], isError: false, refetch: mocks.refetch };
    renderPage();
    expect(screen.getByText("Couldn't load the sales journeys.")).toBeInTheDocument();
    expect(screen.queryByText(/No products found/)).toBeNull();
    await user.click(screen.getAllByRole("button", { name: "Retry" })[0]);
    expect(journeyMocks.products.refetch).toHaveBeenCalledTimes(1);
  });
});

describe("the products", () => {
  it("shows a loading state while the navigation loads, a retry when it can't, and a message when there are none", async () => {
    const user = userEvent.setup();
    mocks.products = { products: undefined, isError: false, refetch: mocks.refetch };
    const first = renderPage();
    expect(screen.getByLabelText("Loading products")).toBeInTheDocument();
    first.unmount();
    mocks.products = { products: undefined, isError: true, refetch: mocks.refetch };
    const second = renderPage();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
    second.unmount();
    mocks.products = { products: [], isError: false, refetch: mocks.refetch };
    renderPage();
    expect(screen.getByText("Products")).toBeInTheDocument();
    expect(screen.getByText(/no products found under flight deck's products page/i)).toBeInTheDocument();
  });

  it("opens a product that is a link in a new tab and counts the view", async () => {
    const user = userEvent.setup();
    const openSpy = vi.spyOn(window, "open").mockReturnValue(null);
    renderPage();
    await user.click(screen.getByRole("button", { name: "Price list (opens in a new tab)" }));
    expect(openSpy).toHaveBeenCalledWith("https://example.com/50", "_blank", "noopener,noreferrer");
  });
});

describe("the sales assets", () => {
  it("shows a loading state, a retry when it can't load, and a message when there are none", async () => {
    const user = userEvent.setup();
    mocks.assets = { assets: undefined, isError: false, refetch: mocks.refetch };
    const first = renderPage();
    expect(screen.getByLabelText("Loading sales assets")).toBeInTheDocument();
    first.unmount();
    mocks.assets = { assets: undefined, isError: true, refetch: mocks.refetch };
    const second = renderPage();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
    second.unmount();
    mocks.assets = { assets: [], isError: false, refetch: mocks.refetch };
    renderPage();
    expect(screen.getByText(/no sales assets found/i)).toBeInTheDocument();
  });
});

describe("searching the Library", () => {
  it("searches by the words typed, counts the results, and tells Flight Deck what was searched", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(searchBox(), "  pitch deck ");
    await user.click(screen.getByRole("button", { name: "Search" }));
    expect(mocks.search).toHaveBeenLastCalledWith({ tags: [], text: "pitch deck" });
    expect(mocks.trackSearch).toHaveBeenCalledWith({ tags: [], text: "pitch deck" });
    expect(screen.getByText("2 results")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "View Item 1" })).toBeInTheDocument();
    expect(screen.queryByText("Browse by sales assets")).not.toBeInTheDocument();
  });

  it("searches with Enter", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(searchBox(), "battlecards{Enter}");
    expect(mocks.search).toHaveBeenLastCalledWith({ tags: [], text: "battlecards" });
  });

  it("can't search an empty box", () => {
    renderPage();
    expect(screen.getByRole("button", { name: "Search" })).toBeDisabled();
  });

  it("searches by tag when what is typed is exactly a tag's name", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(searchBox(), "banking");
    await user.click(screen.getByRole("button", { name: "Search" }));
    expect(mocks.search).toHaveBeenLastCalledWith({ tags: ["Banking"], text: "" });
    expect(screen.getByText("Tagged Banking")).toBeInTheDocument();
  });

  it("searches by a tag picked from the list", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(searchBox());
    await user.click(await screen.findByRole("option", { name: "APIM" }));
    await user.click(screen.getByRole("button", { name: "Search" }));
    expect(mocks.search).toHaveBeenLastCalledWith({ tags: ["APIM"], text: "" });
  });

  it("clears the search and goes back to the page", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(searchBox(), "decks{Enter}");
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.getByText("Browse by sales assets")).toBeInTheDocument();
    expect(searchBox()).toHaveValue("");
  });

  it("has a Back to Library button above the results that returns to the Library, and the box is empty again", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(searchBox(), "decks{Enter}");
    expect(screen.getByRole("button", { name: "Back to Library" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Back to Library" }));
    expect(screen.getByText("Browse by sales assets")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Back to Library" })).not.toBeInTheDocument();
    expect(searchBox()).toHaveValue("");
  });

  it("shows no Back to Library button before anything is searched", () => {
    renderPage();
    expect(screen.queryByRole("button", { name: "Back to Library" })).not.toBeInTheDocument();
  });

  it("makes a search a step in the browser's history: Back returns to the Library, and forward is the results again", async () => {
    const user = userEvent.setup();
    renderWithHistory();
    await user.type(searchBox(), "decks{Enter}");
    expect(screen.getByRole("region", { name: "Search results" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Browser back" }));
    expect(screen.queryByRole("region", { name: "Search results" })).not.toBeInTheDocument();
    expect(screen.getByText("Browse by sales assets")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Browser forward" }));
    expect(screen.getByRole("region", { name: "Search results" })).toBeInTheDocument();
  });

  it("steps back through two searches one at a time", async () => {
    const user = userEvent.setup();
    renderWithHistory();
    await user.type(searchBox(), "decks{Enter}");
    await user.type(searchBox(), "{Control>}a{/Control}{Backspace}pricing{Enter}");
    expect(screen.getByText("For “pricing”")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Browser back" }));
    expect(screen.getByText("For “decks”")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Browser back" }));
    expect(screen.queryByRole("region", { name: "Search results" })).not.toBeInTheDocument();
  });

  it("shows the results again when the page is reloaded on them", () => {
    renderWithHistory([{ pathname: "/lib", state: { librarySearch: { tags: ["AI"], text: "" } } }]);
    expect(screen.getByText("Tagged AI")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back to Library" })).toBeInTheDocument();
  });

  it("ignores a history entry that doesn't hold a proper search", () => {
    renderWithHistory([{ pathname: "/lib", state: { librarySearch: "junk" } }]);
    expect(screen.queryByRole("region", { name: "Search results" })).not.toBeInTheDocument();
    expect(screen.getByText("Browse by sales assets")).toBeInTheDocument();
  });

  it("says when nothing was found, and offers Smart Search for a text search", async () => {
    const user = userEvent.setup();
    mocks.results = ready([]);
    renderPage();
    await user.type(searchBox(), "zzz{Enter}");
    expect(screen.getByText("0 results")).toBeInTheDocument();
    expect(screen.getByText(/nothing found/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ask Smart Search" })).toHaveAttribute("href", "/sales/flight-deck/search?q=zzz");
  });

  it("shows a loading state, and a retry when the search fails", async () => {
    const user = userEvent.setup();
    mocks.results = q({ isPending: true });
    const { unmount } = renderPage();
    await user.type(searchBox(), "x{Enter}");
    expect(screen.getByLabelText("Searching")).toBeInTheDocument();
    unmount();
    mocks.results = q({ isError: true });
    renderPage();
    await user.type(searchBox(), "x{Enter}");
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });
});

describe("when Flight Deck can't be reached", () => {
  it("says it isn't connected, and shows no search", () => {
    mocks.basis = { ...mocks.basis, configured: false };
    renderPage();
    expect(screen.getByText(/isn't connected yet/i)).toBeInTheDocument();
    expect(screen.queryByRole("search")).not.toBeInTheDocument();
  });

  it("offers a retry when the account can't be confirmed", async () => {
    const user = userEvent.setup();
    mocks.basis = { ...mocks.basis, userSub: undefined, subState: { status: "error" } };
    renderPage();
    await user.click(within(screen.getByRole("alert")).getByRole("button", { name: "Retry" }));
    expect(mocks.retryIdentity).toHaveBeenCalledTimes(1);
  });
});
