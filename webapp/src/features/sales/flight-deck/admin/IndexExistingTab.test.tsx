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
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { HttpError } from "@api/http";
import type { IndexStatusItem, IndexStatusPage } from "./smartSearchAdmin";

vi.setConfig({ testTimeout: 20_000 });

// Mocked: the Asgardeo package does not resolve under vitest's ESM loader.
const mocks = vi.hoisted(() => ({ status: {} as Record<string, unknown>, asked: vi.fn(), refetch: vi.fn(), start: vi.fn(), estimate: {} as Record<string, unknown>, startReindex: vi.fn(), stopReindex: vi.fn(), retry: vi.fn() }));
vi.mock("../api/useSmartSearchAdmin", async (original) => ({
  ...(await original<typeof import("../api/useSmartSearchAdmin")>()),
  useIndexStatus: (query: { page: number }) => {
    mocks.asked(query);
    const data = mocks.status.data as { totalPages: number } | undefined;
    return { ...mocks.status, data: data ? { ...data, page: Math.min(query.page, data.totalPages) } : undefined, refetch: mocks.refetch };
  },
  useStartIndexAll: () => ({ mutateAsync: mocks.start, isPending: false }),
  useRetryIndex: () => ({ mutateAsync: mocks.retry, isPending: false }),
  useReindexEstimate: () => ({ ...mocks.estimate, refetch: vi.fn() }),
  useStartReindex: () => ({ mutateAsync: mocks.startReindex, isPending: false }),
  useStopReindex: () => ({ mutateAsync: mocks.stopReindex, isPending: false }),
}));

import IndexExistingTab from "./IndexExistingTab";

const item = (id: number, over: Partial<IndexStatusItem> = {}): IndexStatusItem => ({ contentId: id, description: `Content ${id}`, contentType: "slides", contentSubtype: null, contentLink: `https://example.com/${id}`, routePath: "/products", contentHidden: false, pageHidden: false, status: "not_started", failureReason: null, indexedAt: null, ...over });
const page = (over: Partial<IndexStatusPage> = {}): IndexStatusPage => ({ items: [item(1), item(2, { status: "failed", failureReason: "Not shared" })], page: 1, totalPages: 3, totalCount: 45, countIsApproximate: false, running: false, ...over });
const q = (over: Record<string, unknown>) => ({ data: undefined, isPending: false, isError: false, isFetching: false, isPlaceholderData: false, dataUpdatedAt: 1000, error: null, ...over });
const last = () => mocks.asked.mock.calls[mocks.asked.mock.calls.length - 1][0] as { contentType: string; contentSubtype: string; status: string; visibility: string; sort: string; page: number; count: number; indexedFrom?: number; indexedBefore?: number };
// The marks shown in the row with this title.
const marksOf = (title: string): string[] => {
  const row = within(screen.getByText(title).parentElement as HTMLElement);
  return ["Hidden", "Page hidden"].filter((mark) => row.queryByText(mark) !== null);
};
const renderTab = () => render(<MemoryRouter><IndexExistingTab /></MemoryRouter>);
const choose = async (user: ReturnType<typeof userEvent.setup>, label: string, option: string) => {
  await user.click(screen.getByRole("combobox", { name: label }));
  await user.click(within(screen.getByRole("listbox")).getByRole("option", { name: option }));
};

beforeEach(() => {
  mocks.status = q({ data: page() });
  [mocks.asked, mocks.refetch, mocks.start, mocks.retry].forEach((m) => m.mockReset());
  mocks.start.mockResolvedValue(true);
  mocks.refetch.mockResolvedValue({});
});

describe("the status list", () => {
  it("marks a content that is hidden, and one whose page is hidden, and leaves the others plain", () => {
    mocks.status = q({ data: page({ items: [item(1), item(2, { contentHidden: true }), item(3, { pageHidden: true }), item(4, { contentHidden: true, pageHidden: true })] }) });
    renderTab();
    expect(marksOf("Content 1")).toEqual([]);
    expect(marksOf("Content 2")).toEqual(["Hidden"]);
    expect(marksOf("Content 3")).toEqual(["Page hidden"]);
    expect(marksOf("Content 4")).toEqual(["Hidden", "Page hidden"]);
  });

  it("shows no hidden mark when nothing is hidden", () => {
    renderTab();
    expect(screen.queryByText("Hidden")).not.toBeInTheDocument();
    expect(screen.queryByText("Page hidden")).not.toBeInTheDocument();
  });

  it("shows every content with its type, status, why it failed, and links", () => {
    renderTab();
    expect(screen.getByText("45 total")).toBeInTheDocument();
    expect(screen.getByText("Content 1")).toBeInTheDocument();
    expect(screen.getByText("Not started")).toBeInTheDocument();
    expect(screen.getByText("Failed")).toBeInTheDocument();
    expect(screen.getByText("Not shared")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Open" })[0]).toHaveAttribute("href", "https://example.com/1");
    expect(screen.getAllByRole("link", { name: "Go to page" })[0]).toHaveAttribute("href", "/sales/flight-deck/library/page?path=%2Fproducts");
  });

  it("narrows by visibility, goes back to the first page, and says what Index everything acts on", async () => {
    const user = userEvent.setup();
    renderTab();
    expect(last().visibility).toBe("");
    expect(screen.queryByText(/only acts on items with this visibility/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(last().page).toBe(2);
    await choose(user, "Visibility", "Hidden");
    expect(last()).toMatchObject({ visibility: "hidden", page: 1 });
    expect(screen.getByRole("spinbutton", { name: "Page number" })).toHaveValue(1);
    expect(screen.getByText(/only acts on items with this visibility/)).toBeInTheDocument();
    await choose(user, "Visibility", "Published");
    expect(last().visibility).toBe("published");
    await choose(user, "Visibility", "All");
    expect(last().visibility).toBe("");
  });

  it("keeps the maximum and the visibility both available, and previews the unstarted ones of that visibility", async () => {
    const user = userEvent.setup();
    renderTab();
    await choose(user, "Visibility", "Hidden");
    expect(screen.getByLabelText("Max to index (optional)")).toBeEnabled();
    await user.type(screen.getByLabelText("Max to index (optional)"), "5");
    expect(screen.getByRole("combobox", { name: "Visibility" })).not.toHaveAttribute("aria-disabled", "true");
    expect(last()).toMatchObject({ visibility: "hidden", status: "not_started" });
  });

  it("lists the latest content first, and the oldest first only while previewing what Index everything will index", async () => {
    const user = userEvent.setup();
    renderTab();
    expect(last().sort).toBe("newest");
    await user.type(screen.getByLabelText("Max to index (optional)"), "5");
    expect(last()).toMatchObject({ sort: "oldest", status: "not_started" });
    await user.clear(screen.getByLabelText("Max to index (optional)"));
    expect(last().sort).toBe("newest");
  });

  it("asks for the first page, twenty to a page, with no filters", () => {
    renderTab();
    expect(last()).toEqual({ contentType: "", contentSubtype: "", status: "", visibility: "", sort: "newest", page: 1, count: 20 });
  });

  it("marks a total that is only an upper bound with a plus", () => {
    mocks.status = q({ data: page({ countIsApproximate: true }) });
    renderTab();
    expect(screen.getByText("45+ total")).toBeInTheDocument();
  });

  it("shows loading, an error, nothing matching, and says Smart Search is off when it is", () => {
    mocks.status = q({ isPending: true });
    const a = renderTab();
    expect(screen.getByLabelText("Loading the list")).toBeInTheDocument();
    a.unmount();
    mocks.status = q({ data: page({ items: [], totalCount: 0 }) });
    const b = renderTab();
    expect(screen.getByText("Nothing matches these filters")).toBeInTheDocument();
    b.unmount();
    mocks.status = q({ isError: true, error: new Error("x") });
    const c = renderTab();
    expect(screen.getByText(/Couldn't load the list right now/)).toBeInTheDocument();
    c.unmount();
    mocks.status = q({ isError: true, error: new HttpError("u", 404, "") });
    renderTab();
    expect(screen.getByText(/Smart Search is switched off/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Index everything" })).toBeDisabled();
  });
});

describe("filters", () => {
  it("narrows by type, and goes back to the first page", async () => {
    const user = userEvent.setup();
    renderTab();
    await choose(user, "Content type", "Salesforce");
    expect(last()).toMatchObject({ contentType: "salesforce", page: 1 });
  });

  it("doesn't offer YouTube, which Smart Search can't read", async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole("combobox", { name: "Content type" }));
    expect(within(screen.getByRole("listbox")).getAllByRole("option").map((o) => o.textContent)).toEqual(["All types", "Google Slides", "Google Sheet", "LMS course", "Salesforce", "Link"]);
  });

  it("offers a subtype only for a link, and drops it when the type changes", async () => {
    const user = userEvent.setup();
    renderTab();
    expect(screen.queryByRole("combobox", { name: "Content subtype" })).not.toBeInTheDocument();
    await choose(user, "Content type", "Link");
    await choose(user, "Content subtype", "PDF");
    expect(last()).toMatchObject({ contentType: "external", contentSubtype: "pdf" });
    await choose(user, "Content type", "Salesforce");
    expect(last()).toMatchObject({ contentType: "salesforce", contentSubtype: "" });
    expect(screen.queryByRole("combobox", { name: "Content subtype" })).not.toBeInTheDocument();
  });

  it("narrows by status, and by how many to a page, never below one", async () => {
    const user = userEvent.setup();
    renderTab();
    await choose(user, "Status", "Queued");
    expect(last()).toMatchObject({ status: "queued" });
    await user.type(screen.getByRole("spinbutton", { name: "Items per page" }), "0");
    expect(last().count).toBe(1);
  });
});

describe("paging", () => {
  it("goes to the next, previous, first and last page, and to a typed page", async () => {
    const user = userEvent.setup();
    renderTab();
    expect(screen.getByRole("button", { name: "First page" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(last().page).toBe(2);
    await user.click(screen.getByRole("button", { name: "Last page" }));
    expect(last().page).toBe(3);
    await user.click(screen.getByRole("button", { name: "First page" }));
    expect(last().page).toBe(1);
    const box = screen.getByRole("spinbutton", { name: "Page number" });
    await user.clear(box);
    await user.type(box, "99{Enter}");
    expect(last().page).toBe(3);
  });

  it("goes back to the first page when a filter changes", async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(last().page).toBe(2);
    await choose(user, "Status", "Failed");
    expect(last().page).toBe(1);
  });
});

describe("Index everything", () => {
  it("starts it for the filters chosen, says so, and switches to watching it", async () => {
    const user = userEvent.setup();
    renderTab();
    await choose(user, "Content type", "Link");
    await user.click(screen.getByRole("button", { name: "Index everything" }));
    expect(mocks.start).toHaveBeenCalledWith({ contentType: "external", contentSubtype: "", maxCount: undefined, retryFailed: false, visibility: "" });
    expect(await screen.findByText(/Started! We'll index everything matching these filters/)).toBeInTheDocument();
    expect(last()).toMatchObject({ status: "in_progress", page: 1 });
  });

  it("starts it only for the visibility chosen", async () => {
    const user = userEvent.setup();
    renderTab();
    await choose(user, "Visibility", "Published");
    await user.click(screen.getByRole("button", { name: "Index everything" }));
    expect(mocks.start).toHaveBeenLastCalledWith(expect.objectContaining({ visibility: "published", retryFailed: false }));
  });

  it("retries only the failed ones of the visibility chosen, and says so", async () => {
    const user = userEvent.setup();
    renderTab();
    await choose(user, "Visibility", "Hidden");
    await choose(user, "Status", "Failed");
    expect(screen.getByText(/matching the type, subtype and visibility filters/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Index everything" }));
    expect(mocks.start).toHaveBeenLastCalledWith(expect.objectContaining({ visibility: "hidden", retryFailed: true }));
  });

  it("says a run is already going when the backend says none started", async () => {
    const user = userEvent.setup();
    mocks.start.mockResolvedValueOnce(false);
    renderTab();
    await user.click(screen.getByRole("button", { name: "Index everything" }));
    expect(await screen.findByText(/already in progress from before/)).toBeInTheDocument();
  });

  it("shows, while it is going, that it is, and holds the button", () => {
    mocks.status = q({ data: page({ running: true }) });
    renderTab();
    expect(screen.getByText("Still indexing - click Refresh to check progress.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Indexing..." })).toBeDisabled();
  });

  it("previews exactly what a maximum would index: the next ones not yet indexed, cut to the maximum", async () => {
    const user = userEvent.setup();
    renderTab();
    await user.type(screen.getByRole("spinbutton", { name: /max to index/i }), "30");
    expect(last().status).toBe("not_started");
    expect(screen.getByText(/Showing the next 30 items that haven't been indexed yet/)).toBeInTheDocument();
    expect(screen.getByText("30 in this batch")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Index everything" }));
    expect(mocks.start).toHaveBeenCalledWith(expect.objectContaining({ maxCount: 30 }));
  });

  it("retries failed content when looking at failed content, and says so", async () => {
    const user = userEvent.setup();
    renderTab();
    await choose(user, "Status", "Failed");
    expect(screen.getByText(/will retry every failed item matching the type, subtype and visibility filters/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Index everything" }));
    expect(mocks.start).toHaveBeenCalledWith(expect.objectContaining({ retryFailed: true }));
    expect(await screen.findByText(/retry every failed item/)).toBeInTheDocument();
  });

  it("shows loading, not the rows kept from the last request, and holds the button, until the preview's own rows arrive", async () => {
    const user = userEvent.setup();
    renderTab();
    mocks.status = q({ data: page(), isPlaceholderData: true, isFetching: true });
    await user.type(screen.getByLabelText("Max to index (optional)"), "5");
    expect(screen.getByLabelText("Loading the list")).toBeInTheDocument();
    expect(screen.queryByText("Content 1")).not.toBeInTheDocument();
    expect(screen.queryByText(/in this batch/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Showing the next 5/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Index everything$/ })).toBeDisabled();
  });

  it("does the same on the very first load, when there are no earlier rows at all", async () => {
    const user = userEvent.setup();
    renderTab();
    mocks.status = q({ isPending: true, isFetching: true });
    await user.type(screen.getByLabelText("Max to index (optional)"), "5");
    expect(screen.getByLabelText("Loading the list")).toBeInTheDocument();
    expect(screen.queryByText(/Showing the next 5/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Index everything$/ })).toBeDisabled();
  });

  it("does the same when retrying failed items with a maximum", async () => {
    const user = userEvent.setup();
    renderTab();
    await choose(user, "Status", "Failed");
    mocks.status = q({ data: page(), isPlaceholderData: true, isFetching: true });
    await user.type(screen.getByRole("spinbutton", { name: /max to index/i }), "5");
    expect(screen.getByLabelText("Loading the list")).toBeInTheDocument();
    expect(screen.queryByText(/Showing the first 5 failed items/)).not.toBeInTheDocument();
    expect(screen.queryByText("Content 1")).not.toBeInTheDocument();
  });

  it("still shows the rows of the last request, dimmed, while an ordinary filter loads", async () => {
    const user = userEvent.setup();
    mocks.status = q({ data: page(), isPlaceholderData: true, isFetching: true });
    renderTab();
    await choose(user, "Content type", "Salesforce");
    expect(screen.getByText("Content 1")).toBeInTheDocument();
  });

  it("previews the failed ones, not the unstarted ones, when retrying with a maximum", async () => {
    const user = userEvent.setup();
    renderTab();
    await choose(user, "Status", "Failed");
    await user.type(screen.getByRole("spinbutton", { name: /max to index/i }), "5");
    expect(last().status).toBe("failed");
    expect(screen.getByText(/Showing the first 5 failed items/)).toBeInTheDocument();
  });

  it("shows why it couldn't start", async () => {
    const user = userEvent.setup();
    mocks.start.mockRejectedValueOnce(new Error("nope"));
    renderTab();
    await user.click(screen.getByRole("button", { name: "Index everything" }));
    expect(await screen.findByText("Couldn't start indexing right now. Please try again in a moment.")).toBeInTheDocument();
  });

  it("reads the list again on Refresh", async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole("button", { name: "Refresh" }));
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });
});

describe("the Index everything button and what is being looked at", () => {
  const button = () => screen.getByRole("button", { name: /^Index everything$/ });

  it("is on, for anything that is not about what is already indexed", async () => {
    const user = userEvent.setup();
    renderTab();
    expect(button()).toBeEnabled();
    await choose(user, "Status", "Failed");
    expect(button()).toBeEnabled();
    await choose(user, "Status", "Not started");
    expect(button()).toBeEnabled();
  });

  it("does not describe a run it cannot start: no preview note in the Indexed view", async () => {
    const user = userEvent.setup();
    renderTab();
    await choose(user, "Status", "Indexed");
    await user.type(screen.getByLabelText("Max to index (optional)"), "5");
    expect(screen.queryByText(/this is what "Index everything" will index if you click it now/)).not.toBeInTheDocument();
    expect(button()).toBeDisabled();
  });

  it("is off when looking at what is already indexed, and says where to go instead", async () => {
    const user = userEvent.setup();
    renderTab();
    await choose(user, "Status", "Indexed");
    expect(button()).toBeDisabled();
    await user.hover(button().parentElement as HTMLElement);
    expect(await screen.findByText(/already indexed\. To index it again, use the Index again box below/)).toBeInTheDocument();
    await choose(user, "Status", "All statuses");
    expect(button()).toBeEnabled();
  });
});

describe("indexing one item again", () => {
  const rows = (...items: IndexStatusItem[]) => { mocks.status = q({ data: page({ items }) }); };
  const indexAgain = (title: string) => screen.getByRole("button", { name: `Index again: ${title}` });

  it("offers Index again on each row, and Retry on one that failed", () => {
    rows(item(1, { status: "indexed" }), item(2, { status: "failed", failureReason: "Not shared" }), item(3, { status: "not_started" }));
    renderTab();
    expect(indexAgain("Content 1")).toBeEnabled();
    expect(screen.getByRole("button", { name: "Retry: Content 2" })).toBeEnabled();
    expect(indexAgain("Content 3")).toBeEnabled();
  });

  it("indexes just that item, says so, and reads the list again", async () => {
    mocks.retry.mockResolvedValue(undefined);
    rows(item(1, { status: "indexed" }), item(2, { status: "indexed" }));
    const user = userEvent.setup();
    renderTab();
    await user.click(indexAgain("Content 2"));
    expect(mocks.retry).toHaveBeenCalledTimes(1);
    expect(mocks.retry).toHaveBeenCalledWith(2);
    expect(screen.getByText(/Started indexing "Content 2" again/)).toBeInTheDocument();
    expect(mocks.refetch).toHaveBeenCalled();
  });

  it("says when it was tried too often, and with the server's words or plain ones when it fails", async () => {
    rows(item(1, { status: "indexed" }));
    const user = userEvent.setup();
    renderTab();
    mocks.retry.mockRejectedValueOnce(new HttpError("u", 429, ""));
    await user.click(indexAgain("Content 1"));
    expect(await screen.findByText("Too many tries in a row. Please try again in a minute.")).toBeInTheDocument();
    mocks.retry.mockRejectedValueOnce(new HttpError("u", 500, ""));
    await user.click(indexAgain("Content 1"));
    expect(await screen.findByText(/Couldn't index this item again right now/)).toBeInTheDocument();
    expect(screen.queryByText("Too many tries in a row. Please try again in a minute.")).not.toBeInTheDocument();
  });

  it("is switched off while an indexing run is going, and for what is being indexed or waiting", () => {
    rows(item(1, { status: "in_progress" }), item(2, { status: "queued" }));
    renderTab();
    expect(indexAgain("Content 1")).toBeDisabled();
    expect(indexAgain("Content 2")).toBeDisabled();
  });

  it("is switched off during a run", () => {
    mocks.status = q({ data: page({ running: true, items: [item(1, { status: "indexed" })] }) });
    renderTab();
    expect(indexAgain("Content 1")).toBeDisabled();
  });

  it("is not offered for what is never indexed: YouTube videos and page tiles", () => {
    rows(item(1, { contentType: "youtube" }), item(2, { contentType: "route_content" }), item(3, { contentType: "slides" }));
    renderTab();
    expect(screen.queryByRole("button", { name: "Index again: Content 1" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Index again: Content 2" })).not.toBeInTheDocument();
    expect(indexAgain("Content 3")).toBeEnabled();
  });
});

describe("when things were indexed", () => {
  const dayOf = (text: string) => new Date(Number(text.slice(0, 4)), Number(text.slice(5, 7)) - 1, Number(text.slice(8, 10))).getTime() / 1000;
  const setDate = (value: string) => fireEvent.change(screen.getByLabelText("Date"), { target: { value } });

  it("shows when each item was indexed, and that one was not", () => {
    mocks.status = q({ data: page({ items: [item(1, { status: "indexed", indexedAt: new Date(2027, 0, 2, 14, 5).getTime() / 1000 }), item(2, { status: "not_started", indexedAt: null })] }) });
    renderTab();
    expect(screen.getByText(/^Indexed .*2027/)).toBeInTheDocument();
    expect(screen.getByText("Not indexed yet")).toBeInTheDocument();
  });

  it("asks for no date until one is chosen", () => {
    renderTab();
    expect(last().indexedFrom).toBeUndefined();
    expect(last().indexedBefore).toBeUndefined();
    expect(screen.queryByLabelText("Date")).not.toBeInTheDocument();
  });

  it("on or after: starts with today, and asks for what was indexed from the start of that day", async () => {
    const user = userEvent.setup();
    renderTab();
    await choose(user, "Last indexed", "On or after");
    const today = (screen.getByLabelText("Date") as HTMLInputElement).value;
    expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(last().indexedFrom).toBe(dayOf(today));
    expect(last().indexedBefore).toBeUndefined();
    expect(screen.getByText(/Showing what was indexed on or after/)).toBeInTheDocument();
  });

  it("before: asks for what was indexed earlier or never, and says these may be out of date", async () => {
    const user = userEvent.setup();
    renderTab();
    await choose(user, "Last indexed", "Before (or never)");
    expect(last().indexedBefore).toBe(dayOf((screen.getByLabelText("Date") as HTMLInputElement).value));
    expect(last().indexedFrom).toBeUndefined();
    expect(screen.getByText(/and what is not indexed at all: these are the ones that may not be up to date/)).toBeInTheDocument();
  });

  it("follows the day that is typed, and the Yesterday and Today buttons", async () => {
    const user = userEvent.setup();
    renderTab();
    await choose(user, "Last indexed", "On or after");
    setDate("2027-01-01");
    expect(last().indexedFrom).toBe(new Date(2027, 0, 1).getTime() / 1000);
    await user.click(screen.getByRole("button", { name: "Yesterday" }));
    const yesterday = (screen.getByLabelText("Date") as HTMLInputElement).value;
    expect(last().indexedFrom).toBe(dayOf(yesterday));
    expect(yesterday).not.toBe("2027-01-01");
    await user.click(screen.getByRole("button", { name: "Today" }));
    expect(last().indexedFrom).toBeGreaterThan(dayOf(yesterday));
  });

  it("asks for nothing while the date is empty or not a real day, and says to pick one", async () => {
    const user = userEvent.setup();
    renderTab();
    await choose(user, "Last indexed", "On or after");
    expect(screen.queryByText("Pick a date")).not.toBeInTheDocument();
    setDate("");
    expect(last().indexedFrom).toBeUndefined();
    expect(screen.queryByText(/Showing what was indexed/)).not.toBeInTheDocument();
    expect(screen.getByText("Pick a date")).toBeInTheDocument();
    setDate("2027-01-01");
    expect(screen.queryByText("Pick a date")).not.toBeInTheDocument();
  });

  it("says the top Index everything button does not use the date filter", async () => {
    const user = userEvent.setup();
    renderTab();
    await choose(user, "Last indexed", "On or after");
    expect(screen.getByText(/button does not use this date filter/)).toBeInTheDocument();
  });

  it("goes back to the first page when the date changes, and clears with Any time", async () => {
    const user = userEvent.setup();
    renderTab();
    await choose(user, "Last indexed", "On or after");
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(last().page).toBe(2);
    await user.click(screen.getByRole("button", { name: "Yesterday" }));
    expect(last().page).toBe(1);
    await choose(user, "Last indexed", "Any time");
    expect(last().indexedFrom).toBeUndefined();
    expect(last().indexedBefore).toBeUndefined();
    expect(screen.queryByLabelText("Date")).not.toBeInTheDocument();
  });

  it("is not used while previewing a run with a maximum, and says so", async () => {
    const user = userEvent.setup();
    renderTab();
    await choose(user, "Last indexed", "On or after");
    await user.type(screen.getByLabelText("Max to index (optional)"), "5");
    expect(last().indexedFrom).toBeUndefined();
    expect(screen.getByRole("combobox", { name: "Last indexed" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText(/indexed date filter is not used/)).toBeInTheDocument();
  });

  it("is not used for what is being indexed or waiting, which is not about when it was indexed", async () => {
    const user = userEvent.setup();
    renderTab();
    await choose(user, "Last indexed", "On or after");
    await choose(user, "Status", "In progress");
    expect(last().indexedFrom).toBeUndefined();
    expect(screen.getByText(/indexed date filter is not used/)).toBeInTheDocument();
    await choose(user, "Status", "All statuses");
    expect(last().indexedFrom).toBeDefined();
  });
});

describe("indexing everything again", () => {
  const reindexing = (over: Record<string, unknown> = {}) => page({ running: true, reindex: { total: 40, done: 10, failed: 0, stopping: false }, ...over });
  const openIt = async (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole("button", { name: "Index everything again…" }));

  beforeEach(() => {
    mocks.status = q({ data: page() });
    mocks.estimate = { data: { itemsToReindex: 1200, estimatedMinutes: 150, running: false }, isPending: false, isError: false, error: null };
    mocks.startReindex.mockReset();
    mocks.stopReindex.mockReset();
    mocks.refetch.mockReset();
  });

  it("asks nothing, and shows no question, until the button is clicked", async () => {
    const user = userEvent.setup();
    renderTab();
    expect(screen.queryByText("Index everything again?")).not.toBeInTheDocument();
    await openIt(user);
    expect(screen.getByText("Index everything again?")).toBeInTheDocument();
    expect(screen.getByText("1200 items will be indexed.")).toBeInTheDocument();
  });

  it("starts nothing by itself: opening the question only asks it", async () => {
    const user = userEvent.setup();
    renderTab();
    await openIt(user);
    expect(mocks.startReindex).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText("Index everything again?")).not.toBeInTheDocument();
    expect(mocks.startReindex).not.toHaveBeenCalled();
  });

  it("once started, closes the question, says so, and reads the list again", async () => {
    mocks.startReindex.mockResolvedValue({ started: true, reason: null, items: 1200 });
    const user = userEvent.setup();
    renderTab();
    await openIt(user);
    await user.click(screen.getByRole("button", { name: "Index everything again" }));
    expect(screen.queryByText("Index everything again?")).not.toBeInTheDocument();
    expect(screen.getByText(/Started! 1200 items are being indexed in the background/)).toBeInTheDocument();
    expect(mocks.refetch).toHaveBeenCalled();
  });

  it("cannot be opened while Smart Search is off or a run is going", () => {
    mocks.status = q({ data: undefined, isError: true, error: new HttpError("u", 404, "") });
    const off = renderTab();
    expect(screen.getByRole("button", { name: "Index everything again…" })).toBeDisabled();
    off.unmount();
    mocks.status = q({ data: page({ running: true }) });
    renderTab();
    expect(screen.getByRole("button", { name: "Index everything again…" })).toBeDisabled();
  });

  it("shows how far a run has got instead of the plain 'still indexing' note, and the other button stays off", () => {
    mocks.status = q({ data: reindexing() });
    renderTab();
    expect(screen.getByText("Indexing everything again: 10 of 40 done.")).toBeInTheDocument();
    expect(screen.queryByText(/Still indexing - click Refresh/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Indexing..." })).toBeDisabled();
  });

  it("shows no progress when none is going", () => {
    mocks.status = q({ data: page({ reindex: null }) });
    renderTab();
    expect(screen.queryByText(/Indexing everything again:/)).not.toBeInTheDocument();
  });

  it("says how it ended once the progress is gone, with what it reached", () => {
    mocks.status = q({ data: reindexing({ reindex: { total: 40, done: 37, failed: 3, stopping: false } }) });
    const view = renderTab();
    // An answer fetched after the one that showed the run
    mocks.status = q({ data: page({ running: false, reindex: null }), dataUpdatedAt: 2000 });
    view.rerender(<MemoryRouter><IndexExistingTab /></MemoryRouter>);
    expect(screen.getByText(/Finished indexing everything again: 37 of 40 done, 3 could not be finished/)).toBeInTheDocument();
  });

  it("does not say it ended from an older saved answer, or while a newer one is still being fetched", () => {
    mocks.status = q({ data: reindexing(), dataUpdatedAt: 1000 });
    const view = renderTab();
    const again = () => view.rerender(<MemoryRouter><IndexExistingTab /></MemoryRouter>);
    // What another filter showed before the run began: older than what showed the run
    mocks.status = q({ data: page({ running: false, reindex: null }), dataUpdatedAt: 500 });
    again();
    expect(screen.queryByText(/Finished indexing everything again/)).not.toBeInTheDocument();
    // Newer, but a fresh read is still under way
    mocks.status = q({ data: page({ running: false, reindex: null }), dataUpdatedAt: 2000, isFetching: true });
    again();
    expect(screen.queryByText(/Finished indexing everything again/)).not.toBeInTheDocument();
    // Kept from the last request while the new one loads
    mocks.status = q({ data: page({ running: false, reindex: null }), dataUpdatedAt: 2500, isPlaceholderData: true });
    again();
    expect(screen.queryByText(/Finished indexing everything again/)).not.toBeInTheDocument();
    // A fresh answer that says it is over
    mocks.status = q({ data: page({ running: false, reindex: null }), dataUpdatedAt: 3000 });
    again();
    expect(screen.getByText(/Finished indexing everything again: 10 of 40 done/)).toBeInTheDocument();
  });

  it("does not keep a run shown as going because a list never loaded", async () => {
    mocks.start.mockResolvedValue(true);
    const user = userEvent.setup();
    const view = renderTab();
    await user.click(screen.getByRole("button", { name: /^Index everything$/ }));
    expect(await screen.findByText(/Still indexing/)).toBeInTheDocument();
    mocks.status = q({ data: undefined, isError: true, error: new HttpError("u", 500, ""), dataUpdatedAt: 0 });
    view.rerender(<MemoryRouter><IndexExistingTab /></MemoryRouter>);
    expect(screen.queryByText(/Still indexing/)).not.toBeInTheDocument();
  });

  it("does not say it ended while the run is still going, even if the progress is missing from one read", () => {
    mocks.status = q({ data: reindexing() });
    const view = renderTab();
    mocks.status = q({ data: page({ running: true, reindex: null }) });
    view.rerender(<MemoryRouter><IndexExistingTab /></MemoryRouter>);
    expect(screen.queryByText(/Finished indexing everything again/)).not.toBeInTheDocument();
  });
});
