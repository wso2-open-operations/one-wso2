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
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import type { RewardsAdminCatalog } from "@features/rewards/api/rewardsTypes";
import { adminCatalog } from "@features/rewards/testing/fixtures";

// The tree is read through its own hook, answered here. The write hook is the real one, spied on for what the page
// hands it and run against a mocked wire, so a refusal reaches the page as it does in the app.
const hooks = vi.hoisted(() => ({ catalog: {} as unknown, action: vi.fn() }));
const http = vi.hoisted(() => ({ authedPost: vi.fn(), authedDelete: vi.fn(), authedPut: vi.fn() }));

vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@hooks/useAsgardeoSub", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@hooks/useAsgardeoSub")>()),
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "nimal" }, retry: vi.fn() }),
}));
vi.mock("@config/previewFeatures", () => ({ isPreviewEnabled: () => true }));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isRewardsBackendConfigured: () => true,
}));
vi.mock("@api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@api/http")>()),
  authedPost: http.authedPost,
  authedDelete: http.authedDelete,
  authedPut: http.authedPut,
}));
vi.mock("../api/useAdminCatalog", () => ({ useAdminCatalog: () => hooks.catalog }));
// Only a catalog manager reaches this page: its route turns away anyone else.
vi.mock("@features/rewards/api/useRewardsUserInfo", async () => {
  const { me } = await import("@features/rewards/testing/fixtures");
  return { useRewardsUserInfo: () => ({ data: me({ roles: ["catalog_manager"] }) }) };
});
vi.mock("../api/useCatalogMutations", async (importOriginal) => {
  const original = await importOriginal<typeof import("../api/useCatalogMutations")>();
  return {
    ...original,
    useCatalogAction: () => {
      const real = original.useCatalogAction();
      return {
        ...real,
        mutate: (...args: Parameters<typeof real.mutate>) => {
          hooks.action(args[0]);
          real.mutate(...args);
        },
      };
    },
  };
});

import { HttpError } from "@api/http";
import { rewardsServiceUrls } from "@config/apiConfig";
import { rewardsAdminPaths } from "../rewardsAdminItems";
import { CATALOG_COPY, CATALOG_GONE } from "../util/catalogForm";
import CatalogPage from "./CatalogPage";

const refetch = vi.fn();

/** What the tree query answers: a loaded catalog, unless a case says otherwise. */
function answer(catalog: RewardsAdminCatalog | undefined, overrides: Record<string, unknown> = {}) {
  return {
    data: catalog,
    isPending: false,
    isError: false,
    error: null,
    isFetching: false,
    refetch,
    ...overrides,
  };
}
const withCatalog = (catalog: RewardsAdminCatalog = adminCatalog(), overrides: Record<string, unknown> = {}) => {
  hooks.catalog = answer(catalog, overrides);
};

/** The address the page is at, so a case can see what a click wrote to it. */
function Where() {
  const { pathname, search } = useLocation();
  return <div data-testid="where">{`${pathname}${search}`}</div>;
}
const where = (): string => screen.getByTestId("where").textContent ?? "";

function renderPage(search = "") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`${rewardsAdminPaths.catalog}${search}`]}>
        <Where />
        <Routes>
          <Route path={rewardsAdminPaths.catalog} element={<CatalogPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

const failure = (status: number, message: string, errorCode?: string) =>
  new HttpError(rewardsServiceUrls.adminCatalog, status, JSON.stringify({ message, errorCode }));

/** The row (an `li`) or the heading's block that names an item, to read what is shown with it. */
const rowOf = (name: string): HTMLElement => {
  const row = screen.getByText(name).closest("li");
  if (!row) throw new Error(`${name} is not in a row`);
  return row;
};
const openMenu = async (user: ReturnType<typeof userEvent.setup>, name: string) =>
  user.click(screen.getByRole("button", { name: `Actions for ${name}` }));
const menuItem = (label: string) =>
  within(screen.getByRole("menu")).getByRole("menuitem", { name: new RegExp(`^${label}`) });
const isDisabled = (el: HTMLElement) => el.getAttribute("aria-disabled") === "true";
const secondaryOf = (el: HTMLElement) => el.querySelector(".MuiListItemText-secondary")?.textContent;

/** The catalog with Safety's last active activity retired, so the sub-category holds only a retired one. */
function safetyWithOnlyRetired(): RewardsAdminCatalog {
  const base = adminCatalog();
  const [learning, workplace, tenure] = base.categories;
  const [safety] = workplace.subcategories;
  const retired = safety.activities.map((a) => ({ ...a, active: false }));
  return { categories: [learning, { ...workplace, subcategories: [{ ...safety, activities: retired }] }, tenure] };
}

/** The catalog with First aid refresher active again, so Safety holds two active activities. */
function safetyWithTwoActive(): RewardsAdminCatalog {
  const base = adminCatalog();
  const [learning, workplace, tenure] = base.categories;
  const [safety] = workplace.subcategories;
  const both = safety.activities.map((a) => ({ ...a, active: true }));
  return { categories: [learning, { ...workplace, subcategories: [{ ...safety, activities: both }] }, tenure] };
}

/** The catalog with Workplace retired, and everything inside it. */
function workplaceRetired(): RewardsAdminCatalog {
  const base = adminCatalog();
  const [learning, workplace, tenure] = base.categories;
  const [safety] = workplace.subcategories;
  const retiredSafety = {
    ...safety,
    active: false,
    activities: safety.activities.map((a) => ({ ...a, active: false })),
  };
  return {
    categories: [learning, { ...workplace, active: false, subcategories: [retiredSafety] }, tenure],
  };
}

/** The catalog as it reads once First aid refresher is deleted: Safety holds Fire marshal only. */
function safetyWithoutFirstAid(): RewardsAdminCatalog {
  const base = adminCatalog();
  const [learning, workplace, tenure] = base.categories;
  const [safety] = workplace.subcategories;
  return {
    categories: [
      learning,
      { ...workplace, subcategories: [{ ...safety, activities: safety.activities.slice(0, 1) }] },
      tenure,
    ],
  };
}

/** The catalog with an empty category, Wellbeing, after the others. */
function withEmptyCategory(): RewardsAdminCatalog {
  const base = adminCatalog();
  const wellbeing = { ...base.categories[0], id: "wellbeing", name: "Wellbeing", subcategories: [] };
  return { categories: [...base.categories, wellbeing] };
}

/**
 * The catalog with a category and a sub-category that share an id, as the backend allows: ids are unique only within
 * a kind. Volunteering holds Volunteering projects, which has the same id, and Mentoring.
 */
function withSharedId(): RewardsAdminCatalog {
  const base = adminCatalog();
  const volunteering = {
    id: "volunteering",
    name: "Volunteering",
    caption: "",
    active: true,
    version: 0,
    subcategories: [
      {
        id: "volunteering",
        categoryId: "volunteering",
        name: "Volunteering projects",
        active: true,
        version: 0,
        activities: [],
      },
      { id: "mentoring", categoryId: "volunteering", name: "Mentoring", active: true, version: 0, activities: [] },
    ],
  };
  return { categories: [...base.categories, volunteering] };
}

/** The same catalog once Volunteering projects is gone. */
function sharedIdWithoutProjects(): RewardsAdminCatalog {
  const { categories } = withSharedId();
  const volunteering = categories[categories.length - 1];
  return {
    categories: [...categories.slice(0, -1), { ...volunteering, subcategories: volunteering.subcategories.slice(1) }],
  };
}

/** Holds the answer to the next write until the returned function is called. */
function holdNextWrite(): () => void {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  http.authedPost.mockImplementationOnce(async () => {
    await gate;
    return null;
  });
  return release;
}

const menuClosed = () => waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
const menuButtons = () => screen.getAllByRole("button", { name: /^Actions for / });

beforeEach(() => {
  hooks.action.mockReset();
  http.authedPost.mockReset().mockResolvedValue(null);
  http.authedDelete.mockReset().mockResolvedValue(undefined);
  http.authedPut.mockReset().mockResolvedValue(null);
  refetch.mockReset();
  withCatalog();
});

afterEach(() => {
  cleanup();
});

describe("the Catalog page", () => {
  describe("the heading and the tabs", () => {
    it("has the overline, exactly one h1, and the help line", () => {
      renderPage();
      expect(screen.getByText("Rewards")).toBeInTheDocument();
      const headings = screen.getAllByRole("heading", { level: 1 });
      expect(headings).toHaveLength(1);
      expect(headings[0]).toHaveTextContent("Catalog");
      expect(
        screen.getByText(
          "Changes are live: employees see them within 5 minutes. " +
            "Claims already sent keep the coins and names they were sent with.",
        ),
      ).toBeInTheDocument();
    });

    it("names the screen in the browser title", () => {
      renderPage();
      expect(document.title).toBe("Catalog · Rewards · One App");
    });

    it("has the tabs Activities and History, as links, with Activities selected", () => {
      renderPage();
      const tabs = screen.getByRole("tablist", { name: "Catalog" });
      expect(within(tabs).getByRole("tab", { name: "Activities" })).toHaveAttribute("aria-selected", "true");
      expect(within(tabs).getByRole("tab", { name: "Activities" })).toHaveAttribute("href", rewardsAdminPaths.catalog);
      expect(within(tabs).getByRole("tab", { name: "History" })).toHaveAttribute("aria-selected", "false");
      expect(within(tabs).getByRole("tab", { name: "History" })).toHaveAttribute(
        "href",
        rewardsAdminPaths.catalogHistory(),
      );
    });
  });

  describe("the tree", () => {
    it("shows each category, sub-category and activity with what it pays, its limit and its approver", () => {
      renderPage();
      expect(screen.getByRole("heading", { level: 2, name: "Learning" })).toBeInTheDocument();
      expect(screen.getByText("Certifications")).toBeInTheDocument();
      const row = rowOf("External certification passed (job-related)");
      expect(within(row).getByText("10 coins")).toBeInTheDocument();
      expect(within(row).getByText("Up to twice a year")).toBeInTheDocument();
      expect(within(row).getByText("Lead")).toBeInTheDocument();
      expect(screen.getByText("Certifications, hackathons")).toBeInTheDocument();
    });

    it("words the approver as the form's option does, and the limit as the Activities list does", () => {
      renderPage();
      const row = rowOf("Fire marshal");
      expect(within(row).getByText("People Operations")).toBeInTheDocument();
      expect(within(row).getByText("Once a year")).toBeInTheDocument();
      expect(within(rowOf("Win a hackathon")).getByText("No yearly limit")).toBeInTheDocument();
    });

    it("marks the hackathon activity with a Hackathon chip, and no other", () => {
      renderPage();
      expect(within(rowOf("Win a hackathon")).getByText("Hackathon")).toBeInTheDocument();
      expect(screen.getAllByText("Hackathon")).toHaveLength(1);
    });

    it("shows an automatic activity as added automatically, and its menu offers History only", async () => {
      const user = renderPage();
      expect(within(rowOf("Work anniversary")).getByText("Added automatically")).toBeInTheDocument();
      expect(within(rowOf("Work anniversary")).getByText("Every anniversary")).toBeInTheDocument();
      await openMenu(user, "Work anniversary");
      expect(within(screen.getByRole("menu")).getAllByRole("menuitem")).toHaveLength(1);
      expect(menuItem("History")).toHaveAttribute(
        "href",
        rewardsAdminPaths.catalogHistory({ entityType: "ACTIVITY", entityId: "work-anniversary" }),
      );
    });

    it("has a menu on every row, named for it", () => {
      renderPage();
      for (const name of ["Learning", "Certifications", "External certification passed (job-related)", "Tenure"]) {
        expect(screen.getByRole("button", { name: `Actions for ${name}` })).toBeInTheDocument();
      }
    });

    it("names each repeated Add button for the row it adds to", () => {
      renderPage();
      const addSub = screen.getByRole("button", { name: "Add sub-category to Learning" });
      expect(addSub).toHaveTextContent("Add sub-category");
      expect(screen.getByRole("button", { name: "Add activity to Safety" })).toHaveTextContent("Add activity");
    });
  });

  describe("Show retired", () => {
    it("hides a retired activity, and says nothing of retired chips", () => {
      renderPage();
      expect(screen.queryByText("First aid refresher")).not.toBeInTheDocument();
      expect(screen.queryByText("Retired")).not.toBeInTheDocument();
      expect(screen.getByRole("switch", { name: "Show retired" })).not.toBeChecked();
    });

    it("shows it, chipped Retired, once Show retired is on, and writes ?retired=1", async () => {
      const user = renderPage();
      await user.click(screen.getByRole("switch", { name: "Show retired" }));
      expect(where()).toBe(`${rewardsAdminPaths.catalog}?retired=1`);
      expect(within(rowOf("First aid refresher")).getByText("Retired")).toBeInTheDocument();
      expect(screen.getByRole("switch", { name: "Show retired" })).toBeChecked();
    });

    it("opens with retired rows from ?retired=1, and turning it off drops the query", async () => {
      const user = renderPage("?retired=1");
      expect(screen.getByRole("switch", { name: "Show retired" })).toBeChecked();
      expect(screen.getByText("First aid refresher")).toBeInTheDocument();
      await user.click(screen.getByRole("switch", { name: "Show retired" }));
      expect(where()).toBe(rewardsAdminPaths.catalog);
      expect(screen.queryByText("First aid refresher")).not.toBeInTheDocument();
    });

    it("greys a retired row as well as chipping it", () => {
      renderPage("?retired=1");
      const row = rowOf("First aid refresher");
      expect(getComputedStyle(row).color).not.toBe(getComputedStyle(rowOf("Fire marshal")).color);
    });
  });

  describe("moving", () => {
    it("disables Move up on the first category, with its reason, and leaves Move down open", async () => {
      const user = renderPage();
      await openMenu(user, "Learning");
      expect(isDisabled(menuItem("Move up"))).toBe(true);
      expect(secondaryOf(menuItem("Move up"))).toBe("Already first.");
      expect(isDisabled(menuItem("Move down"))).toBe(false);
    });

    it("disables Move down on the last category", async () => {
      const user = renderPage();
      await openMenu(user, "Tenure");
      expect(isDisabled(menuItem("Move down"))).toBe(true);
      expect(isDisabled(menuItem("Move up"))).toBe(false);
    });

    it("moves a category at once, sending the action with no version", async () => {
      const user = renderPage();
      await openMenu(user, "Learning");
      await user.click(menuItem("Move down"));
      expect(hooks.action).toHaveBeenCalledTimes(1);
      expect(hooks.action).toHaveBeenCalledWith({ kind: "CATEGORY", id: "learning", action: "down" });
      await waitFor(() =>
        expect(http.authedPost).toHaveBeenCalledWith(
          rewardsServiceUrls.adminCatalogMove("categories", "learning"),
          "token",
          { direction: "down" },
        ),
      );
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("moves an activity up with its kind and id", async () => {
      withCatalog(safetyWithTwoActive());
      const user = renderPage();
      await openMenu(user, "First aid refresher");
      await user.click(menuItem("Move up"));
      expect(hooks.action).toHaveBeenCalledWith({ kind: "ACTIVITY", id: "first-aid-refresher", action: "up" });
    });

    it("moves a sub-category up, and counts its place among its own category's sub-categories", async () => {
      const user = renderPage();
      await openMenu(user, "Certifications");
      expect(isDisabled(menuItem("Move up"))).toBe(true);
      expect(isDisabled(menuItem("Move down"))).toBe(false);
      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
      await openMenu(user, "Hackathons");
      await user.click(menuItem("Move up"));
      expect(hooks.action).toHaveBeenCalledWith({ kind: "SUBCATEGORY", id: "hackathons", action: "up" });
    });

    it("counts an item's place among its active siblings only: the only active one has no move", async () => {
      // Fire marshal has a retired sibling after it; with Show retired on or off it is the first and last active.
      for (const search of ["", "?retired=1"]) {
        const user = renderPage(search);
        await openMenu(user, "Fire marshal");
        expect(isDisabled(menuItem("Move up"))).toBe(true);
        expect(isDisabled(menuItem("Move down"))).toBe(true);
        cleanup();
      }
    });

    it("holds every row's menu and marks the tree busy while a move is pending, then lets go", async () => {
      const release = holdNextWrite();
      const user = renderPage();
      expect(document.querySelector('[aria-busy="true"]')).toBeNull();
      await openMenu(user, "Learning");
      await user.click(menuItem("Move down"));
      await menuClosed();

      await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).not.toBeNull());
      expect(menuButtons().length).toBeGreaterThan(5);
      for (const button of menuButtons()) expect(button).toBeDisabled();
      expect(screen.getByRole("button", { name: "Actions for Learning" })).toHaveAccessibleName("Actions for Learning");

      act(() => release());
      await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeNull());
      for (const button of menuButtons()) expect(button).toBeEnabled();
    });

    it("lets the menus go again after a move that was refused", async () => {
      http.authedPost.mockRejectedValue(failure(503, "The catalog is busy. Try again in a moment.", "catalog_busy"));
      const user = renderPage();
      await openMenu(user, "Learning");
      await user.click(menuItem("Move down"));
      await screen.findByRole("alert");
      for (const button of menuButtons()) expect(button).toBeEnabled();
      expect(document.querySelector('[aria-busy="true"]')).toBeNull();
    });

    it("gives focus to the moved item's menu button once the move is done, though its row moved", async () => {
      const release = holdNextWrite();
      const user = renderPage();
      await openMenu(user, "Learning");
      await user.click(menuItem("Move down"));
      await menuClosed();

      // The tree as it is read again after the move: Learning is now the second category. A browser blurs a focused
      // button that is re-inserted (or disabled), which jsdom does not, so the blur is made here.
      const [learning, workplace, tenure] = adminCatalog().categories;
      withCatalog({ categories: [workplace, learning, tenure] });
      act(() => (document.activeElement as HTMLElement | null)?.blur());
      expect(document.body).toHaveFocus();
      act(() => release());

      await waitFor(() => expect(screen.getByRole("button", { name: "Actions for Learning" })).toBeEnabled());
      expect(screen.getByRole("button", { name: "Actions for Learning" })).toHaveFocus();
    });

    it("gives focus back to the moved item's menu button after a move up too", async () => {
      withCatalog(safetyWithTwoActive());
      const release = holdNextWrite();
      const user = renderPage();
      await openMenu(user, "First aid refresher");
      await user.click(menuItem("Move up"));
      await menuClosed();
      const base = safetyWithTwoActive();
      const [learning, workplace, tenure] = base.categories;
      const [safety] = workplace.subcategories;
      const [fireMarshal, firstAid] = safety.activities;
      const reordered = { ...safety, activities: [firstAid, fireMarshal] };
      withCatalog({ categories: [learning, { ...workplace, subcategories: [reordered] }, tenure] });
      act(() => (document.activeElement as HTMLElement | null)?.blur());
      act(() => release());

      const moved = () => screen.getByRole("button", { name: "Actions for First aid refresher" });
      await waitFor(() => expect(moved()).toBeEnabled());
      expect(moved()).toHaveFocus();
    });

    describe("while a move is pending", () => {
      /** Starts a move of Learning that is answered only when the returned `fail` or `release` is called. */
      async function startHeldMove() {
        let fail: (reason: unknown) => void = () => {};
        let release: () => void = () => {};
        http.authedPost.mockImplementationOnce(
          () =>
            new Promise((resolve, reject) => {
              release = () => resolve(null);
              fail = reject;
            }),
        );
        const user = renderPage();
        await openMenu(user, "Learning");
        await user.click(menuItem("Move down"));
        await menuClosed();
        await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).not.toBeNull());
        return { user, fail: (e: unknown) => act(() => fail(e)), release: () => act(() => release()) };
      }

      it("holds New category and every Add button, as it holds every menu", async () => {
        const { release } = await startHeldMove();
        expect(screen.getByRole("button", { name: "New category" })).toBeDisabled();
        const adds = screen.getAllByRole("button", { name: /^Add (sub-category|activity) to / });
        expect(adds.length).toBeGreaterThan(3);
        for (const button of adds) expect(button).toBeDisabled();

        release();
        await waitFor(() => expect(screen.getByRole("button", { name: "New category" })).toBeEnabled());
        for (const button of screen.getAllByRole("button", { name: /^Add (sub-category|activity) to / })) {
          expect(button).toBeEnabled();
        }
      });

      it("opens no form from them, and does not reset the move: its refusal still shows", async () => {
        const { fail } = await startHeldMove();
        fireEvent.click(screen.getByRole("button", { name: "New category" }));
        fireEvent.click(screen.getByRole("button", { name: "Add activity to Safety" }));
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
        for (const button of menuButtons()) expect(button).toBeDisabled();

        fail(failure(503, "The catalog is busy. Try again in a moment.", "catalog_busy"));
        expect(await screen.findByRole("alert")).toHaveTextContent("The catalog is busy. Try again in a moment.");
        expect(document.querySelector('[aria-busy="true"]')).toBeNull();
        for (const button of menuButtons()) expect(button).toBeEnabled();
      });

      it("gives focus to the moved item's menu button once it settles, as nothing reset it", async () => {
        const { release } = await startHeldMove();
        fireEvent.click(screen.getByRole("button", { name: "New category" }));
        const [learning, workplace, tenure] = adminCatalog().categories;
        withCatalog({ categories: [workplace, learning, tenure] });
        act(() => (document.activeElement as HTMLElement | null)?.blur());
        release();
        await waitFor(() => expect(screen.getByRole("button", { name: "Actions for Learning" })).toBeEnabled());
        expect(screen.getByRole("button", { name: "Actions for Learning" })).toHaveFocus();
      });

      it("opens a form again once the move has settled", async () => {
        const { user, release } = await startHeldMove();
        release();
        await waitFor(() => expect(screen.getByRole("button", { name: "New category" })).toBeEnabled());
        await user.click(screen.getByRole("button", { name: "New category" }));
        expect(await screen.findByRole("dialog", { name: "New Category" })).toBeInTheDocument();
      });
    });

    it("a move refused for a deleted item says so in the catalog's words, not the server's", async () => {
      // The backend's real 404: a generic router message with no code.
      http.authedPost.mockRejectedValue(failure(404, "The requested resource was not found!"));
      const user = renderPage();
      await openMenu(user, "Learning");
      await user.click(menuItem("Move down"));
      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent(CATALOG_GONE);
      expect(alert).not.toHaveTextContent("The requested resource was not found!");
      expect(within(alert).queryByRole("button", { name: "Reload" })).not.toBeInTheDocument();
    });

    it("words a move refused for a rule in the form's own words", async () => {
      http.authedPost.mockRejectedValue(failure(409, "Server words.", "automatic_activity"));
      const user = renderPage();
      await openMenu(user, "Hackathons");
      await user.click(menuItem("Move up"));
      expect(await screen.findByRole("alert")).toHaveTextContent(CATALOG_COPY.automatic_activity);
    });

    it("lets the alert be dismissed", async () => {
      http.authedPost.mockRejectedValue(failure(503, "The catalog is busy. Try again in a moment.", "catalog_busy"));
      const user = renderPage();
      await openMenu(user, "Learning");
      await user.click(menuItem("Move down"));
      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent("The catalog is busy. Try again in a moment.");
      await user.click(within(alert).getByRole("button", { name: "Close" }));
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });

  describe("an action the backend would refuse", () => {
    it("disables Delete on the claimed activity, with its reason", async () => {
      const user = renderPage();
      await openMenu(user, "External certification passed (job-related)");
      expect(isDisabled(menuItem("Delete"))).toBe(true);
      expect(secondaryOf(menuItem("Delete"))).toBe(CATALOG_COPY.in_use);
      // Retiring it is open.
      expect(isDisabled(menuItem("Retire"))).toBe(false);
    });

    it("disables Retire on a sub-category with an active activity, with its reason", async () => {
      const user = renderPage();
      await openMenu(user, "Safety");
      expect(isDisabled(menuItem("Retire"))).toBe(true);
      expect(secondaryOf(menuItem("Retire"))).toBe(CATALOG_COPY.has_active_children);
    });

    it("disables Delete on a sub-category holding only a retired activity, though that row is hidden", async () => {
      withCatalog(safetyWithOnlyRetired());
      const user = renderPage();
      expect(screen.queryByText("First aid refresher")).not.toBeInTheDocument();
      await openMenu(user, "Safety");
      expect(isDisabled(menuItem("Delete"))).toBe(true);
      expect(secondaryOf(menuItem("Delete"))).toBe(CATALOG_COPY.has_children);
      // Nothing active is inside, so retiring it is open.
      expect(isDisabled(menuItem("Retire"))).toBe(false);
    });

    it("disables Restore of an activity under a retired sub-category, with its reason", async () => {
      withCatalog(workplaceRetired());
      const user = renderPage("?retired=1");
      await openMenu(user, "First aid refresher");
      expect(isDisabled(menuItem("Restore"))).toBe(true);
      expect(secondaryOf(menuItem("Restore"))).toBe(CATALOG_COPY.parent_retired);
    });

    it("offers a retired activity under an active sub-category Restore, Delete and History", async () => {
      const user = renderPage("?retired=1");
      await openMenu(user, "First aid refresher");
      expect(within(screen.getByRole("menu")).getAllByRole("menuitem")).toHaveLength(3);
      expect(isDisabled(menuItem("Restore"))).toBe(false);
      expect(isDisabled(menuItem("Delete"))).toBe(false);
    });

    it("disables both Add buttons under a retired category and sub-category, naming the reason beside them", () => {
      withCatalog(workplaceRetired());
      renderPage("?retired=1");
      const addSub = screen.getByRole("button", { name: "Add sub-category to Workplace" });
      const addActivity = screen.getByRole("button", { name: "Add activity to Safety" });
      for (const button of [addSub, addActivity]) {
        expect(button).toBeDisabled();
        expect(button).toHaveAccessibleDescription("Restore it to add anything to it.");
      }
      expect(screen.getByRole("button", { name: "Add sub-category to Learning" })).toBeEnabled();
    });
  });

  describe("retire, restore and delete", () => {
    it("asks before retiring, and sends the item's version once confirmed", async () => {
      const user = renderPage();
      await openMenu(user, "External certification passed (job-related)");
      await user.click(menuItem("Retire"));

      const dialog = await screen.findByRole("dialog", { name: "Retire External certification passed (job-related)?" });
      expect(hooks.action).not.toHaveBeenCalled();
      await user.click(within(dialog).getByRole("button", { name: "Retire" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(hooks.action).toHaveBeenCalledWith({
        kind: "ACTIVITY",
        id: "external-certification",
        version: 2,
        action: "retire",
      });
    });

    it("asks before restoring and before deleting, naming the item", async () => {
      const user = renderPage("?retired=1");
      await openMenu(user, "First aid refresher");
      await user.click(menuItem("Restore"));
      expect(await screen.findByRole("dialog", { name: "Restore First aid refresher?" })).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      await openMenu(user, "First aid refresher");
      await user.click(menuItem("Delete"));
      expect(await screen.findByRole("dialog", { name: "Delete First aid refresher?" })).toBeInTheDocument();
      expect(hooks.action).not.toHaveBeenCalled();
    });
  });

  describe("where focus goes when a confirmed write removes the row that was acted on", () => {
    it("is the parent's menu button after a retire that hides the row", async () => {
      const user = renderPage();
      await openMenu(user, "Fire marshal");
      await user.click(menuItem("Retire"));
      const dialog = await screen.findByRole("dialog", { name: "Retire Fire marshal?" });

      // The tree as it is read again once it is retired: with Show retired off, the row is gone.
      withCatalog(safetyWithOnlyRetired());
      await user.click(within(dialog).getByRole("button", { name: "Retire" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      expect(screen.queryByText("Fire marshal")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Actions for Safety" })).toHaveFocus();
    });

    it("is the row's own menu button after a retire that leaves the row on screen (Show retired on)", async () => {
      const user = renderPage("?retired=1");
      await openMenu(user, "Fire marshal");
      await user.click(menuItem("Retire"));
      const dialog = await screen.findByRole("dialog", { name: "Retire Fire marshal?" });
      withCatalog(safetyWithOnlyRetired());
      await user.click(within(dialog).getByRole("button", { name: "Retire" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      expect(within(rowOf("Fire marshal")).getByText("Retired")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Actions for Fire marshal" })).toHaveFocus();
    });

    it("is the parent's menu button after a delete", async () => {
      const user = renderPage("?retired=1");
      await openMenu(user, "First aid refresher");
      await user.click(menuItem("Delete"));
      const dialog = await screen.findByRole("dialog", { name: "Delete First aid refresher?" });
      withCatalog(safetyWithoutFirstAid());
      await user.click(within(dialog).getByRole("button", { name: "Delete" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      expect(screen.queryByText("First aid refresher")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Actions for Safety" })).toHaveFocus();
    });

    it("is the heading when the row that went has no parent, as a deleted category", async () => {
      withCatalog(withEmptyCategory());
      const user = renderPage();
      await openMenu(user, "Wellbeing");
      await user.click(menuItem("Delete"));
      const dialog = await screen.findByRole("dialog", { name: "Delete Wellbeing?" });
      withCatalog(adminCatalog());
      await user.click(within(dialog).getByRole("button", { name: "Delete" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      expect(screen.queryByText("Wellbeing")).not.toBeInTheDocument();
      expect(screen.getByRole("heading", { level: 1, name: "Catalog" })).toHaveFocus();
    });

    describe("when a category and a sub-category share an id", () => {
      /** Moves the item named `name` with its menu, and has focus lost the way a browser loses it on a re-read. */
      async function moveAndLoseFocus(name: string, direction: "Move up" | "Move down") {
        withCatalog(withSharedId());
        const release = holdNextWrite();
        const user = renderPage();
        await openMenu(user, name);
        await user.click(menuItem(direction));
        await menuClosed();
        act(() => (document.activeElement as HTMLElement | null)?.blur());
        act(() => release());
        await waitFor(() => expect(screen.getByRole("button", { name: `Actions for ${name}` })).toBeEnabled());
      }

      it("is the category's own menu button after the category moved, not the sub-category's", async () => {
        await moveAndLoseFocus("Volunteering", "Move up");
        expect(screen.getByRole("button", { name: "Actions for Volunteering" })).toHaveFocus();
      });

      it("is the sub-category's own menu button after the sub-category moved, not the category's", async () => {
        await moveAndLoseFocus("Volunteering projects", "Move down");
        expect(screen.getByRole("button", { name: "Actions for Volunteering projects" })).toHaveFocus();
      });

      it("is the category's menu button after the sub-category of its id was deleted", async () => {
        withCatalog(withSharedId());
        const user = renderPage();
        await openMenu(user, "Volunteering projects");
        await user.click(menuItem("Delete"));
        const dialog = await screen.findByRole("dialog", { name: "Delete Volunteering projects?" });
        withCatalog(sharedIdWithoutProjects());
        await user.click(within(dialog).getByRole("button", { name: "Delete" }));
        await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

        expect(screen.queryByText("Volunteering projects")).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Actions for Volunteering" })).toHaveFocus();
      });
    });

    it("is the row's menu button again after Cancel", async () => {
      const user = renderPage();
      await openMenu(user, "Fire marshal");
      await user.click(menuItem("Retire"));
      await user.click(await screen.findByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(screen.getByRole("button", { name: "Actions for Fire marshal" })).toHaveFocus();
    });

    it("is the parent's menu button when an edit's Close finds the row gone", async () => {
      http.authedPut.mockRejectedValue(failure(404, "The requested resource was not found!"));
      const user = renderPage();
      await openMenu(user, "Fire marshal");
      await user.click(menuItem("Edit"));
      const dialog = await screen.findByRole("dialog", { name: "Edit Activity" });
      withCatalog(safetyWithOnlyRetired());
      await user.click(within(dialog).getByRole("button", { name: "Save" }));
      await within(dialog).findByText(CATALOG_GONE);
      await user.click(within(dialog).getByRole("button", { name: "Close" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      expect(screen.getByRole("button", { name: "Actions for Safety" })).toHaveFocus();
    });
  });

  describe("the forms", () => {
    it("opens the New Category dialog from New category", async () => {
      const user = renderPage();
      await user.click(screen.getByRole("button", { name: "New category" }));
      expect(await screen.findByRole("dialog", { name: "New Category" })).toBeInTheDocument();
    });

    it("opens the Edit Category dialog from the category's menu, holding its name", async () => {
      const user = renderPage();
      await openMenu(user, "Learning");
      await user.click(menuItem("Edit"));
      const dialog = await screen.findByRole("dialog", { name: "Edit Category" });
      expect(within(dialog).getByRole("textbox", { name: /^Name/ })).toHaveValue("Learning");
    });

    it("opens New Sub-category for the category it was pressed under", async () => {
      const user = renderPage();
      await user.click(screen.getByRole("button", { name: "Add sub-category to Learning" }));
      expect(await screen.findByRole("dialog", { name: "New Sub-category" })).toBeInTheDocument();
    });

    it("opens Edit Sub-category with its name", async () => {
      const user = renderPage();
      await openMenu(user, "Safety");
      await user.click(menuItem("Edit"));
      const dialog = await screen.findByRole("dialog", { name: "Edit Sub-category" });
      expect(within(dialog).getByRole("textbox", { name: /^Name/ })).toHaveValue("Safety");
    });

    it("opens New Activity for the sub-category it was pressed under, and names it", async () => {
      const user = renderPage();
      await user.click(screen.getByRole("button", { name: "Add activity to Safety" }));
      const dialog = await screen.findByRole("dialog", { name: "New Activity" });
      expect(dialog).toHaveTextContent("Safety");
    });

    it("opens Edit Activity with the activity's own fields", async () => {
      const user = renderPage();
      await openMenu(user, "Fire marshal");
      await user.click(menuItem("Edit"));
      const dialog = await screen.findByRole("dialog", { name: "Edit Activity" });
      expect(within(dialog).getByRole("textbox", { name: /^Name/ })).toHaveValue("Fire marshal");
      expect(within(dialog).getByRole("textbox", { name: /^Coins/ })).toHaveValue("5");
    });

    it("closes a form with Cancel", async () => {
      const user = renderPage();
      await user.click(screen.getByRole("button", { name: "New category" }));
      await user.click(await screen.findByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    });

    it("opens a form with focus on its Name, and gives focus back to the button that opened it on Cancel", async () => {
      const user = renderPage();
      const opener = screen.getByRole("button", { name: "Add activity to Safety" });
      await user.click(opener);
      const dialog = await screen.findByRole("dialog", { name: "New Activity" });
      expect(within(dialog).getByRole("textbox", { name: /^Name/ })).toHaveFocus();

      await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(opener).toHaveFocus();
    });

    it("gives focus back to the button that opened New category on Escape", async () => {
      const user = renderPage();
      const opener = screen.getByRole("button", { name: "New category" });
      await user.click(opener);
      await screen.findByRole("dialog", { name: "New Category" });
      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(opener).toHaveFocus();
    });
  });

  describe("loading, failing and empty", () => {
    it("shows a busy placeholder while the tree loads, and no controls that need it", () => {
      hooks.catalog = answer(undefined, { isPending: true });
      renderPage();
      expect(screen.getByRole("status", { name: "Loading the catalog" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "New category" })).not.toBeInTheDocument();
    });

    it("says it could not load the tree, with the cause and a Retry that reads it again", async () => {
      hooks.catalog = answer(undefined, { isError: true, error: failure(500, "The catalog is unavailable.") });
      const user = renderPage();
      expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load the catalog. The catalog is unavailable.");
      await user.click(screen.getByRole("button", { name: "Retry" }));
      expect(refetch).toHaveBeenCalledTimes(1);
    });

    it("keeps the tree it had when a refresh fails, and says so above it", () => {
      withCatalog(adminCatalog(), { isError: true, error: failure(500, "The catalog is unavailable.") });
      renderPage();
      expect(screen.getByRole("alert")).toHaveTextContent("Couldn't refresh the catalog. The catalog is unavailable.");
      expect(screen.getByRole("heading", { level: 2, name: "Learning" })).toBeInTheDocument();
    });

    it("invites a first category when there are none, and still offers New category", () => {
      withCatalog({ categories: [] });
      renderPage();
      expect(screen.getByText("There are no categories yet.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "New category" })).toBeEnabled();
    });

    it("says so when every category is retired and retired ones are hidden", () => {
      const [learning] = adminCatalog().categories;
      withCatalog({ categories: [{ ...learning, active: false, subcategories: [] }] });
      renderPage();
      expect(screen.getByText("Every category is retired. Turn on Show retired to see them.")).toBeInTheDocument();
    });

    it("tells an empty sub-category from a missing one", () => {
      const [learning] = adminCatalog().categories;
      withCatalog({
        categories: [{ ...learning, subcategories: [{ ...learning.subcategories[0], activities: [] }] }],
      });
      renderPage();
      expect(screen.getByText("No activities to show.")).toBeInTheDocument();
    });
  });
});
