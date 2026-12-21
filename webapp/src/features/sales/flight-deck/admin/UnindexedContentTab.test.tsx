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
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { HttpError } from "@api/http";
import type { IndexFailure } from "./smartSearchAdmin";

vi.setConfig({ testTimeout: 20_000 });

// Mocked: the Asgardeo package does not resolve under vitest's ESM loader.
const mocks = vi.hoisted(() => ({ failures: {} as Record<string, unknown>, refetch: vi.fn(), retry: vi.fn() }));
vi.mock("../api/useSmartSearchAdmin", async (original) => ({
  ...(await original<typeof import("../api/useSmartSearchAdmin")>()),
  useIndexFailures: () => ({ ...mocks.failures, refetch: mocks.refetch }),
  useRetryIndex: () => ({ mutateAsync: mocks.retry, isPending: false }),
}));

import UnindexedContentTab from "./UnindexedContentTab";

const entry = (id: number, over: Partial<IndexFailure> = {}): IndexFailure => ({ contentId: id, description: `Content ${id}`, contentLink: `https://example.com/${id}`, routePath: "/products/api", errorMessage: `Reason ${id}`, updatedOn: "2026-11-30 10:00:00", contentHidden: false, pageHidden: false, ...over });
const q = (over: Record<string, unknown>) => ({ data: undefined, isPending: false, isError: false, isFetching: false, error: null, ...over });
// The marks shown in the row with this title.
const marksOf = (title: string): string[] => {
  const row = within(screen.getByText(title).parentElement as HTMLElement);
  return ["Hidden", "Page hidden"].filter((mark) => row.queryByText(mark) !== null);
};
const renderTab = () => render(<MemoryRouter><UnindexedContentTab /></MemoryRouter>);

beforeEach(() => {
  mocks.failures = q({ data: [entry(1), entry(2, { updatedOn: "2026-11-30 11:00:00" })] });
  [mocks.refetch, mocks.retry].forEach((m) => m.mockReset());
  mocks.retry.mockResolvedValue(undefined);
  mocks.refetch.mockResolvedValue({ data: [entry(1), entry(2, { updatedOn: "2026-11-30 11:00:00" })] });
});
afterEach(() => vi.useRealTimers());

describe("the failures list", () => {
  it("marks a content that is hidden, and one whose page is hidden, and leaves the others plain", () => {
    mocks.failures = q({ data: [entry(1), entry(2, { contentHidden: true }), entry(3, { pageHidden: true }), entry(4, { contentHidden: true, pageHidden: true })] });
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

  it("shows each failure with why, its links and when it was last checked, newest first", () => {
    renderTab();
    const cards = screen.getAllByRole("button", { name: /^Retry/ });
    expect(cards.map((c) => c.getAttribute("aria-label"))).toEqual(["Retry Content 2", "Retry Content 1"]);
    expect(screen.getByText("Reason 1")).toBeInTheDocument();
    expect(screen.getAllByText(/Last checked/).length).toBe(2);
    expect(screen.getAllByRole("link", { name: "Open content" })[0]).toHaveAttribute("href", "https://example.com/2");
    expect(screen.getAllByRole("link", { name: "Go to page" })[0]).toHaveAttribute("href", "/sales/flight-deck/library/page?path=%2Fproducts%2Fapi");
  });

  it("opens only a link that is https, and goes only to a page path that is a plain one", () => {
    mocks.failures = q({ data: [entry(1, { contentLink: "javascript:alert(1)", routePath: "//evil.com" }), entry(2, { routePath: "" })] });
    renderTab();
    expect(screen.queryByRole("link", { name: "Open content" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Open content" })).toHaveLength(1);
    expect(screen.queryByRole("link", { name: "Go to page" })).not.toBeInTheDocument();
  });

  it("says nothing is unindexed when the list is empty", () => {
    mocks.failures = q({ data: [] });
    renderTab();
    expect(screen.getByText("Nothing is unindexed")).toBeInTheDocument();
    expect(screen.getByText(/either indexed or still working on it/)).toBeInTheDocument();
  });

  it("shows loading, an error, and says Smart Search is off when the backend says so", () => {
    mocks.failures = q({ isPending: true });
    const first = renderTab();
    expect(screen.getByLabelText("Loading the list")).toBeInTheDocument();
    first.unmount();
    mocks.failures = q({ isError: true, error: new Error("x") });
    const second = renderTab();
    expect(screen.getByText(/Couldn't load the list right now/)).toBeInTheDocument();
    second.unmount();
    mocks.failures = q({ isError: true, error: new HttpError("u", 404, "") });
    renderTab();
    expect(screen.getByText(/Smart Search is switched off/)).toBeInTheDocument();
    expect(screen.queryByText(/Couldn't load the list right now/)).not.toBeInTheDocument();
  });

  it("pages ten at a time", async () => {
    const user = userEvent.setup();
    mocks.failures = q({ data: Array.from({ length: 12 }, (_, i) => entry(i + 1, { updatedOn: `2026-11-30 10:${String(i).padStart(2, "0")}:00` })) });
    renderTab();
    expect(screen.getAllByRole("button", { name: /^Retry/ })).toHaveLength(10);
    await user.click(screen.getByRole("button", { name: "Go to page 2" }));
    expect(screen.getAllByRole("button", { name: /^Retry/ })).toHaveLength(2);
  });

  it("reads the list again on Refresh", async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole("button", { name: "Refresh" }));
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });
});

describe("retrying", () => {
  it("says it started, and looks again after a minute, then says what came of it", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderTab();
    await user.click(screen.getByRole("button", { name: "Retry Content 1" }));
    expect(mocks.retry).toHaveBeenCalledWith(1);
    expect(await screen.findByText("Retry started - the result will show up here in about a minute.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry Content 1" })).toBeDisabled();
    mocks.refetch.mockResolvedValue({ data: [entry(2, { updatedOn: "2026-11-30 11:00:00" })] });
    await act(async () => void vi.advanceTimersByTime(75_000));
    expect(await screen.findByText(/No failure so far - this content is indexed or still being indexed/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry Content 1" })).toBeEnabled();
  });

  it("schedules no later check when the tab is left while the retry is still going", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    let finishRetry: () => void = () => {};
    mocks.retry.mockImplementation(() => new Promise<void>((resolve) => { finishRetry = resolve; }));
    const { unmount } = renderTab();
    await user.click(screen.getByRole("button", { name: "Retry Content 1" }));
    unmount();
    await act(async () => { finishRetry(); });
    mocks.refetch.mockClear();
    await act(async () => void vi.advanceTimersByTime(200_000));
    expect(mocks.refetch).not.toHaveBeenCalled();
  });

  it("doesn't report a result from the old list when the check after a minute fails", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderTab();
    await user.click(screen.getByRole("button", { name: "Retry Content 1" }));
    expect(await screen.findByText("Retry started - the result will show up here in about a minute.")).toBeInTheDocument();
    mocks.refetch.mockResolvedValue({ isError: true, data: [entry(2, { updatedOn: "2026-11-30 11:00:00" })] });
    await act(async () => void vi.advanceTimersByTime(75_000));
    expect(await screen.findByText(/Couldn't check the result just now/)).toBeInTheDocument();
    expect(screen.queryByText(/No failure so far/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry Content 1" })).toBeEnabled();
  });

  it("says why it still failed when the failure has a new time", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderTab();
    await user.click(screen.getByRole("button", { name: "Retry Content 1" }));
    mocks.refetch.mockResolvedValue({ data: [entry(1, { updatedOn: "2026-11-30 12:00:00", errorMessage: "Not shared" })] });
    await act(async () => void vi.advanceTimersByTime(75_000));
    expect(await screen.findByText("This still failed to index: Not shared")).toBeInTheDocument();
  });

  it("says it is still checking when the answer hasn't come", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderTab();
    await user.click(screen.getByRole("button", { name: "Retry Content 1" }));
    await act(async () => void vi.advanceTimersByTime(75_000));
    expect(await screen.findByText(/Still checking - this is taking longer than usual/)).toBeInTheDocument();
  });

  it("gives the answer at once when the failure already has a new time", async () => {
    const user = userEvent.setup();
    mocks.refetch.mockResolvedValue({ data: [entry(1, { updatedOn: "2026-11-30 12:00:00", errorMessage: "Not shared" })] });
    renderTab();
    await user.click(screen.getByRole("button", { name: "Retry Content 1" }));
    expect(await screen.findByText("This still failed to index: Not shared")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry Content 1" })).toBeEnabled();
  });

  it("says when there were too many retries, and when it couldn't be done", async () => {
    const user = userEvent.setup();
    mocks.retry.mockRejectedValueOnce(new HttpError("u", 429, ""));
    renderTab();
    await user.click(screen.getByRole("button", { name: "Retry Content 1" }));
    expect(await screen.findByText("Too many retries. Please try again in a minute.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry Content 1" })).toBeEnabled();
    mocks.retry.mockRejectedValueOnce(new HttpError("u", 500, ""));
    await user.click(screen.getByRole("button", { name: "Retry Content 1" }));
    expect(await screen.findByText("Couldn't retry this content. Please try again in a moment.")).toBeInTheDocument();
  });

  it("looks for no answer after the screen is gone", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { unmount } = renderTab();
    await user.click(screen.getByRole("button", { name: "Retry Content 1" }));
    const before = mocks.refetch.mock.calls.length;
    unmount();
    await act(async () => void vi.advanceTimersByTime(80_000));
    expect(mocks.refetch.mock.calls.length).toBe(before);
    expect(within(document.body).queryByText(/Still checking/)).not.toBeInTheDocument();
  });
});
