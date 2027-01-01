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

import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));

// The hooks that pull Asgardeo into the module graph are replaced: that package does not resolve under vitest's ESM loader.
vi.mock("./useFlightDeckHome", () => ({ useFlightDeckBasis: () => ({ userSub: "u1", ready: true, configured: true, getAccessToken: async () => "token" }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@api/http", async (original) => ({ ...(await original<typeof import("@api/http")>()), authedGet: http.get, authedPost: http.post }));

import { HttpError } from "@api/http";
import { isSmartSearchOff, useIndexFailures, useIndexStatus, useReindexEstimate, useRetryIndex, useStartIndexAll, useStartReindex, useStopReindex } from "./useSmartSearchAdmin";

const wrapper = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};

describe("isSmartSearchOff", () => {
  it("is true only for a 'not found' answer", () => {
    expect(isSmartSearchOff(new HttpError("u", 404, ""))).toBe(true);
    expect(isSmartSearchOff(new HttpError("u", 500, ""))).toBe(false);
    expect(isSmartSearchOff(new Error("x"))).toBe(false);
    expect(isSmartSearchOff(null)).toBe(false);
  });
});

describe("useIndexFailures", () => {
  it("reads the failures, leaving out anything that isn't one and filling what is missing", async () => {
    http.get.mockResolvedValue([{ contentId: 1, description: "A", contentLink: "https://example.com", routePath: "/p", errorMessage: "Why", updatedOn: "2026-11-30 10:00:00", contentHidden: true, pageHidden: false }, { contentId: 2 }, null, { description: "no id" }, "x"]);
    const { result } = renderHook(() => useIndexFailures(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(http.get).toHaveBeenCalledWith(expect.stringMatching(/\/smart-search\/unindexed$/), "token");
    expect(result.current.data).toEqual([
      { contentId: 1, description: "A", contentLink: "https://example.com", routePath: "/p", errorMessage: "Why", updatedOn: "2026-11-30 10:00:00", contentHidden: true, pageHidden: false },
      { contentId: 2, description: "", contentLink: "", routePath: "", errorMessage: "", updatedOn: "", contentHidden: false, pageHidden: false },
    ]);
  });

  it("reads an answer that isn't a list as none", async () => {
    http.get.mockResolvedValue({ nope: true });
    const { result } = renderHook(() => useIndexFailures(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.data).toEqual([]));
  });
});

describe("useIndexStatus", () => {
  it("asks with the filters and page, and reads the answer", async () => {
    http.get.mockResolvedValue({ items: [{ contentId: 5, description: "A", contentType: "lms", contentSubtype: null, contentLink: "https://example.com", routePath: "", contentHidden: false, pageHidden: true, status: "failed", failureReason: "Why" }, { contentId: 6, status: "odd" }], page: 2, totalPages: 4, totalCount: 70, countIsApproximate: true, running: true });
    const { result } = renderHook(() => useIndexStatus({ contentType: "external", contentSubtype: "pdf", status: "failed", visibility: "hidden", sort: "newest", page: 2, count: 20 }), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.data).toBeDefined());
    const url = http.get.mock.calls[http.get.mock.calls.length - 1][0] as string;
    expect(url).toMatch(/\/smart-search\/backfill-status\?/);
    for (const part of ["page=2", "count=20", "contentType=external", "contentSubtype=pdf", "status=failed", "visibility=hidden", "sort=newest"]) expect(url).toContain(part);
    expect(result.current.data).toMatchObject({ page: 2, totalPages: 4, totalCount: 70, countIsApproximate: true, running: true });
    expect(result.current.data?.items[0]).toMatchObject({ contentId: 5, status: "failed", failureReason: "Why", contentHidden: false, pageHidden: true });
    expect(result.current.data?.items[1]).toMatchObject({ contentId: 6, status: "not_started", contentSubtype: null, contentHidden: false, pageHidden: false });
  });

  it("leaves filters that are empty out of the address", async () => {
    http.get.mockResolvedValue({ items: [] });
    const { result } = renderHook(() => useIndexStatus({ contentType: "", contentSubtype: "", status: "", visibility: "", sort: "", page: 1, count: 20 }), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.data).toBeDefined());
    const url = http.get.mock.calls[http.get.mock.calls.length - 1][0] as string;
    expect(url).not.toContain("contentType=");
    expect(url).not.toContain("contentSubtype=");
    expect(url).not.toContain("status=");
    expect(url).not.toContain("visibility=");
    expect(url).not.toContain("sort=");
    expect(result.current.data).toMatchObject({ items: [], page: 1, totalPages: 1, totalCount: 0, countIsApproximate: false, running: false });
  });
});

describe("the two that start something", () => {
  it("retries one content at its own address", async () => {
    http.post.mockResolvedValue(null);
    const { result } = renderHook(() => useRetryIndex(), { wrapper: wrapper() });
    await act(async () => {
      await result.current.mutateAsync(42);
    });
    expect(http.post).toHaveBeenLastCalledWith(expect.stringMatching(/\/smart-search\/documents\/42\/retry-index$/), "token", {});
  });

  it("starts indexing everything with the filters, and says whether a run started", async () => {
    http.post.mockResolvedValue({ started: true });
    const { result } = renderHook(() => useStartIndexAll(), { wrapper: wrapper() });
    let started = false;
    await act(async () => {
      started = await result.current.mutateAsync({ contentType: "external", contentSubtype: "pdf", maxCount: 30, retryFailed: true, visibility: "hidden" });
    });
    expect(started).toBe(true);
    const url = http.post.mock.calls[http.post.mock.calls.length - 1][0] as string;
    expect(url).toMatch(/\/smart-search\/backfill-index-all\?/);
    for (const part of ["contentType=external", "contentSubtype=pdf", "maxCount=30", "retryFailed=true", "visibility=hidden"]) expect(url).toContain(part);
    http.post.mockResolvedValue({ started: false });
    await act(async () => {
      started = await result.current.mutateAsync({ contentType: "", contentSubtype: "", retryFailed: false, visibility: "" });
    });
    expect(started).toBe(false);
    expect(http.post.mock.calls[http.post.mock.calls.length - 1][0]).toMatch(/backfill-index-all$/);
  });
});

describe("when something was last indexed", () => {
  const STATUS = { items: [], page: 1, totalPages: 1, totalCount: 0, countIsApproximate: false, running: false };
  const base = { contentType: "", contentSubtype: "", status: "", visibility: "", sort: "newest", page: 1, count: 20 };

  it("asks only from the day, or only before it, when that is chosen, and not at all otherwise", async () => {
    http.get.mockResolvedValue(STATUS);
    const from = renderHook(() => useIndexStatus({ ...base, indexedFrom: 1798675200 }), { wrapper: wrapper() });
    await waitFor(() => expect(from.result.current.data).toBeDefined());
    let url = http.get.mock.calls[http.get.mock.calls.length - 1][0] as string;
    expect(url).toContain("indexedFrom=1798675200");
    expect(url).not.toContain("indexedBefore");

    const before = renderHook(() => useIndexStatus({ ...base, indexedBefore: 1798675200 }), { wrapper: wrapper() });
    await waitFor(() => expect(before.result.current.data).toBeDefined());
    url = http.get.mock.calls[http.get.mock.calls.length - 1][0] as string;
    expect(url).toContain("indexedBefore=1798675200");
    expect(url).not.toContain("indexedFrom");

    const none = renderHook(() => useIndexStatus(base), { wrapper: wrapper() });
    await waitFor(() => expect(none.result.current.data).toBeDefined());
    url = http.get.mock.calls[http.get.mock.calls.length - 1][0] as string;
    expect(url).not.toMatch(/indexedFrom|indexedBefore/);
  });

  it("keeps a day that is the very start of time (0) as a real filter", async () => {
    http.get.mockResolvedValue(STATUS);
    const { result } = renderHook(() => useIndexStatus({ ...base, indexedFrom: 0 }), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(http.get.mock.calls[http.get.mock.calls.length - 1][0] as string).toContain("indexedFrom=0");
  });

  it("reads when each item was indexed, and none when it never was", async () => {
    http.get.mockResolvedValue({ ...STATUS, items: [{ contentId: 1, status: "indexed", indexedAt: 1798794000 }, { contentId: 2, status: "not_started" }, { contentId: 3, status: "failed", indexedAt: "soon" }] });
    const { result } = renderHook(() => useIndexStatus(base), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data?.items.map((i) => i.indexedAt)).toEqual([1798794000, null, null]);
  });
});

describe("indexing everything again", () => {
  const STATUS = { items: [], page: 1, totalPages: 1, totalCount: 0, countIsApproximate: false, running: true };
  const statusQuery = { contentType: "", contentSubtype: "", status: "", visibility: "", sort: "newest", page: 1, count: 20 };

  it("reads how far a run has got, and nothing when none is going", async () => {
    http.get.mockResolvedValue({ ...STATUS, reindex: { total: 10, done: 3, failed: 1, stopping: true } });
    const going = renderHook(() => useIndexStatus(statusQuery), { wrapper: wrapper() });
    await waitFor(() => expect(going.result.current.data).toBeDefined());
    expect(going.result.current.data?.reindex).toEqual({ total: 10, done: 3, failed: 1, stopping: true });

    http.get.mockResolvedValue({ ...STATUS, running: false });
    const quiet = renderHook(() => useIndexStatus(statusQuery), { wrapper: wrapper() });
    await waitFor(() => expect(quiet.result.current.data).toBeDefined());
    expect(quiet.result.current.data?.reindex).toBeNull();
  });

  it("looks at the list again every 15 seconds only while a run is shown", async () => {
    http.get.mockResolvedValue({ ...STATUS, reindex: { total: 10, done: 1, failed: 0, stopping: false } });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useIndexStatus(statusQuery), { wrapper: wrap });
    await waitFor(() => expect(result.current.data?.reindex).not.toBeNull());
    const query = client.getQueryCache().getAll()[0];
    const interval = query.observers[0].options.refetchInterval as unknown as (q: typeof query) => number | false;
    expect(interval(query)).toBe(15_000);
    http.get.mockResolvedValue({ ...STATUS, running: false });
    await act(async () => { await client.refetchQueries(); });
    await waitFor(() => expect(result.current.data?.reindex).toBeNull());
    expect(interval(client.getQueryCache().getAll()[0])).toBe(false);
  });

  it("does not take a half-written progress for a run", async () => {
    http.get.mockResolvedValue({ ...STATUS, reindex: { total: 10 } });
    const { result } = renderHook(() => useIndexStatus(statusQuery), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data?.reindex).toBeNull();
  });

  it("reads what it would involve, filling what is missing", async () => {
    http.get.mockResolvedValue({ itemsToReindex: 1200, estimatedMinutes: 150, running: false });
    const full = renderHook(() => useReindexEstimate(true), { wrapper: wrapper() });
    await waitFor(() => expect(full.result.current.data).toBeDefined());
    expect(http.get).toHaveBeenLastCalledWith(expect.stringMatching(/\/smart-search\/reindex-estimate$/), "token");
    expect(full.result.current.data).toEqual({ itemsToReindex: 1200, estimatedMinutes: 150, running: false });

    http.get.mockResolvedValue({});
    const bare = renderHook(() => useReindexEstimate(true), { wrapper: wrapper() });
    await waitFor(() => expect(bare.result.current.data).toBeDefined());
    expect(bare.result.current.data).toEqual({ itemsToReindex: 0, estimatedMinutes: null, running: false });
  });

  it("asks nothing until it is wanted", () => {
    http.get.mockClear();
    renderHook(() => useReindexEstimate(false), { wrapper: wrapper() });
    expect(http.get).not.toHaveBeenCalled();
  });

  it("starts it, and says whether it did and why not", async () => {
    http.post.mockResolvedValue({ started: true, items: 40 });
    const { result } = renderHook(() => useStartReindex(), { wrapper: wrapper() });
    let answer;
    await act(async () => { answer = await result.current.mutateAsync(); });
    expect(http.post).toHaveBeenLastCalledWith(expect.stringMatching(/\/smart-search\/reindex-all$/), "token", {});
    expect(answer).toEqual({ started: true, reason: null, items: 40 });

    http.post.mockResolvedValue({ started: false, reason: "An indexing run is already going.", items: 0 });
    await act(async () => { answer = await result.current.mutateAsync(); });
    expect(answer).toEqual({ started: false, reason: "An indexing run is already going.", items: 0 });
  });

  it("asks a run to stop", async () => {
    http.post.mockResolvedValue({ stopping: true });
    const { result } = renderHook(() => useStopReindex(), { wrapper: wrapper() });
    let stopping;
    await act(async () => { stopping = await result.current.mutateAsync(); });
    expect(http.post).toHaveBeenLastCalledWith(expect.stringMatching(/\/smart-search\/reindex-stop$/), "token", {});
    expect(stopping).toBe(true);
  });
});
