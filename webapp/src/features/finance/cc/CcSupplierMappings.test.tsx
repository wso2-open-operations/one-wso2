/**
 * Copyright (c) 2026, WSO2 LLC. (https://www.wso2.com).
 *
 * WSO2 LLC. licenses this file to you under the Apache License,
 * Version 2.0 (the "License"); you may not use this file except
 * in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied. See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

import { HttpError } from "@api/http";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CcSupplierMapping, CcSupplierMappingInput, CcSupplierMappingPatch } from "./ccTypes";
import { CC_SUPPLIER_WARNING } from "./ccUiText";

const unconfigured = (id: number, matchValue: string): CcSupplierMapping => ({
  id,
  matchValue,
  supplierName: null,
  active: false,
});
const configured = (id: number, matchValue: string, supplierName: string, active = true): CcSupplierMapping => ({
  id,
  matchValue,
  supplierName,
  active,
});

const state = {
  rows: [] as CcSupplierMapping[],
  loading: false,
  fails: false,
  refetches: 0,
  refreshes: 0,
  /** Whether a refresh brings in what the saves sent, as the backend would. Off, it only counts. */
  refreshApplies: false,
  /** Whether a refresh waits for `releaseRefresh`. */
  refreshHeld: false,
  /** Whether the last refetch failed while the rows loaded earlier are still held. */
  refetchFails: false,
};

/** What the mocked backend does: which requests fail, and whether requests never finish. */
const server = {
  failIds: [] as number[],
  failMatchValues: [] as string[],
  hang: false,
  deleteFail: null as Error | null,
};

/** Answers a held refresh. */
let releaseRefresh = () => {};

const sent = {
  created: [] as CcSupplierMappingInput[],
  updated: [] as { id: number; patch: CcSupplierMappingPatch }[],
  deleted: [] as number[],
};

/**
 * The mocked list refresh: one function, as the real hook's is, so it doesn't re-render every row. With
 * `refreshApplies`, the rows take on every write that didn't fail.
 */
function refreshMappings() {
  state.refreshes += 1;
  if (state.refreshHeld) return new Promise<void>((done) => (releaseRefresh = done));
  if (state.refreshApplies) {
    state.rows = state.rows.map((row) => {
      const next = { ...row };
      for (const { id, patch } of sent.updated) {
        if (id !== row.id || server.failIds.includes(id)) continue;
        if (patch.active !== undefined) next.active = patch.active;
        else {
          next.matchValue = patch.matchValue ?? next.matchValue;
          next.supplierName = patch.supplierName;
          next.active = true;
        }
      }
      return next;
    });
    const stored = new Set(state.rows.map((r) => r.matchValue));
    const added = sent.created.filter(
      (c) => !server.failMatchValues.includes(c.matchValue) && !stored.has(c.matchValue),
    );
    const newRows = added.map((c, i) => configured(900 + state.rows.length + i, c.matchValue, c.supplierName));
    state.rows = [...state.rows, ...newRows];
  }
  return Promise.resolve();
}

const conflict = (message: string) =>
  new HttpError("https://cc.test/supplier-mappings", 409, JSON.stringify({ message }));

/** Settles as the mocked backend says: never, with a 409, or with nothing. */
const answer = (fails: boolean) =>
  server.hang
    ? new Promise<null>(() => {})
    : fails
      ? Promise.reject(conflict("A mapping with this match value already exists."))
      : Promise.resolve(null);

/** How often the rows' supplier name fields and Active switches render, and the list is sorted. */
const renders = { supplierName: 0, activeSwitch: 0, sorts: 0 };

vi.mock("./ccSupplierMappingForm", async () => {
  const actual = await vi.importActual<typeof import("./ccSupplierMappingForm")>("./ccSupplierMappingForm");
  return {
    ...actual,
    sortSupplierMappings: (rows: CcSupplierMapping[]) => {
      renders.sorts += 1;
      return actual.sortSupplierMappings(rows);
    },
  };
});

vi.mock("@wso2/oxygen-ui", async () => {
  const actual = await vi.importActual<typeof import("@wso2/oxygen-ui")>("@wso2/oxygen-ui");
  const { createElement } = await vi.importActual<typeof import("react")>("react");
  const counted =
    <P extends object>(Component: React.ComponentType<P>, key: keyof typeof renders) =>
    (props: P) => {
      renders[key] += 1;
      return createElement(Component, props);
    };
  return {
    ...actual,
    Autocomplete: counted(actual.Autocomplete as React.ComponentType<object>, "supplierName"),
    Switch: counted(actual.Switch as React.ComponentType<object>, "activeSwitch"),
  };
});

vi.mock("./useCc", () => ({
  useCcSupplierMappings: () => ({
    data: state.loading || state.fails ? undefined : state.rows,
    isLoading: state.loading,
    isError: state.fails || state.refetchFails,
    isFetching: false,
    error: state.fails || state.refetchFails ? new Error("Error retrieving the supplier mappings.") : null,
    refetch: () => {
      state.refetches += 1;
    },
  }),
}));

// Real mutations around a mocked backend, so `useIsMutating` sees every write in flight.
vi.mock("./useCcMutations", async () => {
  const { useMutation } = await vi.importActual<typeof import("@tanstack/react-query")>("@tanstack/react-query");
  const { CC_SUPPLIER_MAPPING_MUTATION_KEY: mutationKey } =
    await vi.importActual<typeof import("./useCcMutations")>("./useCcMutations");
  return {
    CC_SUPPLIER_MAPPING_MUTATION_KEY: mutationKey,
    useCcCreateSupplierMapping: () =>
      useMutation({
        mutationKey,
        mutationFn: (body: CcSupplierMappingInput) => {
          sent.created.push(body);
          return answer(server.failMatchValues.includes(body.matchValue));
        },
      }),
    useCcUpdateSupplierMapping: () =>
      useMutation({
        mutationKey,
        mutationFn: (vars: { id: number; patch: CcSupplierMappingPatch }) => {
          sent.updated.push(vars);
          return answer(server.failIds.includes(vars.id));
        },
      }),
    useCcDeleteSupplierMapping: () =>
      useMutation({
        mutationKey,
        mutationFn: (id: number) => {
          sent.deleted.push(id);
          return server.deleteFail ? Promise.reject(server.deleteFail) : answer(false);
        },
      }),
    useCcRefreshSupplierMappings: () => refreshMappings,
  };
});

const { NotificationsProvider } = await import("@context/notifications/NotificationsContext");
const { CcSupplierMappings } = await import("./CcSupplierMappings");

let client = new QueryClient();
/** The current path, to see whether a link click left the page. */
function UrlProbe() {
  return <div data-testid="url">{useLocation().pathname}</div>;
}

const tree = () => (
  <MemoryRouter initialEntries={["/finance/cc/admin/supplier-names"]}>
    <QueryClientProvider client={client}>
      <NotificationsProvider>
        <CcSupplierMappings />
        <Link to="/finance/cc/admin/statement-upload">Statement Upload</Link>
        <UrlProbe />
      </NotificationsProvider>
    </QueryClientProvider>
  </MemoryRouter>
);
const show = () => render(tree());

const button = (name: string) => screen.getByRole("button", { name });
const nameField = (matchValue: string) => screen.getByLabelText(`Supplier name for ${matchValue}`);
const activeSwitch = (matchValue: string) => screen.getByLabelText(`Active: ${matchValue}`);
const turnOnShowInactive = () => userEvent.click(screen.getByLabelText("Show inactive"));
/** The text of each group heading, top to bottom. */
const headings = () => screen.queryAllByRole("button", { expanded: true }).map((b) => b.textContent);

beforeEach(() => {
  state.rows = [
    configured(1, "CONTOSO.COM", "Contoso"),
    unconfigured(2, "NORTHWIND, INC."),
    configured(3, "fabrikam.com", "Fabrikam", false),
    unconfigured(4, "TAILSPIN MKTP"),
  ];
  state.loading = false;
  state.fails = false;
  state.refetches = 0;
  state.refreshes = 0;
  state.refreshApplies = false;
  state.refreshHeld = false;
  state.refetchFails = false;
  client = new QueryClient();
  server.failIds = [];
  server.failMatchValues = [];
  server.hang = false;
  server.deleteFail = null;
  sent.created.length = 0;
  sent.updated.length = 0;
  sent.deleted.length = 0;
});

describe("the mapping groups", () => {
  it("lists rows without a name under Unconfigured mappings, and the rest under Mappings", async () => {
    show();
    await turnOnShowInactive();
    expect(headings()).toEqual(["Unconfigured mappings · 2 · needs a supplier name", "Mappings · 2"]);
    expect(nameField("TAILSPIN MKTP")).toBeInTheDocument();
    expect(nameField("NORTHWIND, INC.")).toBeInTheDocument();
    expect(screen.getByText("Contoso")).toBeInTheDocument();
    expect(screen.getByText("Fabrikam")).toBeInTheDocument();
  });

  it("narrows both groups to the rows the search matches", async () => {
    show();
    await userEvent.type(screen.getByLabelText("Search mappings"), "northwind");
    expect(headings()).toEqual(["Unconfigured mappings · 1 · needs a supplier name"]);

    await userEvent.clear(screen.getByLabelText("Search mappings"));
    await userEvent.type(screen.getByLabelText("Search mappings"), "contoso");
    expect(headings()).toEqual(["Mappings · 1"]);
  });

  it("keeps a row with a draft in sight whatever the search", async () => {
    show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin");
    await userEvent.type(screen.getByLabelText("Search mappings"), "contoso");
    expect(nameField("TAILSPIN MKTP")).toHaveValue("Tailspin");
    expect(screen.queryByLabelText("Supplier name for NORTHWIND, INC.")).not.toBeInTheDocument();
    expect(screen.getByText("Contoso")).toBeInTheDocument();
  });

  it("shows a configured row read-only, with no delete action", () => {
    show();
    expect(screen.queryByLabelText("Supplier name for CONTOSO.COM")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Match value for CONTOSO.COM")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete mapping for CONTOSO.COM" })).not.toBeInTheDocument();
    expect(button("Delete mapping for TAILSPIN MKTP")).toBeInTheDocument();
  });
});

// Finance starts with hundreds of mappings, so typing in one row mustn't re-render the rest.
describe("typing in a row", () => {
  it("re-renders only that row's fields, and doesn't sort the list again", async () => {
    state.rows = [
      ...Array.from({ length: 30 }, (_, i) => unconfigured(100 + i, `UNNAMED ${i}`)),
      ...Array.from({ length: 30 }, (_, i) => configured(200 + i, `NAMED ${i}`, `Supplier ${i}`)),
    ];
    show();
    await userEvent.type(nameField("UNNAMED 7"), "a");
    renders.supplierName = 0;
    renders.activeSwitch = 0;
    renders.sorts = 0;

    await userEvent.type(nameField("UNNAMED 7"), "bcd");
    expect(renders.supplierName).toBeLessThanOrEqual(3);
    expect(renders.activeSwitch).toBe(0);
    expect(renders.sorts).toBe(0);
  });
});

describe("leaving with drafts", () => {
  const elsewhere = () => screen.getByRole("link", { name: "Statement Upload" });

  it("asks before leaving, and Keep Editing keeps the drafts", async () => {
    show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin");
    await userEvent.click(elsewhere());
    await userEvent.click(within(screen.getByRole("dialog", { name: "Discard Changes" })).getByRole("button", {
      name: "Keep Editing",
    }));

    expect(screen.getByTestId("url")).toHaveTextContent("/finance/cc/admin/supplier-names");
    expect(nameField("TAILSPIN MKTP")).toHaveValue("Tailspin");
  });

  it("leaves once Discard is chosen", async () => {
    show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin");
    await userEvent.click(elsewhere());
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Discard" }));
    expect(screen.getByTestId("url")).toHaveTextContent("/finance/cc/admin/statement-upload");
  });

  it("asks for a draft left by a failed save too", async () => {
    server.failIds = [4];
    show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin");
    await userEvent.click(button("Save"));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save" }));
    expect(await screen.findByText("0 saved, 1 failed")).toBeInTheDocument();
    await userEvent.click(elsewhere());
    expect(screen.getByRole("dialog", { name: "Discard Changes" })).toBeInTheDocument();
  });

  it("leaves without asking when there are no drafts", async () => {
    show();
    await userEvent.click(elsewhere());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByTestId("url")).toHaveTextContent("/finance/cc/admin/statement-upload");
  });
});

describe("Show inactive", () => {
  it("is off at first, which hides turned-off mappings but never unconfigured ones", async () => {
    show();
    expect(headings()).toEqual(["Unconfigured mappings · 2 · needs a supplier name", "Mappings · 1"]);
    expect(screen.queryByText("Fabrikam")).not.toBeInTheDocument();

    await turnOnShowInactive();
    expect(screen.getByText("Fabrikam")).toBeInTheDocument();
  });

  it("is offered when only inactive mappings match the search", async () => {
    show();
    await userEvent.type(screen.getByLabelText("Search mappings"), "fabrikam");
    expect(screen.getByText("Only inactive mappings match.")).toBeInTheDocument();

    await userEvent.click(button("Show inactive"));
    expect(screen.getByText("Fabrikam")).toBeInTheDocument();
    expect(screen.getByLabelText("Show inactive")).toBeChecked();
  });

  it("says nothing matches when no mapping does, inactive or not", async () => {
    show();
    await userEvent.type(screen.getByLabelText("Search mappings"), "nothing like it");
    expect(screen.getByText("No mappings match.")).toBeInTheDocument();
  });
});

describe("the list's states", () => {
  it("shows a skeleton while loading, and offers no Add mapping yet", () => {
    state.loading = true;
    show();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(button("Add mapping")).toBeDisabled();
  });

  // A failed refetch keeps the rows already loaded, so the drafts and their messages stay in view.
  it("keeps the table and the drafts when a refresh fails, with Retry above them", async () => {
    const { rerender } = show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin");
    state.refetchFails = true;
    rerender(tree());

    expect(nameField("TAILSPIN MKTP")).toHaveValue("Tailspin");
    expect(screen.getByText(/Couldn.t refresh the supplier mappings/)).toBeInTheDocument();
    await userEvent.click(button("Retry"));
    expect(state.refetches).toBe(1);
  });

  it("locks the rows until a refresh succeeds, but still lets the drafts be discarded", async () => {
    const { rerender } = show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin");
    state.refetchFails = true;
    rerender(tree());

    expect(nameField("TAILSPIN MKTP")).toBeDisabled();
    expect(activeSwitch("CONTOSO.COM")).toBeDisabled();
    expect(button("Delete mapping for NORTHWIND, INC.")).toBeDisabled();
    expect(button("Add mapping")).toBeDisabled();
    expect(button("Save")).toBeDisabled();
    expect(button("Discard")).toBeEnabled();

    state.refetchFails = false;
    rerender(tree());
    expect(nameField("TAILSPIN MKTP")).toBeEnabled();
    expect(button("Save")).toBeEnabled();
  });

  it("closes the Save dialog when a refresh fails while it's open", async () => {
    const { rerender } = show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin");
    await userEvent.click(button("Save"));
    state.refetchFails = true;
    rerender(tree());

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(sent.updated).toEqual([]);
  });

  it("closes the delete dialog when a refresh fails while it's open", async () => {
    const { rerender } = show();
    await userEvent.click(button("Delete mapping for NORTHWIND, INC."));
    state.refetchFails = true;
    rerender(tree());

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(sent.deleted).toEqual([]);
  });

  it("keeps the delete dialog open when a refresh fails while its delete runs", async () => {
    server.hang = true;
    const { rerender } = show();
    await userEvent.click(button("Delete mapping for NORTHWIND, INC."));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    state.refetchFails = true;
    rerender(tree());

    expect(screen.getByRole("dialog", { name: "Delete mapping?" })).toBeInTheDocument();
  });

  it("closes the enable dialog when a refresh fails while it's open", async () => {
    const { rerender } = show();
    await turnOnShowInactive();
    await userEvent.click(activeSwitch("fabrikam.com"));
    state.refetchFails = true;
    rerender(tree());

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(sent.updated).toEqual([]);
  });

  it("offers Retry when the list fails to load", async () => {
    state.fails = true;
    show();
    await userEvent.click(button("Retry"));
    expect(state.refetches).toBe(1);
  });

  it("says where mappings come from when there are none", () => {
    state.rows = [];
    show();
    expect(
      screen.getByText("No supplier mappings yet. They appear here after a statement upload."),
    ).toBeInTheDocument();
  });
});

describe("editing", () => {
  it("enables Save and Discard once a row has a name, and disables them when it's cleared", async () => {
    show();
    expect(button("Save")).toBeDisabled();
    expect(button("Discard")).toBeDisabled();

    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin");
    expect(button("Save")).toBeEnabled();
    expect(button("Discard")).toBeEnabled();

    await userEvent.clear(nameField("TAILSPIN MKTP"));
    expect(button("Save")).toBeDisabled();
  });

  it("keeps Save disabled while a row's match value repeats another's", async () => {
    show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin");
    const match = screen.getByLabelText("Match value for TAILSPIN MKTP");
    await userEvent.clear(match);
    await userEvent.type(match, "contoso.com");
    expect(screen.getByText("Another row has this match value")).toBeInTheDocument();
    expect(button("Save")).toBeDisabled();
  });

  it("puts a new row at the top of Unconfigured mappings, and removes it", async () => {
    show();
    await userEvent.click(button("Add mapping"));
    expect(headings()[0]).toBe("Unconfigured mappings · 3 · needs a supplier name");
    expect(screen.getByLabelText("New match value")).toBeInTheDocument();

    await userEvent.click(button("Remove new mapping"));
    expect(screen.queryByLabelText("New match value")).not.toBeInTheDocument();
    expect(button("Save")).toBeDisabled();
  });

  it("opens Unconfigured mappings when a row is added while it's folded", async () => {
    show();
    await userEvent.click(screen.getByRole("button", { name: /Unconfigured mappings/ }));
    expect(screen.queryByLabelText("Supplier name for TAILSPIN MKTP")).not.toBeInTheDocument();

    await userEvent.click(button("Add mapping"));
    expect(screen.getByLabelText("New match value")).toBeInTheDocument();
  });

  it("drops every draft on Discard", async () => {
    show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin");
    await userEvent.click(button("Discard"));
    expect(nameField("TAILSPIN MKTP")).toHaveValue("");
    expect(button("Save")).toBeDisabled();
  });
});

describe("supplier name suggestions", () => {
  beforeEach(() => {
    state.rows = [...state.rows, configured(5, "CONTOSO LTD", "Contoso Ltd", false)];
  });

  it("lists saved names, inactive ones too, that hold what's typed", async () => {
    show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "con");
    const options = screen.getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["Contoso", "Contoso Ltd"]);
  });

  it("saves a chosen name", async () => {
    show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "con");
    await userEvent.click(screen.getByRole("option", { name: "Contoso Ltd" }));
    expect(nameField("TAILSPIN MKTP")).toHaveValue("Contoso Ltd");
    expect(button("Save")).toBeEnabled();

    await userEvent.click(button("Save"));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Supplier names saved")).toBeInTheDocument();
    expect(sent.updated).toEqual([{ id: 4, patch: { supplierName: "Contoso Ltd" } }]);
  });

  it("saves a typed name that isn't offered", async () => {
    show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin Toys");
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
    await userEvent.click(button("Save"));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Supplier names saved")).toBeInTheDocument();
    expect(sent.updated).toEqual([{ id: 4, patch: { supplierName: "Tailspin Toys" } }]);
  });

  it("doesn't offer names from unsaved drafts", async () => {
    show();
    await userEvent.type(nameField("NORTHWIND, INC."), "Northwind Traders");
    await userEvent.type(nameField("TAILSPIN MKTP"), "north");
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
  });

  // An unconfigured row stays on screen through Discard, so its field mustn't remember the last choice.
  it("forgets a chosen name once the draft is discarded", async () => {
    show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "con");
    await userEvent.click(screen.getByRole("option", { name: "Contoso Ltd" }));
    await userEvent.click(button("Discard"));
    const row = nameField("TAILSPIN MKTP").closest("tr") as HTMLElement;
    expect(within(row).queryByRole("button", { name: "Clear", hidden: true })).not.toBeInTheDocument();

    await userEvent.type(nameField("TAILSPIN MKTP"), "con{Enter}");
    expect(nameField("TAILSPIN MKTP")).toHaveValue("con");
  });

  it("still says a blank supplier name is required once it's left", async () => {
    show();
    await userEvent.click(nameField("TAILSPIN MKTP"));
    await userEvent.tab();
    expect(screen.getByText("Supplier name is required")).toBeInTheDocument();
  });

  it("offers names on a new row too", async () => {
    show();
    await userEvent.click(button("Add mapping"));
    await userEvent.type(screen.getByLabelText("New supplier name"), "fab");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Fabrikam"]);
  });
});

describe("saving", () => {
  it("warns first, and Cancel sends nothing", async () => {
    show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin");
    await userEvent.click(button("Save"));

    const dialog = screen.getByRole("dialog", { name: "Save supplier names?" });
    expect(dialog).toHaveTextContent(CC_SUPPLIER_WARNING.save);
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(sent.updated).toEqual([]);
    expect(sent.created).toEqual([]);
  });

  it("configures rows and adds new ones on confirm, then clears the drafts", async () => {
    show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin");
    await userEvent.click(button("Add mapping"));
    await userEvent.type(screen.getByLabelText("New match value"), "WINGTIP");
    await userEvent.type(screen.getByLabelText("New supplier name"), "Wingtip");
    await userEvent.click(button("Save"));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Supplier names saved")).toBeInTheDocument();
    expect(sent.updated).toEqual([{ id: 4, patch: { supplierName: "Tailspin" } }]);
    expect(sent.created).toEqual([{ matchValue: "WINGTIP", supplierName: "Wingtip" }]);
    expect(screen.queryByLabelText("New match value")).not.toBeInTheDocument();
    expect(nameField("TAILSPIN MKTP")).toHaveValue("");
  });

  it("shows the result once the list has refreshed, so saved rows don't show their old values", async () => {
    state.refreshHeld = true;
    show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin");
    await userEvent.click(button("Save"));
    const confirm = within(screen.getByRole("dialog")).getByRole("button", { name: "Save" });
    await userEvent.click(confirm);

    await waitFor(() => expect(state.refreshes).toBe(1));
    expect(confirm).toBeDisabled();
    expect(screen.queryByText("Supplier names saved")).not.toBeInTheDocument();
    act(() => releaseRefresh());
    expect(await screen.findByText("Supplier names saved")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(nameField("TAILSPIN MKTP")).toHaveValue("");
  });

  it("refreshes the list once, after the last row, whether the rows saved or failed", async () => {
    server.failIds = [2];
    show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin");
    await userEvent.type(nameField("NORTHWIND, INC."), "Northwind");
    await userEvent.click(button("Save"));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save" }));

    expect(await screen.findByText("1 saved, 1 failed")).toBeInTheDocument();
    expect(state.refreshes).toBe(1);
  });

  it("moves saved rows into Mappings once the list refreshes, and keeps a failed row's draft in place", async () => {
    state.refreshApplies = true;
    server.failIds = [2];
    const { rerender } = show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin");
    await userEvent.type(nameField("NORTHWIND, INC."), "Northwind");
    await userEvent.click(button("Save"));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save" }));
    expect(await screen.findByText("1 saved, 1 failed")).toBeInTheDocument();
    rerender(tree());

    expect(screen.queryByLabelText("Supplier name for TAILSPIN MKTP")).not.toBeInTheDocument();
    expect(screen.getByText("Tailspin")).toBeInTheDocument();
    expect(nameField("NORTHWIND, INC.")).toHaveValue("Northwind");
    expect(screen.getByText("A mapping with this match value already exists.")).toBeInTheDocument();
    expect(screen.queryByText("Changed elsewhere")).not.toBeInTheDocument();
  });

  it("keeps a failed new row and its reason, while the configured row saves", async () => {
    server.failMatchValues = ["WINGTIP"];
    show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin");
    await userEvent.click(button("Add mapping"));
    await userEvent.type(screen.getByLabelText("New match value"), "WINGTIP");
    await userEvent.type(screen.getByLabelText("New supplier name"), "Wingtip");
    await userEvent.click(button("Save"));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save" }));

    expect(await screen.findByText("1 saved, 1 failed")).toBeInTheDocument();
    expect(screen.getByLabelText("New match value")).toHaveValue("WINGTIP");
    expect(screen.getByText("A mapping with this match value already exists.")).toBeInTheDocument();
    expect(nameField("TAILSPIN MKTP")).toHaveValue("");
  });

  it("closes the Save dialog once a refresh makes a draft invalid, so the problem is in view", async () => {
    const { rerender } = show();
    await userEvent.click(button("Add mapping"));
    await userEvent.type(screen.getByLabelText("New match value"), "WINGTIP");
    await userEvent.type(screen.getByLabelText("New supplier name"), "Wingtip");
    await userEvent.click(button("Save"));
    expect(screen.getByRole("dialog", { name: "Save supplier names?" })).toBeInTheDocument();
    state.rows = [...state.rows, configured(9, "WINGTIP", "Wingtip")];
    rerender(tree());

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByText("Another row has this match value")).toBeInTheDocument();
    expect(button("Save")).toBeDisabled();
    expect(sent.created).toEqual([]);
  });

  it("disables Save while an Active switch's request runs", async () => {
    server.hang = true;
    show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin");
    expect(button("Save")).toBeEnabled();
    await userEvent.click(activeSwitch("CONTOSO.COM"));
    await waitFor(() => expect(button("Save")).toBeDisabled());
  });

  it("disables Save while a delete runs", async () => {
    server.hang = true;
    show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin");
    await userEvent.click(button("Delete mapping for NORTHWIND, INC."));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Save", hidden: true })).toBeDisabled());
  });

  it("keeps a failed row's draft and message, clears the others and says how many saved", async () => {
    server.failIds = [2];
    show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin");
    await userEvent.type(nameField("NORTHWIND, INC."), "Northwind");
    await userEvent.click(button("Save"));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save" }));

    expect(await screen.findByText("1 saved, 1 failed")).toBeInTheDocument();
    expect(sent.updated).toHaveLength(2);
    expect(nameField("TAILSPIN MKTP")).toHaveValue("");
    expect(nameField("NORTHWIND, INC.")).toHaveValue("Northwind");
    expect(screen.getByText("A mapping with this match value already exists.")).toBeInTheDocument();
  });

  it("disables Save, the fields and the confirm button while the save runs", async () => {
    server.hang = true;
    show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin");
    await userEvent.click(button("Save"));
    const confirm = within(screen.getByRole("dialog")).getByRole("button", { name: "Save" });
    await userEvent.click(confirm);

    await waitFor(() => expect(confirm).toBeDisabled());
    // fireEvent, since userEvent won't click a disabled control: this checks a click still sends nothing.
    fireEvent.click(confirm);
    expect(sent.updated).toHaveLength(1);
    expect(state.refreshes).toBe(0);
    expect(nameField("TAILSPIN MKTP")).toBeDisabled();
    // The page behind the open dialog is hidden from the accessibility tree.
    expect(screen.getAllByRole("button", { name: "Save", hidden: true })[0]).toBeDisabled();
  });
});

describe("a row that leaves the list while it has a draft", () => {
  it("keeps the draft on screen, and shows why its save failed", async () => {
    server.failIds = [4];
    const { rerender } = show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin");
    state.rows = state.rows.filter((r) => r.id !== 4);
    rerender(tree());

    expect(screen.getByLabelText("Supplier name for mapping 4")).toHaveValue("Tailspin");
    await userEvent.click(button("Save"));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save" }));

    expect(await screen.findByText("0 saved, 1 failed")).toBeInTheDocument();
    expect(screen.getByText("A mapping with this match value already exists.")).toBeInTheDocument();
    expect(screen.getByLabelText("Supplier name for mapping 4")).toHaveValue("Tailspin");
  });

  it("can be removed", async () => {
    const { rerender } = show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin");
    state.rows = [];
    rerender(tree());

    expect(screen.queryByText(/No supplier mappings yet/)).not.toBeInTheDocument();
    await userEvent.click(button("Remove draft for mapping 4"));
    expect(button("Save")).toBeDisabled();
    expect(screen.getByText(/No supplier mappings yet/)).toBeInTheDocument();
  });

  it("drops its draft when it's deleted here", async () => {
    show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin");
    await userEvent.click(button("Delete mapping for TAILSPIN MKTP"));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    expect(button("Save")).toBeDisabled();
  });
});

describe("the Active switch", () => {
  it("disables a mapping at once", async () => {
    show();
    await userEvent.click(activeSwitch("CONTOSO.COM"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(sent.updated).toEqual([{ id: 1, patch: { active: false } }]);
    expect(await screen.findByText("Mapping disabled")).toBeInTheDocument();
  });

  // The change may have landed even though no answer came back, so the lists are refreshed.
  it("says why enabling failed, and refreshes the list", async () => {
    server.failIds = [3];
    show();
    await turnOnShowInactive();
    await userEvent.click(activeSwitch("fabrikam.com"));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Enable" }));
    expect(await screen.findByText("A mapping with this match value already exists.")).toBeInTheDocument();
    expect(state.refreshes).toBe(1);
  });

  it("asks before enabling a mapping", async () => {
    show();
    await turnOnShowInactive();
    await userEvent.click(activeSwitch("fabrikam.com"));
    const dialog = screen.getByRole("dialog", { name: "Enable mapping?" });
    expect(dialog).toHaveTextContent(CC_SUPPLIER_WARNING.enable);
    expect(sent.updated).toEqual([]);

    await userEvent.click(within(dialog).getByRole("button", { name: "Enable" }));
    expect(sent.updated).toEqual([{ id: 3, patch: { active: true } }]);
    expect(await screen.findByText("Mapping enabled")).toBeInTheDocument();
  });

  it("sends nothing when enabling is cancelled", async () => {
    show();
    await turnOnShowInactive();
    await userEvent.click(activeSwitch("fabrikam.com"));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    expect(sent.updated).toEqual([]);
  });

  it("is disabled while its request runs", async () => {
    server.hang = true;
    show();
    await userEvent.click(activeSwitch("CONTOSO.COM"));
    expect(activeSwitch("CONTOSO.COM")).toBeDisabled();
    fireEvent.click(activeSwitch("CONTOSO.COM"));
    expect(sent.updated).toHaveLength(1);
  });

  it("keeps the enable dialog's button disabled while enabling runs", async () => {
    server.hang = true;
    show();
    await turnOnShowInactive();
    await userEvent.click(activeSwitch("fabrikam.com"));
    const enable = within(screen.getByRole("dialog")).getByRole("button", { name: "Enable" });
    await userEvent.click(enable);
    await waitFor(() => expect(enable).toBeDisabled());
    expect(activeSwitch("fabrikam.com")).toBeDisabled();
    expect(sent.updated).toHaveLength(1);
  });
});

describe("deleting", () => {
  it("asks first, and deletes on confirm", async () => {
    show();
    await userEvent.click(button("Delete mapping for TAILSPIN MKTP"));
    const dialog = screen.getByRole("dialog", { name: "Delete mapping?" });
    expect(sent.deleted).toEqual([]);

    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(sent.deleted).toEqual([4]));
  });

  it("shows a failed delete's error in the dialog", async () => {
    server.deleteFail = conflict("A configured mapping can't be deleted. It can be disabled instead.");
    show();
    await userEvent.click(button("Delete mapping for TAILSPIN MKTP"));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    expect(await within(screen.getByRole("dialog")).findByRole("alert")).toHaveTextContent(
      "A configured mapping can't be deleted.",
    );
  });

  it("is disabled for a row while the save that configures it runs", async () => {
    server.hang = true;
    show();
    await userEvent.type(nameField("TAILSPIN MKTP"), "Tailspin");
    await userEvent.click(button("Save"));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Delete mapping for TAILSPIN MKTP", hidden: true })).toBeDisabled(),
    );
  });
});
