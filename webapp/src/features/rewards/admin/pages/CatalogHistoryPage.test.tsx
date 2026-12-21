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
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { HttpError } from "@api/http";
import type { RewardsAuditEntry, RewardsMe } from "@features/rewards/api/rewardsTypes";
import { adminCatalog, auditEntry, me } from "@features/rewards/testing/fixtures";
import { rewardsAdminPaths } from "../rewardsAdminItems";

// The history is read through its own hook, which has its own tests: here it answers what each case needs.
const hooks = vi.hoisted(() => ({ useCatalogAudit: vi.fn(), useAdminCatalog: vi.fn() }));
vi.mock("../api/useAdminCatalog", () => ({
  useCatalogAudit: hooks.useCatalogAudit,
  useAdminCatalog: hooks.useAdminCatalog,
}));
// Who is looking. The route lets in catalog managers and People Operations; each case names one.
const who = vi.hoisted(() => ({ me: undefined as RewardsMe | undefined }));
vi.mock("@features/rewards/api/useRewardsUserInfo", () => ({ useRewardsUserInfo: () => ({ data: who.me }) }));

import CatalogHistoryPage from "./CatalogHistoryPage";

const refetch = vi.fn();
const fetchNextPage = vi.fn();

/** What the history query answers: a loaded first page, unless a case says otherwise. */
function answer(items: readonly RewardsAuditEntry[], overrides: Record<string, unknown> = {}) {
  return {
    data: { items, total: items.length },
    isPending: false,
    isError: false,
    error: null,
    isFetching: false,
    hasNextPage: false,
    isFetchingNextPage: false,
    isFetchNextPageError: false,
    fetchNextPage,
    refetch,
    ...overrides,
  };
}
const history = (items: readonly RewardsAuditEntry[], overrides: Record<string, unknown> = {}) =>
  hooks.useCatalogAudit.mockReturnValue(answer(items, overrides));

/** The address the page is at, so a case can see what a click wrote to it. */
function Where() {
  const { pathname, search } = useLocation();
  return <div data-testid="where">{`${pathname}${search}`}</div>;
}
const where = (): string => screen.getByTestId("where").textContent ?? "";

function renderPage(search = "") {
  render(
    <MemoryRouter initialEntries={[`${rewardsAdminPaths.catalogHistory()}${search}`]}>
      <Where />
      <Routes>
        <Route path={rewardsAdminPaths.catalogHistory()} element={<CatalogHistoryPage />} />
      </Routes>
    </MemoryRouter>,
  );
  return userEvent.setup();
}

const lastFilter = () => hooks.useCatalogAudit.mock.lastCall?.[0];
const ITEM = "?entityType=ACTIVITY&entityId=fire-marshal";

/** The body row (a `tr`) whose first cell holds `when`. */
const rowAt = (when: string): HTMLElement => {
  const row = screen.getByText(when).closest("tr");
  if (!row) throw new Error(`${when} is not in a row`);
  return row;
};

/** The moment of the fixture change, on the viewer's own clock. */
const SAT = new Date(2026, 11, 5, 10, 15).toISOString();
const EARLIER = new Date(2026, 11, 4, 9, 5).toISOString();
const EARLIEST = new Date(2026, 11, 3, 16, 40).toISOString();

/** The fixture change, stamped with a moment of the viewer's own clock so the time on screen does not depend on it. */
const change = (overrides: Partial<RewardsAuditEntry> = {}): RewardsAuditEntry =>
  auditEntry({ at: SAT, ...overrides });

const edited = change();
const created = change({
  id: 40,
  action: "created",
  at: EARLIER,
  actorName: "Nimal Perera",
  actorEmail: "nimal.perera@example.com",
  before: null,
  after: { name: "Fire marshal", coins: 5, active: true, sortOrder: 1 },
});
const retired = change({
  id: 39,
  entityType: "CATEGORY",
  entityId: "safety",
  action: "retired",
  at: EARLIEST,
  before: { name: "Safety", caption: "Keeping people safe", active: true, sortOrder: 2 },
  after: { name: "Safety", caption: "Keeping people safe", active: false, sortOrder: 2 },
});

const asManager = () => {
  who.me = me({ email: "amaya.silva@example.com", roles: ["catalog_manager"] });
};
const asPeopleOps = () => {
  who.me = me({ email: "nimal.perera@example.com", roles: ["people_ops"] });
};

beforeEach(() => {
  asManager();
  hooks.useCatalogAudit.mockReset();
  hooks.useAdminCatalog.mockReset().mockReturnValue({ data: undefined });
  refetch.mockReset();
  fetchNextPage.mockReset();
  history([edited]);
});

afterEach(cleanup);

describe("the Catalog History page", () => {
  describe("the heading and the tabs", () => {
    it("has the overline and exactly one h1", () => {
      renderPage();
      expect(screen.getByText("Rewards")).toBeInTheDocument();
      const headings = screen.getAllByRole("heading", { level: 1 });
      expect(headings).toHaveLength(1);
      expect(headings[0]).toHaveTextContent("Catalog");
    });

    it("names the screen in the browser title, with no item in it", () => {
      renderPage(ITEM);
      expect(document.title).toBe("Catalog History · Rewards · One App");
    });

    it("shows the Catalog tabs with History lit, each tab a link to its address", () => {
      renderPage();
      const tabs = within(screen.getByRole("tablist", { name: "Catalog" })).getAllByRole("tab");
      expect(tabs.map((t) => t.textContent)).toEqual(["Activities", "History"]);
      expect(tabs.map((t) => t.getAttribute("href"))).toEqual([
        "/people-ops/rewards/catalog",
        "/people-ops/rewards/catalog/history",
      ]);
      expect(screen.getByRole("tab", { name: "History" })).toHaveAttribute("aria-selected", "true");
      expect(screen.getByRole("tab", { name: "Activities" })).toHaveAttribute("aria-selected", "false");
    });
  });

  describe("a change", () => {
    it("is a row of when, who, item, change and details", () => {
      renderPage();
      const table = screen.getByRole("table", { name: "Catalog changes" });
      const headers = within(table).getAllByRole("columnheader");
      expect(headers.map((h) => h.textContent)).toEqual(["When", "Who", "Item", "Change", "Details"]);
      const cells = within(rowAt("5 Dec 2026, 10:15")).getAllByRole("cell");
      expect(cells[0]).toHaveTextContent("5 Dec 2026, 10:15");
      expect(cells[1]).toHaveTextContent("Amaya Silva");
      expect(cells[2]).toHaveTextContent("Activity");
      expect(cells[2]).toHaveTextContent("Fire marshal");
      expect(cells[3]).toHaveTextContent("Edited");
      expect(cells[4]).toHaveTextContent("Coins: 5 → 7");
    });

    it("names the person by their email when their token gave no name", () => {
      history([change({ actorName: null, actorEmail: "nimal.perera@example.com" })]);
      renderPage();
      const cells = within(rowAt("5 Dec 2026, 10:15")).getAllByRole("cell");
      expect(cells[1]).toHaveTextContent("nimal.perera@example.com");
    });

    it("names the person by their email when their name is blank", () => {
      history([change({ actorName: "  ", actorEmail: "nimal.perera@example.com" })]);
      renderPage();
      expect(within(rowAt("5 Dec 2026, 10:15")).getAllByRole("cell")[1]).toHaveTextContent("nimal.perera@example.com");
    });

    it("lists the changes newest first, as the backend gave them, each in its own words", () => {
      history([edited, created, retired]);
      renderPage();
      const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
      expect(rows.map((r) => within(r).getAllByRole("cell")[3].textContent)).toEqual(["Edited", "Created", "Retired"]);
      expect(within(rowAt("3 Dec 2026, 16:40")).getAllByRole("cell")[2]).toHaveTextContent("Category");
      expect(within(rowAt("3 Dec 2026, 16:40")).getAllByRole("cell")[2]).toHaveTextContent("Safety");
      expect(within(rowAt("3 Dec 2026, 16:40")).getAllByRole("cell")[4]).toHaveTextContent("Active: on → off");
    });

    it("lists each field an edit changed, one to a line", () => {
      history([
        change({
          before: { name: "Marshal", coins: 5, maxPerYear: null },
          after: { name: "Fire marshal", coins: 7, maxPerYear: 2 },
        }),
      ]);
      renderPage();
      const lines = within(within(rowAt("5 Dec 2026, 10:15")).getAllByRole("cell")[4]).getAllByRole("listitem");
      expect(lines.map((l) => l.textContent)).toEqual([
        "Name: Marshal → Fire marshal",
        "Coins: 5 → 7",
        "Yearly limit: none → 2",
      ]);
    });

    it("lists a caption changed from empty to the word none, which an empty Details cell would hide", () => {
      history([
        change({
          entityType: "CATEGORY",
          before: { name: "Safety", caption: "" },
          after: { name: "Safety", caption: "none" },
        }),
      ]);
      renderPage();
      const lines = within(within(rowAt("5 Dec 2026, 10:15")).getAllByRole("cell")[4]).getAllByRole("listitem");
      expect(lines.map((l) => l.textContent)).toEqual(['Caption: none → "none"']);
    });

    it("words a category's icon change in the picker's labels", () => {
      history([
        change({
          entityType: "CATEGORY",
          entityId: "learning",
          before: { name: "Learning", caption: "", icon: "trophy", active: true, sortOrder: 1 },
          after: { name: "Learning", caption: "", icon: "leaf", active: true, sortOrder: 1 },
        }),
        change({
          id: 40,
          at: EARLIER,
          entityType: "CATEGORY",
          entityId: "learning",
          before: { name: "Learning", caption: "", icon: null, active: true, sortOrder: 1 },
          after: { name: "Learning", caption: "", icon: "trophy", active: true, sortOrder: 1 },
        }),
      ]);
      renderPage();
      const linesAt = (when: string) =>
        within(within(rowAt(when)).getAllByRole("cell")[4])
          .getAllByRole("listitem")
          .map((l) => l.textContent);
      expect(linesAt("5 Dec 2026, 10:15")).toEqual(["Icon: Trophy → Leaf"]);
      expect(linesAt("4 Dec 2026, 09:05")).toEqual(["Icon: Default → Trophy"]);
    });

    it("has no details for a create or a delete, which change no field", () => {
      history([created]);
      renderPage();
      const details = within(rowAt("4 Dec 2026, 09:05")).getAllByRole("cell")[4];
      expect(details).toBeEmptyDOMElement();
    });

    it("names a deleted item by what it was called", () => {
      history([change({ action: "deleted", after: null, before: { name: "Fire marshal", coins: 5 } })]);
      renderPage();
      const cells = within(rowAt("5 Dec 2026, 10:15")).getAllByRole("cell");
      expect(cells[2]).toHaveTextContent("Fire marshal");
      expect(cells[3]).toHaveTextContent("Deleted");
    });
  });

  describe("the filter", () => {
    it("asks for every change when the address has no filter, and shows no heading for an item", () => {
      renderPage();
      expect(lastFilter()).toEqual({});
      expect(screen.queryByRole("link", { name: "Show all changes" })).not.toBeInTheDocument();
      expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument();
    });

    it("asks for the item's changes, and names it with a way back to all of them", () => {
      renderPage(ITEM);
      expect(lastFilter()).toEqual({ entityType: "ACTIVITY", entityId: "fire-marshal" });
      expect(screen.getByRole("heading", { level: 2, name: "Changes to Fire marshal" })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Show all changes" })).toHaveAttribute(
        "href",
        "/people-ops/rewards/catalog/history",
      );
    });

    it("names the item by its newest change, which is its latest name", () => {
      history([
        change({ before: { name: "Marshal" }, after: { name: "Fire marshal" } }),
        change({ id: 40, action: "created", before: null, after: { name: "Marshal" } }),
      ]);
      renderPage(ITEM);
      expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Changes to Fire marshal");
    });

    it("names an item with no changes, a seeded one, by its name in the catalog", () => {
      history([]);
      hooks.useAdminCatalog.mockReturnValue({ data: adminCatalog() });
      renderPage(ITEM);
      expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Changes to Fire marshal");
      expect(screen.getByRole("heading", { level: 2 })).not.toHaveTextContent("fire-marshal");
    });

    it("names a group by its name in the catalog, by its kind", () => {
      history([]);
      hooks.useAdminCatalog.mockReturnValue({ data: adminCatalog() });
      renderPage("?entityType=SUBCATEGORY&entityId=safety");
      expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Changes to Safety");
      cleanup();
      renderPage("?entityType=CATEGORY&entityId=learning");
      expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Changes to Learning");
    });

    it("names the item by the catalog while its changes load", () => {
      hooks.useCatalogAudit.mockReturnValue(answer([], { data: undefined, isPending: true }));
      hooks.useAdminCatalog.mockReturnValue({ data: adminCatalog() });
      renderPage(ITEM);
      expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Changes to Fire marshal");
    });

    it("prefers the newest change's name to the catalog's", () => {
      history([change({ before: { name: "Marshal" }, after: { name: "Fire warden" } })]);
      hooks.useAdminCatalog.mockReturnValue({ data: adminCatalog() });
      renderPage(ITEM);
      expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Changes to Fire warden");
    });

    it("names an item with no changes that the catalog does not hold, a deleted one, by its id", () => {
      history([]);
      hooks.useAdminCatalog.mockReturnValue({ data: adminCatalog() });
      renderPage("?entityType=ACTIVITY&entityId=deleted-one");
      expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Changes to deleted-one");
      cleanup();
      // An id of another kind is not this item.
      renderPage("?entityType=CATEGORY&entityId=fire-marshal");
      expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Changes to fire-marshal");
    });

    it("names an item with no changes by its id when the catalog cannot be had", () => {
      history([]);
      hooks.useAdminCatalog.mockReturnValue({ data: undefined, isError: true });
      renderPage(ITEM);
      expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Changes to fire-marshal");
    });

    it("reads the catalog only when an item needs naming from it", () => {
      const wanted = () => hooks.useAdminCatalog.mock.lastCall?.[0]?.enabled;
      renderPage();
      expect(wanted()).toBe(false);
      cleanup();
      renderPage(ITEM);
      expect(wanted()).toBe(false);
      cleanup();
      history([]);
      renderPage(ITEM);
      expect(wanted()).toBe(true);
      cleanup();
      hooks.useCatalogAudit.mockReturnValue(answer([], { data: undefined, isPending: true }));
      renderPage(ITEM);
      expect(wanted()).toBe(true);
    });

    it("keeps the way back while the changes load or cannot be had", () => {
      hooks.useCatalogAudit.mockReturnValue(answer([], { data: undefined, isPending: true }));
      renderPage(ITEM);
      expect(screen.getByRole("link", { name: "Show all changes" })).toBeInTheDocument();
      cleanup();
      hooks.useCatalogAudit.mockReturnValue(
        answer([], { data: undefined, isError: true, error: new HttpError("/audit", 500, "{}") }),
      );
      renderPage(ITEM);
      expect(screen.getByRole("link", { name: "Show all changes" })).toBeInTheDocument();
    });

    it("Show all changes leaves the filter, and asks for every change", async () => {
      const user = renderPage(ITEM);
      await user.click(screen.getByRole("link", { name: "Show all changes" }));
      expect(where()).toBe("/people-ops/rewards/catalog/history");
      expect(lastFilter()).toEqual({});
      expect(screen.queryByRole("link", { name: "Show all changes" })).not.toBeInTheDocument();
    });

    it.each([
      ["a kind outside the three", "?entityType=OTHER&entityId=fire-marshal"],
      ["a kind without an id", "?entityType=ACTIVITY"],
      ["an id without a kind", "?entityId=fire-marshal"],
      ["an id that is not a slug", "?entityType=ACTIVITY&entityId=Bad_Slug"],
    ])("asks for every change for %s, and does not call it a filter", (_case, search) => {
      renderPage(search);
      expect(lastFilter()).toEqual({});
      expect(screen.queryByRole("link", { name: "Show all changes" })).not.toBeInTheDocument();
      for (const [filter] of hooks.useCatalogAudit.mock.calls) expect(filter).toEqual({});
    });
  });

  describe("loading more", () => {
    it("offers Load more while the history holds more, and asks for the next page", async () => {
      history([edited], { hasNextPage: true });
      const user = renderPage();
      await user.click(screen.getByRole("button", { name: "Load more" }));
      expect(fetchNextPage).toHaveBeenCalledTimes(1);
    });

    it("offers nothing once the history is all loaded", () => {
      renderPage();
      expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
    });

    it("says it is loading, and cannot be pressed again, while the next page loads", () => {
      history([edited], { hasNextPage: true, isFetching: true, isFetchingNextPage: true });
      renderPage();
      expect(screen.getByRole("button", { name: "Loading…" })).toBeDisabled();
    });

    it("cannot be pressed while the history is read again in the background, and keeps its words", () => {
      // A next page asked for now would cancel that read and be added to pages that are about to be replaced.
      history([edited], { hasNextPage: true, isFetching: true, isFetchingNextPage: false });
      renderPage();
      const button = screen.getByRole("button", { name: "Load more" });
      expect(button).toBeDisabled();
      fireEvent.click(button);
      expect(fetchNextPage).not.toHaveBeenCalled();
    });

    it("can be pressed again once the background read is done", async () => {
      history([edited], { hasNextPage: true, isFetching: false });
      const user = renderPage();
      await user.click(screen.getByRole("button", { name: "Load more" }));
      expect(fetchNextPage).toHaveBeenCalledTimes(1);
    });
  });

  describe("when there is nothing to list", () => {
    it("says there are no changes yet", () => {
      history([]);
      renderPage();
      expect(screen.getByText("No changes yet.")).toBeInTheDocument();
      expect(screen.queryByRole("table")).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
    });

    it("shows placeholders while the first page loads, and says nothing is empty yet", () => {
      hooks.useCatalogAudit.mockReturnValue(answer([], { data: undefined, isPending: true }));
      renderPage();
      expect(screen.getByRole("status", { name: "Loading the history" })).toHaveAttribute("aria-busy", "true");
      expect(screen.queryByText("No changes yet.")).not.toBeInTheDocument();
      expect(screen.queryByRole("table")).not.toBeInTheDocument();
    });
  });

  describe("when the history cannot be had", () => {
    it("says so with the server's words, and Retry asks again", async () => {
      const error = new HttpError("/audit", 403, JSON.stringify({ message: "Not for you." }));
      hooks.useCatalogAudit.mockReturnValue(answer([], { data: undefined, isError: true, error }));
      const user = renderPage();
      const notice = screen.getByRole("alert");
      expect(notice).toHaveTextContent("Couldn't load the history.");
      expect(notice).toHaveTextContent("Not for you.");
      expect(screen.queryByRole("table")).not.toBeInTheDocument();
      await user.click(within(notice).getByRole("button", { name: "Retry" }));
      expect(refetch).toHaveBeenCalledTimes(1);
    });

    it("keeps the heading and the tabs", () => {
      hooks.useCatalogAudit.mockReturnValue(
        answer([], { data: undefined, isError: true, error: new HttpError("/audit", 500, "{}") }),
      );
      renderPage();
      expect(screen.getByRole("heading", { level: 1, name: "Catalog" })).toBeInTheDocument();
      expect(screen.getByRole("tablist", { name: "Catalog" })).toBeInTheDocument();
    });

    it("keeps the changes it has when a refresh fails, and says so", async () => {
      history([edited], { isError: true, error: new HttpError("/audit", 503, "{}") });
      const user = renderPage();
      expect(screen.getByRole("alert")).toHaveTextContent("Couldn't refresh the history.");
      expect(screen.getByText("5 Dec 2026, 10:15")).toBeInTheDocument();
      await user.click(within(screen.getByRole("alert")).getByRole("button", { name: "Retry" }));
      expect(refetch).toHaveBeenCalledTimes(1);
      expect(fetchNextPage).not.toHaveBeenCalled();
    });

    it("keeps the changes it has when the next page fails, and Retry asks for that page", async () => {
      history([edited], {
        isError: true,
        error: new HttpError("/audit", 503, "{}"),
        hasNextPage: true,
        isFetchNextPageError: true,
      });
      const user = renderPage();
      expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load more changes.");
      expect(screen.getByText("5 Dec 2026, 10:15")).toBeInTheDocument();
      await user.click(within(screen.getByRole("alert")).getByRole("button", { name: "Retry" }));
      expect(fetchNextPage).toHaveBeenCalledTimes(1);
      expect(refetch).not.toHaveBeenCalled();
    });
  });
  describe("for People Operations, who read it to review the managers' changes", () => {
    beforeEach(asPeopleOps);

    /** Every `enabled` the page has handed the tree's hook. */
    const treeAsks = () => hooks.useAdminCatalog.mock.calls.map(([options]) => options?.enabled);

    it("shows the History tab alone, lit, with no Activities tab", () => {
      renderPage();
      const tabs = within(screen.getByRole("tablist", { name: "Catalog" })).getAllByRole("tab");
      expect(tabs.map((t) => t.textContent)).toEqual(["History"]);
      expect(tabs[0]).toHaveAttribute("href", "/people-ops/rewards/catalog/history");
      expect(tabs[0]).toHaveAttribute("aria-selected", "true");
      expect(screen.queryByRole("tab", { name: "Activities" })).not.toBeInTheDocument();
      expect(screen.queryByRole("link", { name: "Activities" })).not.toBeInTheDocument();
    });

    it("lists the changes as a manager sees them", () => {
      history([edited, created, retired]);
      renderPage();
      const table = screen.getByRole("table", { name: "Catalog changes" });
      expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
        "When",
        "Who",
        "Item",
        "Change",
        "Details",
      ]);
      const cells = within(rowAt("5 Dec 2026, 10:15")).getAllByRole("cell");
      expect(cells[1]).toHaveTextContent("Amaya Silva");
      expect(cells[2]).toHaveTextContent("Fire marshal");
      expect(cells[3]).toHaveTextContent("Edited");
      expect(cells[4]).toHaveTextContent("Coins: 5 → 7");
      expect(within(rowAt("3 Dec 2026, 16:40")).getAllByRole("cell")[3]).toHaveTextContent("Retired");
    });

    it("narrows the history to an item from a link, and Show all changes leaves the filter", async () => {
      const user = renderPage(ITEM);
      expect(lastFilter()).toEqual({ entityType: "ACTIVITY", entityId: "fire-marshal" });
      expect(screen.getByRole("heading", { level: 2, name: "Changes to Fire marshal" })).toBeInTheDocument();
      await user.click(screen.getByRole("link", { name: "Show all changes" }));
      expect(where()).toBe("/people-ops/rewards/catalog/history");
      expect(lastFilter()).toEqual({});
    });

    it("loads more as a manager does", async () => {
      history([edited], { hasNextPage: true });
      const user = renderPage();
      await user.click(screen.getByRole("button", { name: "Load more" }));
      expect(fetchNextPage).toHaveBeenCalledTimes(1);
    });

    it("never asks for the tree, which the backend refuses them, whatever the address", () => {
      renderPage();
      cleanup();
      renderPage(ITEM);
      cleanup();
      // An item with no change is the one case where a manager's page reads the tree to name it.
      history([]);
      renderPage(ITEM);
      cleanup();
      hooks.useCatalogAudit.mockReturnValue(answer([], { data: undefined, isPending: true }));
      renderPage(ITEM);
      expect(treeAsks().length).toBeGreaterThan(0);
      expect(treeAsks().every((enabled) => enabled === false)).toBe(true);
    });

    it("names an item with no changes by its id", () => {
      history([]);
      renderPage(ITEM);
      expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Changes to fire-marshal");
    });

    it("names it by its id even with a tree cached from when they managed the catalog", () => {
      // A query that is turned off still returns what is cached for the same person.
      hooks.useAdminCatalog.mockReturnValue({ data: adminCatalog() });
      history([]);
      renderPage(ITEM);
      expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Changes to fire-marshal");
    });

    it("offers nothing to edit: no item menus, no add buttons, no button but Load more", () => {
      history([edited, created, retired], { hasNextPage: true });
      renderPage();
      expect(screen.queryByRole("button", { name: /^Actions for/ })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^Add / })).not.toBeInTheDocument();
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
      expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Load more"]);
    });
  });

  describe("for a catalog manager", () => {
    it("shows both tabs and asks for the tree to name an item with no changes, as before", () => {
      history([]);
      hooks.useAdminCatalog.mockReturnValue({ data: adminCatalog() });
      renderPage(ITEM);
      const tabs = within(screen.getByRole("tablist", { name: "Catalog" })).getAllByRole("tab");
      expect(tabs.map((t) => t.textContent)).toEqual(["Activities", "History"]);
      expect(hooks.useAdminCatalog.mock.lastCall?.[0]).toEqual({ enabled: true });
      expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Changes to Fire marshal");
    });

    it("counts someone who is People Operations too as a manager", () => {
      who.me = me({ email: "amaya.silva@example.com", roles: ["people_ops", "catalog_manager"] });
      history([]);
      renderPage(ITEM);
      expect(within(screen.getByRole("tablist", { name: "Catalog" })).getAllByRole("tab")).toHaveLength(2);
      expect(hooks.useAdminCatalog.mock.lastCall?.[0]).toEqual({ enabled: true });
    });
  });
});
