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
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { HttpError } from "@api/http";
import type { IndexStatusItem, IndexStatusPage } from "./smartSearchAdmin";

vi.setConfig({ testTimeout: 20_000 });

// Mocked: the Asgardeo package does not resolve under vitest's ESM loader.
const mocks = vi.hoisted(() => ({ status: {} as Record<string, unknown>, asked: vi.fn(), refetch: vi.fn(), start: vi.fn() }));
vi.mock("../api/useSmartSearchAdmin", async (original) => ({
  ...(await original<typeof import("../api/useSmartSearchAdmin")>()),
  useIndexStatus: (query: { page: number }) => {
    mocks.asked(query);
    const data = mocks.status.data as { totalPages: number } | undefined;
    return { ...mocks.status, data: data ? { ...data, page: Math.min(query.page, data.totalPages) } : undefined, refetch: mocks.refetch };
  },
  useStartIndexAll: () => ({ mutateAsync: mocks.start, isPending: false }),
}));

import IndexExistingTab from "./IndexExistingTab";

const item = (id: number, over: Partial<IndexStatusItem> = {}): IndexStatusItem => ({ contentId: id, description: `Content ${id}`, contentType: "slides", contentSubtype: null, contentLink: `https://example.com/${id}`, routePath: "/products", contentHidden: false, pageHidden: false, status: "not_started", failureReason: null, ...over });
const page = (over: Partial<IndexStatusPage> = {}): IndexStatusPage => ({ items: [item(1), item(2, { status: "failed", failureReason: "Not shared" })], page: 1, totalPages: 3, totalCount: 45, countIsApproximate: false, running: false, ...over });
const q = (over: Record<string, unknown>) => ({ data: undefined, isPending: false, isError: false, isFetching: false, isPlaceholderData: false, dataUpdatedAt: 1000, error: null, ...over });
const last = () => mocks.asked.mock.calls[mocks.asked.mock.calls.length - 1][0] as { contentType: string; contentSubtype: string; status: string; visibility: string; sort: string; page: number; count: number };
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
  [mocks.asked, mocks.refetch, mocks.start].forEach((m) => m.mockReset());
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
    expect(screen.getByRole("button", { name: /index everything/i })).toBeDisabled();
  });

  it("does the same on the very first load, when there are no earlier rows at all", async () => {
    const user = userEvent.setup();
    renderTab();
    mocks.status = q({ isPending: true, isFetching: true });
    await user.type(screen.getByLabelText("Max to index (optional)"), "5");
    expect(screen.getByLabelText("Loading the list")).toBeInTheDocument();
    expect(screen.queryByText(/Showing the next 5/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /index everything/i })).toBeDisabled();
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
