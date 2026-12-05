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

// The hooks that pull Asgardeo into the module graph are replaced: that package does not resolve under vitest's ESM loader.
vi.mock("../api/useFlightDeckHome", () => ({ useFlightDeckBasis: () => ({ userSub: "u1", ready: true, configured: true, getAccessToken: async () => "token" }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
const http = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@api/http", async (original) => ({ ...(await original<typeof import("@api/http")>()), authedGet: http.get, authedPut: vi.fn().mockResolvedValue(null), authedDelete: vi.fn().mockResolvedValue(undefined) }));

import { ROOT } from "../api/flightDeckClient";
import { ADMIN_PAGE_SIZE, useAdminContentPicker, useSetMustRead } from "./useAdminContent";

// The app's own setting: a list is never re-read just because its screen opens again.
const appLikeClient = () => new QueryClient({ defaultOptions: { queries: { refetchOnMount: false, refetchOnWindowFocus: false, retry: false } } });

describe("a change made by an admin", () => {
  it("fetches the lists of screens that are not open again, so they are right when opened", async () => {
    const client = appLikeClient();
    const homeCard = vi.fn().mockResolvedValue(["old"]);
    const unrelated = vi.fn().mockResolvedValue(["same"]);
    // Home was visited, then left: its list is cached, with nobody watching it.
    await client.fetchQuery({ queryKey: [ROOT, "u1", "must-reads", "card"], queryFn: homeCard });
    await client.fetchQuery({ queryKey: [ROOT, "u1", "something-else"], queryFn: unrelated });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useSetMustRead(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ contentId: 1, mark: true });
    });

    await waitFor(() => expect(homeCard).toHaveBeenCalledTimes(2));
    expect(unrelated).toHaveBeenCalledTimes(1);
  });
});

describe("the picker's list of contents", () => {
  const rows = (from: number, n: number) => Array.from({ length: n }, (_, i) => ({ contentId: from + i }));
  // One client for the test: a new one on every render would start the query over each time.
  const withClient = () => {
    const client = appLikeClient();
    return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };

  it("asks for the next page only when asked, and stops when everything is listed", async () => {
    http.get.mockImplementation(async (url: string) => (url.includes("offset=0") ? { items: rows(1, ADMIN_PAGE_SIZE), total: 20 } : { items: rows(16, 5), total: 20 }));
    const { result } = renderHook(() => useAdminContentPicker("", true), { wrapper: withClient() });
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(1));
    expect(result.current.hasNextPage).toBe(true);
    expect(http.get).toHaveBeenCalledTimes(1);
    await act(async () => {
      await result.current.fetchNextPage();
    });
    expect(http.get).toHaveBeenLastCalledWith(expect.stringContaining(`offset=${ADMIN_PAGE_SIZE}`), "token");
    await waitFor(() => expect(result.current.data?.pages.flatMap((p) => p.items)).toHaveLength(20));
    expect(result.current.hasNextPage).toBe(false);
  });

  it("sends what was typed, and only published contents", async () => {
    http.get.mockResolvedValue({ items: [], total: 0 });
    renderHook(() => useAdminContentPicker("pricing", true), { wrapper: withClient() });
    await waitFor(() => expect(http.get).toHaveBeenCalled());
    expect(http.get).toHaveBeenLastCalledWith(expect.stringMatching(/search=pricing.*status=published|status=published.*search=pricing/), "token");
  });
});
