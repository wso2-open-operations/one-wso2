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
import { Link, MemoryRouter, useLocation } from "react-router";
import type { ReactNode } from "react";
import type { NewTracker, Tracker, TrackerCalls, TrackerChange, TrackerList } from "../types";
import type { TrackerCallsQuery } from "../api/trackersClient";

const tracker = (over: Partial<Tracker>): Tracker => ({
  id: 1,
  name: "Kong",
  type: "COMPETITOR",
  active: true,
  keywords: ["Kong"],
  exclusions: ["Hong Kong"],
  scope: "SHARED",
  mine: false,
  canEdit: true,
  scanPending: false,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
  ...over,
});

const state: {
  list: TrackerList;
  calls: TrackerCalls;
  /** What the calls of a page hold, when a test needs it to depend on the page asked for. */
  callsFor?: (query: TrackerCallsQuery) => TrackerCalls;
  echoConfigured: boolean;
  /** When the list last answered; a later time is another poll of the same answer. */
  listUpdatedAt: number;
  /** Whether the calls on show are the previous answer, kept while the next one loads. */
  placeholder: boolean;
  /** Whether a fetch is under way; a cached page can be on show with this true and no placeholder. */
  fetching: boolean;
  filterOptions: { owners: { email: string; name: string | null }[]; regions: { region: string }[] };
} = {
  list: { trackers: [], canManage: true, canShare: true, privateLimit: 3 },
  calls: { tracker: tracker({}), count: 0, coveredSince: null, calls: [] },
  echoConfigured: true,
  listUpdatedAt: 0,
  placeholder: false,
  fetching: false,
  filterOptions: { owners: [], regions: [] },
};
const update = vi.fn<(args: { id: number; change: TrackerChange }) => Promise<Tracker>>(async () => tracker({}));
const create = vi.fn<(body: NewTracker) => Promise<Tracker>>(async () => tracker({ id: 9 }));
const remove = vi.fn<(id: number) => Promise<void>>(async () => undefined);
const refreshCalls = vi.fn<() => void>();
const callsQuery = vi.fn<(id: number | null, query: TrackerCallsQuery) => void>();

vi.mock("../../components/SalesShell", () => ({
  default: ({
    children,
    title,
    configured,
    configKey,
  }: {
    children: ReactNode;
    title: ReactNode;
    configured: boolean;
    configKey: string;
  }) => (
    <div>
      <div data-testid="shell-title">{title}</div>
      {configured ? children : <p>Not connected: set {configKey}</p>}
    </div>
  ),
}));
vi.mock("../../api/useSalesData", () => ({ isSalesBackendConfigured: () => true }));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isEchoBackendConfigured: () => state.echoConfigured,
}));
vi.mock("../../echoCalls/api/useEchoCalls", () => ({
  useCallFilterOptions: () => ({ data: { ...state.filterOptions } }),
}));
vi.mock("../api/useTrackers", () => ({
  useTrackerList: () => ({
    data: state.list,
    dataUpdatedAt: state.listUpdatedAt,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
  useTrackerCalls: (id: number | null, query: TrackerCallsQuery) => {
    callsQuery(id, query);
    const data = state.callsFor ? state.callsFor(query) : state.calls;
    return { data, isLoading: false, error: null, isPlaceholderData: state.placeholder, isFetching: state.fetching };
  },
  useRefreshTrackerCalls: () => refreshCalls,
  useUpdateTracker: () => ({ mutateAsync: update, isPending: false }),
  useDeleteTracker: () => ({ mutateAsync: remove, isPending: false }),
  useCreateTracker: () => ({ mutateAsync: create, isPending: false }),
}));

import { setSalesPreviewMembership } from "@config/salesPreview";
import TrackersPage from "./TrackersPage";

/** Shows the address, so a test can see what the page does to `?tracker=`. */
function Address() {
  return <p data-testid="address">{useLocation().search}</p>;
}

const renderPage = (entry = "/sales/trackers") =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <TrackersPage />
      <Address />
    </MemoryRouter>,
  );

const address = () => screen.getByTestId("address").textContent;

const pricing = tracker({ id: 2, name: "Pricing", type: "TOPIC", keywords: ["pricing"], exclusions: [] });
const mineA = tracker({ id: 3, name: "Mesh", scope: "PRIVATE", mine: true, keywords: ["mesh"], exclusions: [] });

const listOf = (trackers: Tracker[], over: Partial<TrackerList> = {}): TrackerList => ({
  trackers,
  canManage: false,
  canShare: true,
  privateLimit: 3,
  ...over,
});

const rows = () => within(screen.getByRole("region", { name: "Trackers" }));

beforeEach(() => {
  update.mockReset().mockResolvedValue(tracker({}));
  create.mockReset().mockResolvedValue(tracker({ id: 9 }));
  remove.mockReset().mockResolvedValue(undefined);
  callsQuery.mockClear();
  refreshCalls.mockClear();
  state.placeholder = false;
  state.fetching = false;
  state.callsFor = undefined;
  state.echoConfigured = true;
  state.listUpdatedAt = 0;
  state.filterOptions = { owners: [], regions: [] };
  state.list = listOf([tracker({}), pricing], { canManage: true });
  state.calls = { tracker: tracker({}), count: 0, coveredSince: "2026-11-03T12:00:00Z", calls: [] };
});

describe("TrackersPage's Preview badge", () => {
  const saved = window.config;
  afterEach(() => {
    window.config = saved;
    setSalesPreviewMembership(null);
  });
  const open = (flag: true | "preview", member: boolean) => {
    window.config = { ...(saved ?? {}), ONE_WSO2_PREVIEW_FEATURES: { smartTrackers: flag } } as Window["config"];
    setSalesPreviewMembership({ sub: "user-under-test", member });
    renderPage();
    return within(screen.getByTestId("shell-title"));
  };

  it("marks the page for a member of the preview group", () => {
    expect(open("preview", true).getByText("Preview")).toBeInTheDocument();
  });

  it("shows no badge when the feature is released to everyone with true", () => {
    expect(open(true, true).queryByText("Preview")).not.toBeInTheDocument();
  });
});

describe("TrackersPage", () => {
  it("shows the Checking past calls chip on the row and the header of a pending tracker only", () => {
    state.list = listOf([tracker({ scanPending: true }), pricing]);
    state.calls = { ...state.calls, tracker: tracker({ scanPending: true }) };
    renderPage();
    expect(within(rows().getByRole("button", { name: /^Kong/ })).getByText("Checking past calls")).toBeInTheDocument();
    expect(within(rows().getByRole("button", { name: /^Pricing/ })).queryByText("Checking past calls")).toBeNull();
    // One on the row, one in the detail header.
    expect(screen.getAllByText("Checking past calls")).toHaveLength(2);
  });

  it("shows no chip when nothing is pending", () => {
    renderPage();
    expect(screen.queryByText("Checking past calls")).not.toBeInTheDocument();
  });

  it("says the matches will appear when a pending tracker has no calls yet", () => {
    state.calls = { ...state.calls, tracker: tracker({ scanPending: true }) };
    renderPage();
    expect(screen.getByText(/Still checking past calls\. The matches will appear here\./)).toBeInTheDocument();
    expect(screen.queryByText(/None of the calls so far/)).not.toBeInTheDocument();
  });

  it("keeps the usual empty text for a tracker that is not pending", () => {
    renderPage();
    expect(screen.getByText("None of the calls so far mention these keywords.")).toBeInTheDocument();
    expect(screen.queryByText(/Still checking/)).not.toBeInTheDocument();
  });

  it("lists the calls of a pending tracker with a note that the list may change", () => {
    const call = {
      meeting: { meetingId: 5, title: "Acme: Kong review", startTime: "2026-12-01T10:00:00Z", host: "host" },
      context: {},
      mentionCount: 1,
      mentions: [],
    } as unknown as TrackerCalls["calls"][number];
    state.calls = { tracker: tracker({ scanPending: true }), count: 1, coveredSince: null, calls: [call] };
    renderPage();
    expect(screen.getByText("The list may change while this tracker is checked again.")).toBeInTheDocument();
    expect(screen.queryByText(/Still checking past calls\./)).not.toBeInTheDocument();
  });

  it("promises no time for the check in the form", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "New tracker" }));
    expect(screen.getByText(/checked against past calls shortly after it is saved/)).toBeInTheDocument();
    expect(screen.queryByText(/minutes/)).not.toBeInTheDocument();
  });

  it("shows what the tracker ignores and how far back it covers", () => {
    renderPage();
    expect(screen.getByText(/Ignored when part of “Hong Kong”/)).toBeInTheDocument();
    expect(screen.getByText(/Covers calls since 03\/11\/2026/)).toBeInTheDocument();
  });

  it("marks each tracker row Private or Shared", () => {
    state.list = listOf([tracker({}), mineA]);
    renderPage();
    const kong = rows().getByRole("button", { name: /Kong/ });
    const mesh = rows().getByRole("button", { name: /Mesh/ });
    expect(within(kong).getByText("Shared")).toBeInTheDocument();
    expect(within(mesh).getByText("Private")).toBeInTheDocument();
  });

  it("filters to the shared trackers, and to the private ones the user made", async () => {
    const theirsShared = tracker({ id: 4, name: "Mine shared", mine: true });
    state.list = listOf([tracker({}), mineA, theirsShared]);
    renderPage();
    const row = (name: RegExp) => rows().queryByRole("button", { name });
    expect([row(/^Kong/), row(/^Mesh/), row(/^Mine shared/)].every(Boolean)).toBe(true);

    await userEvent.click(screen.getByRole("button", { name: "Shared" }));
    expect(row(/^Kong/)).toBeInTheDocument();
    expect(row(/^Mine shared/)).toBeInTheDocument();
    expect(row(/^Mesh/)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Mine (private)" }));
    expect(row(/^Mesh/)).toBeInTheDocument();
    expect(row(/^Kong/)).not.toBeInTheDocument();
    expect(row(/^Mine shared/)).not.toBeInTheDocument();
  });

  it("says so when the filter leaves nothing", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Mine (private)" }));
    expect(screen.getByText("You have no private trackers yet.")).toBeInTheDocument();
  });

  it("offers New tracker to someone who is not an admin", () => {
    state.list = listOf([tracker({ canEdit: false })], { canManage: false });
    renderPage();
    expect(screen.getByRole("button", { name: "New tracker" })).toBeInTheDocument();
  });

  it("offers Edit, Switch off and Delete by the tracker's own right, not the admin right", async () => {
    state.list = listOf([tracker({ canEdit: false }), mineA], { canManage: false });
    renderPage();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();

    await userEvent.click(rows().getByRole("button", { name: /Mesh/ }));
    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Switch off" }));
    expect(update).toHaveBeenCalledWith({ id: 3, change: { active: false } });
  });

  it("asks for exclusions in the edit dialog", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByLabelText("Ignore when part of")).toHaveValue("Hong Kong");
  });
});

describe("TrackerFormDialog, through the page", () => {
  const fill = async () => {
    await userEvent.type(screen.getByLabelText(/^Name/), "Mesh");
    await userEvent.type(screen.getByLabelText(/^Keywords/), "mesh");
  };

  it("makes a private tracker by default", async () => {
    state.list = listOf([tracker({})]);
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "New tracker" }));
    expect(screen.getByRole("radio", { name: /^Private/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /^Private: only you can see it and its matches$/ })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^Shared: everyone can see it$/ })).toBeInTheDocument();
    expect(screen.getByText("0 of 3 private trackers used.")).toBeInTheDocument();
    await fill();
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ name: "Mesh", scope: "PRIVATE" }));
  });

  it("makes a shared tracker when the user picks Shared", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "New tracker" }));
    await userEvent.click(screen.getByRole("radio", { name: /^Shared/ }));
    await fill();
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ scope: "SHARED" }));
  });

  it("disables Shared, and says why, for someone who cannot share", async () => {
    state.list = listOf([tracker({ canEdit: false })], { canShare: false });
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "New tracker" }));
    expect(screen.getByRole("radio", { name: /^Shared/ })).toBeDisabled();
    expect(screen.getByText("Sharing is not available to your account.")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^Private/ })).toBeEnabled();
  });

  it("shows how many private trackers are used, and blocks a new one at the limit", async () => {
    const own = (id: number) => tracker({ id, name: `P${id}`, scope: "PRIVATE", mine: true });
    state.list = listOf([own(5), own(6), own(7)]);
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "New tracker" }));
    expect(screen.getByText("3 of 3 private trackers used.")).toBeInTheDocument();
    expect(screen.getByText(/You already have 3 of 3 private trackers/)).toBeInTheDocument();
    await fill();
    expect(screen.getByRole("button", { name: "Create" })).toBeDisabled();
    // A shared tracker takes no private place.
    await userEvent.click(screen.getByRole("radio", { name: /^Shared/ }));
    expect(screen.getByRole("button", { name: "Create" })).toBeEnabled();
  });

  it("still asks for a name and a keyword", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "New tracker" }));
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(screen.getByText("Give it a name.")).toBeInTheDocument();
    expect(screen.getByText("Add at least one keyword.")).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
  });

  it("confirms in a line that sharing shows everyone the tracker and its calls, then sends the change", async () => {
    state.list = listOf([mineA]);
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.queryByText(/Everyone will see this tracker/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: /^Shared/ }));
    expect(screen.getByText("Everyone will see this tracker and which calls match it.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(update).toHaveBeenCalledWith({ id: 3, change: expect.objectContaining({ scope: "SHARED" }) });
  });

  it("lets the owner make a shared tracker private again, and holds it at the limit", async () => {
    const full = [4, 5, 6].map((id) => tracker({ id, name: `P${id}`, scope: "PRIVATE", mine: true }));
    state.list = listOf([tracker({ mine: true }), ...full]);
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    await userEvent.click(screen.getByRole("radio", { name: /^Private/ }));
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("leaves out the visibility of a shared tracker that was not changed", async () => {
    state.list = listOf([tracker({ mine: true })], { canShare: false });
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByRole("radio", { name: /^Shared/ })).toBeChecked();
    await userEvent.type(screen.getByLabelText(/^Keywords/), "\nKonnect");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    const sent = update.mock.calls[0][0].change;
    expect(sent.keywords).toEqual(["Kong", "Konnect"]);
    // Not sent, so a tracker made private meanwhile in another tab stays private.
    expect(sent).not.toHaveProperty("scope");
  });

  it("sends Shared when the editor made a private tracker shared", async () => {
    state.list = listOf([mineA]);
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    await userEvent.click(screen.getByRole("radio", { name: /^Shared/ }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(update.mock.calls[0][0].change.scope).toBe("SHARED");
  });

  it("sends Private when the editor made a shared tracker private", async () => {
    state.list = listOf([tracker({ mine: true })]);
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    await userEvent.click(screen.getByRole("radio", { name: /^Private/ }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(update.mock.calls[0][0].change.scope).toBe("PRIVATE");
  });

  it("opens an edit with the tracker's name, keywords, type and visibility", async () => {
    const mesh = tracker({
      id: 3,
      name: "Mesh",
      type: "TOPIC",
      keywords: ["mesh", "service mesh"],
      exclusions: [],
      scope: "PRIVATE",
      mine: true,
    });
    state.list = listOf([mesh]);
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByLabelText(/^Name/)).toHaveValue("Mesh");
    expect(dialog.getByLabelText(/^Keywords/)).toHaveValue("mesh\nservice mesh");
    expect(dialog.getByRole("combobox", { name: "Type" })).toHaveTextContent("Topic");
    expect(dialog.getByRole("radio", { name: /^Private/ })).toBeChecked();
  });

  it("sends Private for a private tracker that was not changed", async () => {
    state.list = listOf([mineA]);
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(update.mock.calls[0][0].change.scope).toBe("PRIVATE");
  });

  it("selects the new tracker once it is made, even when the filter would hide it", async () => {
    state.list = listOf([tracker({}), pricing]);
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Shared" }));
    await userEvent.click(screen.getByRole("button", { name: "New tracker" }));
    await fill();
    // The list the page reads again after a save holds the new tracker.
    create.mockImplementationOnce(async () => {
      const made = tracker({ id: 9, name: "Mesh", scope: "PRIVATE", mine: true });
      state.list = listOf([tracker({}), pricing, made]);
      return made;
    });
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(address()).toBe("?tracker=9"));
    expect(rows().getByRole("button", { name: /^Mesh/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("shows the failure and keeps the dialog open when making a tracker is refused", async () => {
    create.mockRejectedValueOnce(new Error("The private limit is reached."));
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "New tracker" }));
    await fill();
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(within(screen.getByRole("dialog")).getByRole("alert")).toHaveTextContent("The private limit is reached.");
  });

  it("shows the failure and keeps the dialog open when a change is refused", async () => {
    update.mockRejectedValueOnce(new Error("Not yours to change."));
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(within(screen.getByRole("dialog")).getByRole("alert")).toHaveTextContent("Not yours to change.");
  });
});

describe("TrackersPage without the Echo backend", () => {
  it("says it is not connected, and offers no tracker to make, when the Echo URL is unset", () => {
    state.echoConfigured = false;
    renderPage();
    expect(screen.getByText(/Not connected: set ONE_WSO2_ECHO_BACKEND_URL/)).toBeInTheDocument();
    expect(screen.queryByText(/There are no trackers yet/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "New tracker" })).not.toBeInTheDocument();
  });
});

describe("TrackersPage's ?tracker=", () => {
  const FILTERS = ["All", "Shared", "Mine (private)"];
  const selectedRow = () =>
    rows()
      .getAllByRole("button", { pressed: true })
      .find((b) => !FILTERS.includes(b.textContent ?? "")) as HTMLElement;
  const noRowSelected = () =>
    expect(rows().queryAllByRole("button", { pressed: true }).filter((b) => !FILTERS.includes(b.textContent ?? "")))
      .toHaveLength(0);

  it("opens the tracker the address names", () => {
    renderPage("/sales/trackers?tracker=2");
    expect(selectedRow()).toHaveTextContent("Pricing");
    expect(address()).toBe("?tracker=2");
  });

  it.each([["999"], ["abc"]])("says the tracker is not available when the address names %s", (id) => {
    renderPage(`/sales/trackers?tracker=${id}`);
    expect(screen.getByText(/That tracker is not available/)).toBeInTheDocument();
    // The list stays, nothing in it is taken for the one asked for, and there is nothing to manage.
    expect(rows().getByRole("button", { name: /^Kong/ })).toBeInTheDocument();
    expect(rows().getByRole("button", { name: /^Pricing/ })).toBeInTheDocument();
    noRowSelected();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Switch off" })).not.toBeInTheDocument();
    expect(callsQuery).not.toHaveBeenCalled();
    expect(address()).toBe(`?tracker=${id}`);
  });

  it("says so too when there are no trackers at all", () => {
    state.list = listOf([]);
    renderPage("/sales/trackers?tracker=2");
    expect(screen.getByText(/That tracker is not available/)).toBeInTheDocument();
  });

  it("replaces the bad id in the address when one is picked from the list", async () => {
    renderPage("/sales/trackers?tracker=999");
    await userEvent.click(rows().getByRole("button", { name: /^Pricing/ }));
    expect(address()).toBe("?tracker=2");
    expect(screen.queryByText(/That tracker is not available/)).not.toBeInTheDocument();
    expect(selectedRow()).toHaveTextContent("Pricing");
  });

  it("shows the first tracker for a plain address, and leaves the address alone", () => {
    renderPage();
    expect(selectedRow()).toHaveTextContent("Kong");
    expect(address()).toBe("");
    expect(screen.queryByText(/That tracker is not available/)).not.toBeInTheDocument();
  });

  it("lets go of a selected tracker the filter hides: the address goes, the first one left is shown", async () => {
    state.list = listOf([tracker({}), mineA]);
    renderPage("/sales/trackers?tracker=3");
    expect(selectedRow()).toHaveTextContent("Mesh");
    await userEvent.click(screen.getByRole("button", { name: "Shared" }));
    expect(selectedRow()).toHaveTextContent("Kong");
    expect(address()).toBe("");
  });

  it("widens the filter for a link to a tracker the filter hides", async () => {
    state.list = listOf([tracker({}), mineA]);
    render(
      <MemoryRouter initialEntries={["/sales/trackers"]}>
        <Link to="/sales/trackers?tracker=3">Open Mesh</Link>
        <TrackersPage />
        <Address />
      </MemoryRouter>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Shared" }));
    expect(rows().queryByRole("button", { name: /^Mesh/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: "Open Mesh" }));
    expect(address()).toBe("?tracker=3");
    expect(selectedRow()).toHaveTextContent("Mesh");
    expect(screen.getByRole("button", { name: "All", pressed: true })).toBeInTheDocument();
  });
});

describe("TrackersPage's checking state", () => {
  it("shows Checking in the header when the list says so, though the calls say not", () => {
    state.list = listOf([tracker({ scanPending: true }), pricing]);
    state.calls = { ...state.calls, tracker: tracker({ scanPending: false }) };
    renderPage();
    // On the row and in the header.
    expect(screen.getAllByText("Checking past calls")).toHaveLength(2);
  });

  it("looks at the calls again when the list says checking and the calls say not", () => {
    state.list = listOf([tracker({ scanPending: true }), pricing]);
    state.calls = { ...state.calls, tracker: tracker({ scanPending: false }) };
    renderPage();
    expect(refreshCalls).toHaveBeenCalled();
  });

  it("looks again for every answer of the list while they disagree, though the calls came back the same", () => {
    state.list = listOf([tracker({ scanPending: true }), pricing]);
    state.calls = { ...state.calls, tracker: tracker({ scanPending: false }) };
    state.listUpdatedAt = 1;
    const ui = () => (
      <MemoryRouter>
        <TrackersPage />
      </MemoryRouter>
    );
    const { rerender } = render(ui());
    expect(refreshCalls).toHaveBeenCalledTimes(1);
    // Another poll of the list: the same answer, a later time.
    state.listUpdatedAt = 2;
    rerender(ui());
    expect(refreshCalls).toHaveBeenCalledTimes(2);
    // Once the calls agree, a further poll looks no more.
    state.calls = { ...state.calls, tracker: tracker({ scanPending: true }) };
    state.listUpdatedAt = 3;
    rerender(ui());
    expect(refreshCalls).toHaveBeenCalledTimes(2);
  });

  it("does not look again when the two agree", () => {
    renderPage();
    expect(refreshCalls).not.toHaveBeenCalled();
    state.list = listOf([tracker({ scanPending: true }), pricing]);
    state.calls = { ...state.calls, tracker: tracker({ scanPending: true }) };
    renderPage();
    expect(refreshCalls).not.toHaveBeenCalled();
  });
});

describe("TrackersPage's links to a call", () => {
  it("name the tracker, and keep the second", () => {
    const call = {
      meeting: { meetingId: 5, title: "Acme: Kong review", startTime: "2026-12-01T10:00:00Z", host: "host" },
      context: {},
      mentionCount: 3,
      mentions: [
        {
          transcriptName: "t",
          line: 1,
          offsetSeconds: 75,
          speaker: "Jane",
          authorRole: "UNKNOWN",
          text: "Kong",
          keywords: [],
        },
      ],
    } as unknown as TrackerCalls["calls"][number];
    state.list = listOf([tracker({}), pricing]);
    state.calls = { tracker: tracker({}), count: 1, coveredSince: null, calls: [call] };
    renderPage("/sales/trackers?tracker=2");
    const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(
      expect.arrayContaining([
        "/sales/meetings/5?tab=trackers&t=75&tracker=2",
        "/sales/meetings/5?tab=trackers&tracker=2",
      ]),
    );
    expect(hrefs.filter((h) => h?.startsWith("/sales/meetings/5") && !h.includes("tracker=2"))).toEqual([]);
  });
});

describe("TrackersPage, switching off and deleting", () => {
  const confirm = vi.fn<(message?: string) => boolean>();
  beforeEach(() => {
    confirm.mockReset();
    vi.stubGlobal("confirm", confirm);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("deletes only after the person confirms, and clears the address", async () => {
    confirm.mockReturnValue(true);
    renderPage("/sales/trackers?tracker=2");
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("Pricing"));
    expect(remove).toHaveBeenCalledWith(2);
    await waitFor(() => expect(address()).toBe(""));
  });

  it("keeps the tracker picked while a delete was under way", async () => {
    confirm.mockReturnValue(true);
    let settle: () => void = () => undefined;
    remove.mockImplementationOnce(() => new Promise<void>((resolve) => (settle = resolve)));
    renderPage("/sales/trackers?tracker=2");
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await userEvent.click(rows().getByRole("button", { name: /^Kong/ }));
    expect(address()).toBe("?tracker=1");
    settle();
    await waitFor(() => expect(remove).toHaveBeenCalledWith(2));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(address()).toBe("?tracker=1");
  });

  it("deletes nothing when the person cancels", async () => {
    confirm.mockReturnValue(false);
    renderPage("/sales/trackers?tracker=2");
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(remove).not.toHaveBeenCalled();
    expect(address()).toBe("?tracker=2");
  });

  it("shows the failure and keeps the address when a delete is refused", async () => {
    confirm.mockReturnValue(true);
    remove.mockRejectedValueOnce(new Error("Could not delete it."));
    renderPage("/sales/trackers?tracker=2");
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not delete it.");
    expect(address()).toBe("?tracker=2");
  });

  it("shows the failure when switching a tracker off is refused", async () => {
    update.mockRejectedValueOnce(new Error("Could not switch it off."));
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Switch off" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not switch it off.");
  });
});

describe("TrackersPage's Region and AM filters", () => {
  const lastQuery = () => callsQuery.mock.calls.at(-1) as [number | null, TrackerCallsQuery];
  const pick = async (label: string, option: string) => {
    await userEvent.click(screen.getByRole("combobox", { name: label }));
    await userEvent.click(screen.getByRole("option", { name: option }));
  };
  beforeEach(() => {
    state.filterOptions = {
      owners: [{ email: "ann@example.com", name: "Ann" }],
      regions: [{ region: "EMEA" }],
    };
    // Twenty-five calls make three pages; the rows themselves are not what is looked at here.
    state.callsFor = () => ({ ...state.calls, count: 25 });
  });

  it("asks for the calls of the region picked, from the first page", async () => {
    renderPage();
    expect(lastQuery()[1]).toMatchObject({ page: 0, owners: [], regions: [] });
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(lastQuery()[1].page).toBe(1);
    await pick("Region", "EMEA");
    expect(lastQuery()[1]).toMatchObject({ page: 0, regions: ["EMEA"], owners: [] });
  });

  it("asks for the calls of the AM picked, from the first page", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    await pick("AM", "Ann");
    expect(lastQuery()[1]).toMatchObject({ page: 0, owners: ["ann@example.com"], regions: [] });
  });

  it("combines the two, and lets either go back to All", async () => {
    renderPage();
    await pick("Region", "EMEA");
    await pick("AM", "Ann");
    expect(lastQuery()[1]).toMatchObject({ regions: ["EMEA"], owners: ["ann@example.com"] });
    await pick("Region", "All regions");
    expect(lastQuery()[1]).toMatchObject({ regions: [], owners: ["ann@example.com"] });
  });
});

describe("TrackersPage's page of calls", () => {
  it("goes back to the last page there is when the matches shrink under it", async () => {
    // Once the person is on page 2 the matches drop to eight, as after an edit that narrowed the keywords.
    let shrunk = false;
    state.callsFor = (query) => {
      if (query.page > 0) shrunk = true;
      return { ...state.calls, count: shrunk ? 8 : 25 };
    };
    renderPage();
    expect(screen.getByText("Page 1 of 3")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(screen.queryByText(/^Page \d of/)).not.toBeInTheDocument());
    expect(callsQuery.mock.calls.at(-1)?.[1].page).toBe(0);
    expect(screen.getByText("8 calls")).toBeInTheDocument();
  });

  it("does not go back a page on an answer kept from before while the next one loads", async () => {
    let shrunk = false;
    state.callsFor = (query) => {
      if (query.page > 0) shrunk = true;
      return { ...state.calls, count: shrunk ? 8 : 25 };
    };
    renderPage();
    state.placeholder = true;
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(callsQuery.mock.calls.at(-1)?.[1].page).toBe(1);
  });

  it("does not go back a page while a cached page is being fetched again, and does once it settles", async () => {
    // Page 2 of 3 holds a cached answer of eight calls that is being fetched again.
    state.callsFor = (query) => ({ ...state.calls, count: query.page > 0 ? 8 : 25 });
    const view = renderPage();
    state.fetching = true;
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(callsQuery.mock.calls.at(-1)?.[1].page).toBe(1);
    expect(callsQuery.mock.calls.every(([, q]) => q.page <= 1)).toBe(true);
    const asked = callsQuery.mock.calls.length;
    state.fetching = false;
    view.rerender(
      <MemoryRouter initialEntries={["/sales/trackers"]}>
        <TrackersPage />
        <Address />
      </MemoryRouter>,
    );
    await waitFor(() => expect(callsQuery.mock.calls.length).toBeGreaterThan(asked));
    await waitFor(() => expect(callsQuery.mock.calls.at(-1)?.[1].page).toBe(0));
  });
});
