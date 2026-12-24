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
import { isSmartSearchOff, useIndexFailures, useIndexStatus, useRetryIndex, useStartIndexAll } from "./useSmartSearchAdmin";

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
