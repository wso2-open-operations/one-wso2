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

import { usePageTimeTracker } from "../api/usePageTimeTracker";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSyncExternalStore } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation, useNavigate } from "react-router";
import type { FlightDeckContent, FlightDeckPageDetails, FlightDeckRoute, FlightDeckSection } from "../api/flightDeckTypes";

// Stand-ins for the data hooks: they pull Asgardeo in, which does not resolve under vitest's ESM loader.
vi.setConfig({ testTimeout: 20_000 });

// The page tree can change while a page is open, as it does when React Query refetches; a component only sees that through a subscription.
const tree = vi.hoisted(() => ({ version: 0, listeners: new Set<() => void>() }));

const mocks = vi.hoisted(() => ({
  admin: false,
  trackView: vi.fn(),
  refetch: vi.fn(),
  fetchNextPage: vi.fn(),
  retryIdentity: vi.fn(),
  basis: { userSub: "u1" as string | undefined, configured: true, subState: { status: "ready" } as { status: string } },
  routes: {} as Record<string, unknown>,
  details: {} as Record<string, unknown>,
  sections: {} as Record<string, unknown>,
  contents: {} as Record<number, Record<string, unknown>>,
  linked: {} as Record<string, unknown>,
  linkedCall: vi.fn(),
}));

vi.mock("../api/usePageTimeTracker", () => ({ usePageTimeTracker: vi.fn() }));
vi.mock("../admin/useFlightDeckAdminGate", () => ({ useFlightDeckAdminGate: () => ({ isAdmin: mocks.admin }) }));
vi.mock("../admin/PageAdminBar", () => ({ default: ({ route: r }: { route: { menuItem: string } }) => <div>{`Page admin bar for ${r.menuItem}`}</div> }));
vi.mock("../admin/SectionAdminRow", () => ({ default: ({ section: sec }: { section: { title: string } }) => <div>{`Section admin for ${sec.title}`}</div> }));
vi.mock("../components/TileAdminButton", () => ({ default: ({ item }: { item: { description: string } }) => <button type="button">{`Manage tile ${item.description}`}</button> }));
vi.mock("../api/useContentButtons", () => ({ useContentButtons: () => ({ data: [] }) }));
vi.mock("../api/useLinkCheck", () => ({ useBlockedFrames: () => ({ data: [] }), useLinkCheck: () => ({ isPending: false, data: undefined }) }));

vi.mock("../api/useFlightDeckHome", () => ({
  RELATED_LIMIT: 3,
  useFlightDeckBasis: () => ({ ...mocks.basis, retryIdentity: mocks.retryIdentity }),
  useTrackView: () => mocks.trackView,
  usePinnedIds: () => ({ data: [] }),
  usePinToggle: () => ({ mutateAsync: vi.fn() }),
  useLikeToggle: () => ({ mutateAsync: vi.fn() }),
  useRelatedContents: () => ({ data: undefined, isPending: false, fetchStatus: "idle" }),
}));
vi.mock("../api/useFlightDeckPages", () => ({
  useRoutes: () => {
    useSyncExternalStore((listener) => { tree.listeners.add(listener); return () => { tree.listeners.delete(listener); }; }, () => tree.version);
    return mocks.routes;
  },
  usePageDetails: () => mocks.details,
  usePageSections: () => mocks.sections,
  useSectionContents: (id: number) => mocks.contents[id],
  useLinkedContent: (sectionId: number | null, contentId: number | null, enabled: boolean) => {
    mocks.linkedCall(sectionId, contentId, enabled);
    return mocks.linked;
  },
}));

// A flight picture is shown as a marker with its name, so a test can tell which picture a place was given.
vi.mock("../flight/art", async (original) => ({ ...(await original<typeof import("../flight/art")>()), FlightScene: ({ scene }: { scene: string }) => <i data-testid="scene" data-scene={scene} /> }));

import FlightDeckPagePage from "./FlightDeckPagePage";
import { aiJourneyOn, restoreFlags, setAiJourney } from "../testFlags";

beforeEach(aiJourneyOn);
afterEach(restoreFlags);

const content = (id: number, over: Partial<FlightDeckContent> = {}): FlightDeckContent => ({
  contentId: id,
  contentLink: `https://example.com/${id}`,
  contentType: "slides",
  contentSubtype: null,
  description: `Item ${id}`,
  likesCount: 0,
  commentCount: 0,
  createdOn: "2026-11-01 10:00:00.000000",
  ...over,
});
const route = (routeId: number, path: string, over: Partial<FlightDeckRoute> = {}): FlightDeckRoute => ({ routeId, path, menuItem: `Page ${routeId}`, routeOrder: routeId, children: [], isRouteVisible: true, ...over });
const section = (sectionId: number, over: Partial<FlightDeckSection> = {}): FlightDeckSection => ({ sectionId, title: `Section ${sectionId}`, sectionType: "section", sectionOrder: sectionId, ...over });
const q = (over: Record<string, unknown>) => ({ data: undefined, isPending: false, isError: false, refetch: mocks.refetch, ...over });
const ready = (data: unknown) => q({ data });
const pages = (items: FlightDeckContent[], over: Record<string, unknown> = {}) => ({ data: { pages: [{ items, hasMore: false }] }, isPending: false, isError: false, hasNextPage: false, isFetchingNextPage: false, fetchNextPage: mocks.fetchNextPage, refetch: mocks.refetch, ...over });
const details = (over: Partial<FlightDeckPageDetails> = {}): FlightDeckPageDetails => ({ title: "Products", description: "All of our products", routeContents: [], ...over });

const renderPage = (path = "/products", extra = "") => render(<MemoryRouter initialEntries={[`/sales/flight-deck/library/page?path=${encodeURIComponent(path)}${extra}`]}><FlightDeckPagePage /></MemoryRouter>);
let openSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  mocks.admin = false;
  window.sessionStorage.clear();
  window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as typeof window.matchMedia;
  openSpy = vi.spyOn(window, "open").mockReturnValue(null);
  mocks.basis = { userSub: "u1", configured: true, subState: { status: "ready" } };
  mocks.routes = ready([route(3, "/products", { children: [route(31, "/products/api", { menuItem: "WSO2 API Platform", routeOrder: 1 }), route(32, "/products/old", { menuItem: "Old version", routeOrder: 2, isRouteVisible: false })] })]);
  mocks.details = ready(details());
  mocks.sections = ready([section(1), section(2)]);
  mocks.contents = { 1: pages([content(11), content(12)]), 2: pages([]) };
  mocks.linked = q({ data: undefined, isPending: true });
  mocks.linkedCall.mockReset();
  [mocks.trackView, mocks.refetch, mocks.fetchNextPage, mocks.retryIdentity].forEach((m) => m.mockReset());
});
afterEach(() => vi.restoreAllMocks());

describe("the Sales journey switch of a product page", () => {
  it("opens that product's journey, on a page directly under Products", () => {
    renderPage("/products/api");
    expect(screen.getByRole("link", { name: "Sales journey" })).toHaveAttribute("href", "/sales/flight-deck/journeys/api");
  });

  it("is on a product that is hidden too, which only an admin can open", () => {
    mocks.admin = true;
    renderPage("/products/old");
    expect(screen.getByRole("link", { name: "Sales journey" })).toHaveAttribute("href", "/sales/flight-deck/journeys/old");
  });

  it("is not there while the AI Sales Journey is switched off, on a product page or any other", () => {
    setAiJourney(false);
    mocks.admin = true;
    renderPage("/products/api");
    expect(screen.queryByRole("link", { name: "Sales journey" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "All content" })).not.toBeInTheDocument();
  });

  it("is not on the Products page itself", () => {
    renderPage("/products");
    expect(screen.queryByRole("link", { name: "Sales journey" })).not.toBeInTheDocument();
  });

  it("is not on a page under a product, or on a page that is not a product", () => {
    mocks.routes = ready([route(3, "/products", { children: [route(31, "/products/api", { children: [route(311, "/products/api/deep")] })] }), route(4, "/essentials")]);
    renderPage("/products/api/deep");
    expect(screen.queryByRole("link", { name: "Sales journey" })).not.toBeInTheDocument();
    cleanup();
    renderPage("/essentials");
    expect(screen.queryByRole("link", { name: "Sales journey" })).not.toBeInTheDocument();
  });
});

describe("a page before the page tree is known", () => {
  it("shows nothing of the page while the tree loads, even when the page's own details have arrived", () => {
    mocks.routes = q({ data: undefined, isPending: true });
    mocks.details = ready(details({ title: "Quarterly pricing", description: "Not for everyone" }));
    renderPage();
    expect(screen.getByLabelText("Loading the page")).toBeInTheDocument();
    expect(screen.queryByText("Quarterly pricing")).not.toBeInTheDocument();
    expect(screen.queryByText("Not for everyone")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
  });

  it("says the tree couldn't load, and tries it again, instead of showing the page", async () => {
    const user = userEvent.setup();
    mocks.routes = q({ data: undefined, isError: true });
    mocks.details = ready(details({ title: "Quarterly pricing" }));
    renderPage();
    expect(screen.getByText(/Couldn't load the pages/)).toBeInTheDocument();
    expect(screen.queryByText("Quarterly pricing")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });

  it("says a page that isn't in the loaded tree isn't there, rather than treating it as open", () => {
    mocks.routes = ready([route(3, "/products")]);
    mocks.details = ready(details({ title: "Quarterly pricing" }));
    renderPage("/not-in-the-tree");
    expect(screen.getByText("This page doesn't exist, or it isn't open to you.")).toBeInTheDocument();
    expect(screen.queryByText("Quarterly pricing")).not.toBeInTheDocument();
  });

  it("never shows a hidden page's title to someone who can't open it", () => {
    mocks.routes = ready([route(3, "/products", { isRouteVisible: false })]);
    mocks.details = ready(details({ title: "Quarterly pricing", description: "Not for everyone" }));
    renderPage();
    expect(screen.getByText("This page is currently hidden.")).toBeInTheDocument();
    expect(screen.queryByText("Quarterly pricing")).not.toBeInTheDocument();
    expect(screen.queryByText("Not for everyone")).not.toBeInTheDocument();
  });

  it("shows a hidden page to an admin, with the note", () => {
    mocks.admin = true;
    mocks.routes = ready([route(3, "/products", { isRouteVisible: false })]);
    mocks.details = ready(details({ title: "Quarterly pricing" }));
    renderPage();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Quarterly pricing");
    expect(screen.getByText(/currently hidden, so only admins can open it/)).toBeInTheDocument();
  });
});

describe("the time counted for a page", () => {
  const lastAddress = () => vi.mocked(usePageTimeTracker).mock.calls.at(-1)?.[0];

  it("is counted for a page that is known and shown", () => {
    renderPage();
    expect(lastAddress()).toBe("/sales/flight-deck/library/page?path=%2Fproducts");
  });

  it("is not counted while the tree loads, for an address that isn't a page, or for a hidden page someone can't open", () => {
    mocks.routes = q({ data: undefined, isPending: true });
    renderPage();
    expect(lastAddress()).toBeNull();
    cleanup();
    mocks.routes = ready([route(3, "/products")]);
    renderPage("/not-in-the-tree");
    expect(lastAddress()).toBeNull();
    cleanup();
    mocks.routes = ready([route(3, "/products", { isRouteVisible: false })]);
    renderPage();
    expect(lastAddress()).toBeNull();
  });
});

describe("a Flight Deck page", () => {
  it("shows the page's title and description", () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Products");
    expect(screen.getByText("All of our products")).toBeInTheDocument();
  });

  it("styles the title and description the way an admin chose", () => {
    mocks.details = ready(details({ customPageTheme: { title: { color: "#ff0000", fontStyle: "italic", fontSize: 40 }, description: { color: "#00ff00", fontWeight: "bolder" } } }));
    renderPage();
    const title = within(screen.getByRole("heading", { level: 1 })).getByText("Products");
    expect(title).toHaveStyle({ color: "#ff0000", fontStyle: "italic", fontSize: "40px" });
    expect(screen.getByText("All of our products")).toHaveStyle({ color: "#00ff00", fontWeight: "bold" });
  });

  it("styles a section's title and description the way an admin chose", () => {
    mocks.sections = ready([section(1, { title: "Decks", description: "All the decks", customSectionTheme: { title: { color: "#ff0000", fontStyle: "italic" }, description: { color: "#00ff00", fontWeight: "bolder" } } })]);
    renderPage();
    expect(screen.getByRole("heading", { level: 2, name: "Decks" })).toHaveStyle({ color: "#ff0000", fontStyle: "italic" });
    expect(screen.getByText("All the decks")).toHaveStyle({ color: "#00ff00", fontWeight: "bold" });
  });

  it("ignores a style that isn't a valid one, so nothing it carries is loaded", () => {
    mocks.details = ready(details({ customPageTheme: { title: { color: "url(https://x.com/t.png)", background: "red; position: fixed", fontFamily: "Arial; color: red" } } }));
    renderPage();
    const title = within(screen.getByRole("heading", { level: 1 })).getByText("Products");
    expect(title.getAttribute("style") ?? "").not.toMatch(/url|position|Arial/);
  });

  it("shows the pages under it as tiles that open those pages, and leaves out hidden ones", () => {
    renderPage();
    const tile = screen.getByRole("link", { name: "WSO2 API Platform" });
    expect(tile).toHaveAttribute("href", "/sales/flight-deck/library/page?path=%2Fproducts%2Fapi");
    expect(screen.queryByText("Old version")).not.toBeInTheDocument();
  });

  it("keeps the pages under it in their own list, apart from the page's links", () => {
    mocks.details = ready(details({ routeContents: [content(50, { description: "Price list", contentType: "external" })] }));
    renderPage();
    const list = screen.getByRole("list", { name: "Pages in this page" });
    expect(within(list).getByRole("link", { name: "WSO2 API Platform" })).toBeInTheDocument();
    expect(within(list).queryByText("Old version")).not.toBeInTheDocument();
    expect(within(list).queryByRole("button", { name: "Price list" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Price list" })).toBeInTheDocument();
  });

  it("has no list of pages when there are none under it, and still shows the links", () => {
    mocks.routes = ready([route(3, "/products")]);
    mocks.details = ready(details({ routeContents: [content(50, { description: "Price list", contentType: "external" })] }));
    renderPage();
    expect(screen.queryByRole("list", { name: "Pages in this page" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Price list" })).toBeInTheDocument();
  });

  it("shows links attached to the page as tiles that open in a new tab, only when they are https", async () => {
    const user = userEvent.setup();
    mocks.details = ready(details({ routeContents: [content(50, { description: "Price list", contentType: "external" }), content(51, { description: "Unsafe", contentLink: "javascript:alert(1)" })] }));
    renderPage();
    expect(screen.queryByText("Unsafe")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Price list" }));
    expect(openSpy).toHaveBeenCalledWith("https://example.com/50", "_blank", "noopener,noreferrer");
    expect(mocks.trackView).toHaveBeenCalledWith(expect.objectContaining({ contentId: 50 }), "page");
  });

  it("shows each section's title and contents, and opens an item's details", async () => {
    const user = userEvent.setup();
    renderPage();
    expect(screen.getByRole("heading", { name: "Section 1" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Section 2" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "View Item 11" }));
    expect(within(screen.getByRole("dialog")).getByRole("heading", { name: "Item 11" })).toBeInTheDocument();
  });

  it("says when a section is empty", () => {
    renderPage();
    expect(screen.getByText("Nothing here yet.")).toBeInTheDocument();
  });

  it("offers See more for a section that has more", async () => {
    const user = userEvent.setup();
    mocks.contents = { 1: pages([content(11)], { hasNextPage: true }), 2: pages([]) };
    renderPage();
    await user.click(screen.getByRole("button", { name: "See more" }));
    expect(mocks.fetchNextPage).toHaveBeenCalledTimes(1);
  });

  it("shows the link of a section of contents as View related contents, only when it is an https address", () => {
    mocks.sections = ready([
      section(1, { title: "Decks", redirectUrl: "https://example.com/related" }),
      section(2, { title: "Guides", redirectUrl: "javascript:alert(1)" }),
      section(3, { title: "Plays" }),
    ]);
    mocks.contents = { 1: pages([]), 2: pages([]), 3: pages([]) };
    renderPage();
    const link = screen.getByRole("link", { name: /View related contents of Decks/ });
    expect(link).toHaveAttribute("href", "https://example.com/related");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.getAttribute("rel")).toMatch(/noopener/);
    expect(screen.getAllByRole("link", { name: /View related contents/ })).toHaveLength(1);
  });

  it("shows the whole picture of a cropped banner until the cut one is ready, and does not break when it can't be cut", () => {
    mocks.sections = ready([section(3, { sectionType: "image", title: "Cropped banner", imageUrl: "https://cdn.example.com/a.png", customSectionTheme: { cropSizing: { x: 10, y: 10, width: 300, height: 100 } } })]);
    mocks.contents = {};
    const { container } = renderPage();
    expect(screen.getByText("Cropped banner")).toBeInTheDocument();
    expect(container.querySelector('img[src="https://cdn.example.com/a.png"]')).not.toBeNull();
  });

  it("shows an image section as a banner, linking only to an https address", () => {
    mocks.sections = ready([section(3, { sectionType: "image", title: "Launch banner", imageUrl: "https://cdn.example.com/a.png", redirectUrl: "https://example.com/launch" }), section(4, { sectionType: "image", title: "Plain banner", redirectUrl: "javascript:alert(1)" })]);
    mocks.contents = {};
    renderPage();
    expect(screen.getByRole("link", { name: /Launch banner/ })).toHaveAttribute("href", "https://example.com/launch");
    expect(screen.getByText("Plain banner")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Plain banner/ })).not.toBeInTheDocument();
  });

  it("shows a loading state for the sections, and a retry when they can't load", async () => {
    const user = userEvent.setup();
    mocks.sections = q({ isPending: true });
    const { unmount } = renderPage();
    expect(screen.getByLabelText("Loading sections")).toBeInTheDocument();
    unmount();
    mocks.sections = q({ isError: true });
    renderPage();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });

  it("shows a retry for a section whose contents can't load", async () => {
    const user = userEvent.setup();
    mocks.contents = { 1: q({ isError: true, data: undefined, fetchNextPage: mocks.fetchNextPage }), 2: pages([]) };
    renderPage();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });

  it("leaves out the row of tiles, the pages under it and its links, when an admin switched them off, and keeps the sections", () => {
    mocks.details = ready(details({ isVisible: false, routeContents: [content(50, { description: "Price list", contentType: "external" })] }));
    renderPage();
    expect(screen.queryByRole("link", { name: "WSO2 API Platform" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Price list" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "In this page" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Section 1" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Products");
  });

  it("shows the tiles when the switch is on, and when it was never set", () => {
    mocks.details = ready(details({ isVisible: true, routeContents: [content(50, { description: "Price list", contentType: "external" })] }));
    const { unmount } = renderPage();
    expect(screen.getByRole("link", { name: "WSO2 API Platform" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Price list" })).toBeInTheDocument();
    unmount();
    mocks.details = ready(details({ routeContents: [content(50, { description: "Price list", contentType: "external" })] }));
    renderPage();
    expect(screen.getByRole("link", { name: "WSO2 API Platform" })).toBeInTheDocument();
  });

  it("says the page has nothing on it when the tiles are switched off and there are no sections", () => {
    mocks.details = ready(details({ isVisible: false }));
    mocks.sections = ready([]);
    renderPage();
    expect(screen.getByText("Nothing on this page yet.")).toBeInTheDocument();
  });

  it("still opens an item that a link names, though the tiles are switched off", () => {
    mocks.details = ready(details({ isVisible: false, routeContents: [content(50, { description: "Price list", contentType: "external" })] }));
    renderPage("/products", "&contentId=50");
    expect(within(screen.getByRole("dialog")).getByRole("heading", { name: "Price list" })).toBeInTheDocument();
  });

  it("says so when the page has nothing on it", () => {
    mocks.sections = ready([]);
    mocks.routes = ready([route(3, "/products")]);
    renderPage();
    expect(screen.getByText("Nothing on this page yet.")).toBeInTheDocument();
  });
});

describe("a page that can't be shown", () => {
  it("says so for an address that isn't a page path", () => {
    renderPage("https://evil.example.com");
    expect(screen.getByRole("heading", { name: "Page not available" })).toBeInTheDocument();
  });

  it("says so for a page Flight Deck doesn't have", () => {
    mocks.details = ready(null);
    renderPage("/missing");
    expect(screen.getByText(/doesn't exist, or it isn't open to you/i)).toBeInTheDocument();
  });

  it("says a hidden page is hidden, to anyone but an admin", () => {
    mocks.routes = ready([route(9, "/secret", { isRouteVisible: false })]);
    renderPage("/secret");
    expect(screen.getByText("This page is currently hidden.")).toBeInTheDocument();
    expect(screen.queryByText(/only admins can open it/i)).not.toBeInTheDocument();
  });

  it("lets an admin open a hidden page, with a note that it is hidden", () => {
    mocks.admin = true;
    mocks.routes = ready([route(9, "/secret", { isRouteVisible: false })]);
    mocks.details = ready(details({ title: "Secret page" }));
    renderPage("/secret");
    expect(screen.getByText(/currently hidden, so only admins can open it/i)).toBeInTheDocument();
    expect(screen.queryByText("Page not available")).not.toBeInTheDocument();
  });

  it("shows loading, then a retry when the page can't load", async () => {
    const user = userEvent.setup();
    mocks.details = q({ isPending: true });
    const { unmount } = renderPage();
    expect(screen.getByLabelText("Loading the page")).toBeInTheDocument();
    unmount();
    mocks.details = q({ isError: true });
    renderPage();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });

  it("says Flight Deck isn't connected when there is no backend", () => {
    mocks.basis = { ...mocks.basis, configured: false };
    renderPage();
    expect(screen.getByText(/isn't connected yet/i)).toBeInTheDocument();
  });
});

describe("moving from one address to another on the same screen", () => {
  function GoTo({ to }: { to: string }) {
    const navigate = useNavigate();
    return <button onClick={() => navigate(to)}>Go there</button>;
  }
  const address = (extra: string) => `/sales/flight-deck/library/page?path=${encodeURIComponent("/products")}${extra}`;

  it("opens the item the new link names, though the earlier linked item was closed", async () => {
    const user = userEvent.setup();
    mocks.linked = q({ data: content(11, { description: "Linked deck A" }), isSuccess: true });
    render(<MemoryRouter initialEntries={[address("&sectionId=1&contentId=11")]}><GoTo to={address("&sectionId=1&contentId=12")} /><FlightDeckPagePage /></MemoryRouter>);
    expect(within(screen.getByRole("dialog")).getByRole("heading", { name: "Linked deck A" })).toBeInTheDocument();
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    mocks.linked = q({ data: content(12, { description: "Linked deck B" }), isSuccess: true });
    await user.click(screen.getByRole("button", { name: "Go there" }));
    expect(within(await screen.findByRole("dialog")).getByRole("heading", { name: "Linked deck B" })).toBeInTheDocument();
  });

  it("keeps a closed item closed while the same address is shown again", async () => {
    const user = userEvent.setup();
    mocks.linked = q({ data: content(11, { description: "Linked deck A" }), isSuccess: true });
    const { rerender } = render(<MemoryRouter initialEntries={[address("&sectionId=1&contentId=11")]}><FlightDeckPagePage /></MemoryRouter>);
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    rerender(<MemoryRouter initialEntries={[address("&sectionId=1&contentId=11")]}><FlightDeckPagePage /></MemoryRouter>);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("a link to an item on a page that isn't open to the person", () => {
  it("opens no panel and looks nothing up on a hidden page, for someone who isn't an admin", () => {
    mocks.routes = ready([route(3, "/products", { isRouteVisible: false })]);
    mocks.linked = q({ data: content(11, { description: "Hidden deck" }), isSuccess: true });
    mocks.details = ready(details({ routeContents: [content(50, { description: "Hidden price list", contentType: "external" })] }));
    renderPage("/products", "&sectionId=1&contentId=11");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByText("Hidden deck")).not.toBeInTheDocument();
    expect(mocks.linkedCall).toHaveBeenLastCalledWith(1, 11, false);
    cleanup();
    renderPage("/products", "&contentId=50");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByText("Hidden price list")).not.toBeInTheDocument();
  });

  it("opens no panel while the page tree is still loading, or when it has failed, or for a page it doesn't have", () => {
    mocks.linked = q({ data: content(11, { description: "Linked deck" }), isSuccess: true });
    mocks.routes = q({ data: undefined, isPending: true });
    renderPage("/products", "&sectionId=1&contentId=11");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mocks.linkedCall).toHaveBeenLastCalledWith(1, 11, false);
    cleanup();
    mocks.routes = q({ data: undefined, isError: true });
    renderPage("/products", "&sectionId=1&contentId=11");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    cleanup();
    mocks.routes = ready([route(3, "/products")]);
    renderPage("/elsewhere", "&sectionId=1&contentId=11");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("still looks the item up on a hidden page for an admin", () => {
    mocks.admin = true;
    mocks.routes = ready([route(3, "/products", { isRouteVisible: false })]);
    renderPage("/products", "&sectionId=1&contentId=11");
    expect(mocks.linkedCall).toHaveBeenLastCalledWith(1, 11, true);
    expect(screen.getByText(/currently hidden, so only admins can open it/i)).toBeInTheDocument();
  });
});

describe("a link to one item", () => {
  it("opens that item, found in its section, and looks in the section it names", () => {
    mocks.linked = q({ data: content(11, { description: "Linked deck" }), isSuccess: true });
    renderPage("/products", "&sectionId=1&contentId=11");
    expect(within(screen.getByRole("dialog")).getByRole("heading", { name: "Linked deck" })).toBeInTheDocument();
    expect(mocks.linkedCall).toHaveBeenLastCalledWith(1, 11, true);
    expect(screen.queryByText(/isn't on this page any more/)).not.toBeInTheDocument();
  });

  it("opens a tile on the page itself from the page's own links, without looking in a section", () => {
    mocks.details = ready(details({ routeContents: [content(50, { description: "Price list", contentType: "external" })] }));
    renderPage("/products", "&sectionId=&contentId=50");
    expect(within(screen.getByRole("dialog")).getByRole("heading", { name: "Price list" })).toBeInTheDocument();
    expect(mocks.linkedCall).toHaveBeenLastCalledWith(null, 50, false);
  });

  it("opens it only once: closing the panel doesn't bring it back", async () => {
    mocks.linked = q({ data: content(11, { description: "Linked deck" }), isSuccess: true });
    renderPage("/products", "&sectionId=1&contentId=11");
    await userEvent.setup().click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("says plainly when the item isn't there any more, and the notice can be dismissed", async () => {
    mocks.linked = q({ data: null, isSuccess: true });
    renderPage("/products", "&sectionId=1&contentId=99");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText(/isn't on this page any more/)).toBeInTheDocument();
    await userEvent.setup().click(within(screen.getByRole("alert")).getByRole("button", { name: /close/i }));
    expect(screen.queryByText(/isn't on this page any more/)).not.toBeInTheDocument();
  });

  it("says so when there is no section and no tile for it", () => {
    renderPage("/products", "&contentId=99");
    expect(screen.getByText(/isn't on this page any more/)).toBeInTheDocument();
    expect(mocks.linkedCall).toHaveBeenLastCalledWith(null, 99, true);
  });

  it("says it couldn't open it, rather than that it is gone, when the lookup fails", () => {
    mocks.linked = q({ data: undefined, isError: true });
    renderPage("/products", "&sectionId=1&contentId=11");
    expect(screen.getByText(/Couldn't open the item from the link/)).toBeInTheDocument();
    expect(screen.queryByText(/isn't on this page any more/)).not.toBeInTheDocument();
  });

  it("says nothing while it is still looking", () => {
    mocks.linked = q({ data: undefined, isPending: true });
    renderPage("/products", "&sectionId=1&contentId=11");
    expect(screen.queryByText(/isn't on this page any more|Couldn't open the item/)).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("ignores a link whose ids aren't ids, and a page with no link at all", () => {
    const { unmount } = renderPage("/products", "&sectionId=1&contentId=abc");
    expect(screen.queryByText(/isn't on this page any more/)).not.toBeInTheDocument();
    expect(mocks.linkedCall).toHaveBeenLastCalledWith(null, null, false);
    unmount();
    renderPage();
    expect(screen.queryByText(/isn't on this page any more/)).not.toBeInTheDocument();
    expect(mocks.linkedCall).toHaveBeenLastCalledWith(null, null, false);
  });
});

describe("an admin on a page", () => {
  beforeEach(() => {
    mocks.routes = ready([route(3, "/products", { menuItem: "Products" })]);
    mocks.details = ready(details({ routeContents: [content(50, { description: "Price list", contentType: "external" })] }));
  });

  it("sees the page's admin bar, a row on each section and a button on each link tile", () => {
    mocks.admin = true;
    renderPage();
    expect(screen.getByText("Page admin bar for Products")).toBeInTheDocument();
    expect(screen.getByText("Section admin for Section 1")).toBeInTheDocument();
    expect(screen.getByText("Section admin for Section 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Manage tile Price list" })).toBeInTheDocument();
  });

  it("shows none of it to anyone else", () => {
    renderPage();
    expect(screen.queryByText(/Page admin bar/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Section admin for/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Manage tile/ })).not.toBeInTheDocument();
  });
});

describe("sections on a page", () => {
  it("are told apart by a line between them, none before the first or after the last", () => {
    mocks.sections = ready([section(1), section(2), section(3)]);
    mocks.contents = { 1: pages([content(11)]), 2: pages([]), 3: pages([]) };
    const { container } = renderPage();
    expect(container.querySelectorAll("hr")).toHaveLength(2);
  });

  it("have no line when there is only one", () => {
    mocks.sections = ready([section(1)]);
    mocks.contents = { 1: pages([content(11)]) };
    const { container } = renderPage();
    expect(container.querySelectorAll("hr")).toHaveLength(0);
  });
});

describe("a page that is renamed or moved while it is open", () => {
  const Where = () => <span data-testid="where">{decodeURIComponent(useLocation().search)}</span>;
  const open = () => (
    <MemoryRouter initialEntries={["/sales/flight-deck/library/page?path=%2Fproducts"]}>
      <FlightDeckPagePage />
      <Where />
    </MemoryRouter>
  );
  const changeTree = (next: Record<string, unknown>) => {
    act(() => {
      mocks.routes = next;
      tree.version += 1;
      tree.listeners.forEach((listener) => listener());
    });
  };

  it("is followed to its new address, found again by its id", async () => {
    mocks.routes = ready([route(3, "/products", { menuItem: "Products" })]);
    render(open());
    expect(screen.getByTestId("where")).toHaveTextContent("?path=/products");
    changeTree(ready([route(3, "/solutions/products", { menuItem: "Products" })]));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("?path=/solutions/products"));
    expect(screen.queryByText("Page not available")).not.toBeInTheDocument();
  });

  it("is followed even when another page has taken its old address", async () => {
    mocks.routes = ready([route(3, "/products", { menuItem: "Products" })]);
    render(open());
    changeTree(ready([route(3, "/solutions/products", { menuItem: "Products" }), route(9, "/products", { menuItem: "Something else" })]));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("?path=/solutions/products"));
  });

  it("is not moved when the address is only written another way (capitals, a closing slash)", () => {
    mocks.routes = ready([route(3, "/products", { menuItem: "Products" })]);
    render(
      <MemoryRouter initialEntries={["/sales/flight-deck/library/page?path=%2FProducts%2F"]}>
        <FlightDeckPagePage />
        <Where />
      </MemoryRouter>,
    );
    changeTree(ready([route(3, "/products", { menuItem: "Products" })]));
    expect(screen.getByTestId("where")).toHaveTextContent("?path=/Products/");
  });

  it("is not followed when it is gone: it says so and stays where it is", () => {
    mocks.routes = ready([route(3, "/products", { menuItem: "Products" })]);
    render(open());
    changeTree(ready([route(9, "/other")]));
    expect(screen.getByText("Page not available")).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("?path=/products");
  });

  it("is not looked for under another address when it never existed", () => {
    mocks.routes = ready([route(9, "/other")]);
    render(open());
    expect(screen.getByText("Page not available")).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("?path=/products");
  });
});

describe("a retired link tile on a page", () => {
  const tileFor = (text: string) => screen.getByText(text).closest('[role="listitem"]')?.firstElementChild as HTMLElement;
  beforeEach(() => {
    mocks.routes = ready([route(3, "/products", { menuItem: "Products" })]);
  });

  it("is dimmed, while a normal tile is not", () => {
    mocks.details = ready(details({ routeContents: [content(50, { description: "Price list", contentType: "external", isVisible: false }), content(51, { description: "Battlecard", contentType: "external" })] }));
    renderPage();
    expect(getComputedStyle(tileFor("Price list")).opacity).toBe("0.75");
    expect(getComputedStyle(tileFor("Battlecard")).opacity).not.toBe("0.75");
  });

  it("keeps its admin button at full strength, outside the dimmed part", () => {
    mocks.admin = true;
    mocks.details = ready(details({ routeContents: [content(50, { description: "Price list", contentType: "external", isVisible: false })] }));
    renderPage();
    const button = screen.getByRole("button", { name: "Manage tile Price list" });
    expect(tileFor("Price list").contains(button)).toBe(false);
  });
});

describe("the picture an admin chose for a page and its tiles", () => {
  const IMAGE = "https://images.example.com/chosen.png";
  const hero = () => screen.getByRole("region", { name: "Products" });
  const withChildren = (picture?: string) => {
    mocks.routes = ready([route(3, "/products", { children: [route(31, "/products/api", { menuItem: "WSO2 API Platform", routeOrder: 1, thumbnail: picture })] })]);
  };

  it("shows a chosen picture address in the hero and in a page tile", async () => {
    mocks.details = ready(details({ thumbnail: IMAGE }));
    withChildren(IMAGE);
    renderPage();
    await screen.findByRole("heading", { name: "Products" });
    expect(hero().querySelector(`img[src="${IMAGE}"]`)).not.toBeNull();
    expect(screen.getByRole("link", { name: "WSO2 API Platform" }).querySelector("img")).toBeNull();
  });

  it("shows a chosen flight picture in the hero and in a page tile, never as an address", async () => {
    mocks.details = ready(details({ thumbnail: "scene:radar" }));
    withChildren("scene:radar");
    const { container } = renderPage();
    await screen.findByRole("heading", { name: "Products" });
    expect(within(hero()).getByTestId("scene")).toHaveAttribute("data-scene", "radar");
    expect(container.querySelector('img[src^="scene:"]')).toBeNull();
  });

  it("falls back to a flight picture in the hero when the chosen address can't be loaded", async () => {
    mocks.details = ready(details({ thumbnail: IMAGE }));
    renderPage();
    await screen.findByRole("heading", { name: "Products" });
    const picture = hero().querySelector(`img[src="${IMAGE}"]`) as HTMLImageElement;
    fireEvent.error(picture);
    expect(hero().querySelector("img")).toBeNull();
    expect(within(hero()).getByTestId("scene")).toBeInTheDocument();
  });

  it("shows a link as a plain tile, without a picture", async () => {
    mocks.details = ready(details({ routeContents: [content(50, { description: "Price list", contentType: "external", thumbnail: IMAGE })] }));
    renderPage();
    await screen.findByRole("heading", { name: "Products" });
    expect(screen.getByRole("button", { name: "Price list" }).querySelector("img")).toBeNull();
  });

  it("picks a flight picture itself when none was chosen, and never leaves a place without one", async () => {
    mocks.details = ready(details({ routeContents: [content(50, { description: "Price list", contentType: "external" })] }));
    withChildren(undefined);
    renderPage();
    await screen.findByRole("heading", { name: "Products" });
    expect(hero().querySelector("img")).toBeNull();
    expect(within(hero()).getByTestId("scene")).toBeInTheDocument();
  });
});
