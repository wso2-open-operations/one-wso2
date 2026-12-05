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
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

vi.setConfig({ testTimeout: 30_000 });

const mocks = vi.hoisted(() => ({ get: vi.fn(), ready: true }));
vi.mock("@api/http", () => ({ authedGet: mocks.get, authedPost: vi.fn(), authedPatch: vi.fn(), authedDelete: vi.fn(), authedPut: vi.fn(), HttpError: class HttpError extends Error {} }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "tok" }));
vi.mock("@config/apiConfig", () => ({
  flightDeckServiceUrls: { adminContents: (q: { contentId?: number; limit: number; offset: number }) => `https://fd.test/admin/contents?limit=${q.limit}&offset=${q.offset}${q.contentId !== undefined ? `&contentId=${q.contentId}` : ""}` },
}));
vi.mock("../api/useFlightDeckHome", () => ({ useFlightDeckBasis: () => ({ getAccessToken: async () => "tok", userSub: "u1", ready: mocks.ready }) }));

import { useAdminContentRow } from "./useAdminContent";

let client = new QueryClient();
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const page = (ids: number[]) => ({ items: ids.map((contentId) => ({ contentId, description: `Item ${contentId}` })), total: ids.length, published: ids.length, hidden: 0, toReview: 0, mustReads: 0 });

beforeEach(() => {
  mocks.get.mockReset();
  mocks.ready = true;
  client = new QueryClient();
});

describe("one content's admin row", () => {
  it("asks for that content by its id and returns its row", async () => {
    mocks.get.mockResolvedValue(page([7]));
    const { result } = renderHook(() => useAdminContentRow(7, true), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mocks.get.mock.calls[0][0]).toContain("contentId=7");
    expect(result.current.data).toMatchObject({ contentId: 7, description: "Item 7" });
  });

  it("takes the row by its own id, never the first that comes back, as a backend that ignores the id would send", async () => {
    mocks.get.mockResolvedValue(page([1, 2, 3]));
    const { result } = renderHook(() => useAdminContentRow(7, true), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
    mocks.get.mockResolvedValue(page([1, 7, 3]));
    client = new QueryClient();
    const again = renderHook(() => useAdminContentRow(7, true), { wrapper });
    await waitFor(() => expect(again.result.current.isSuccess).toBe(true));
    expect(again.result.current.data?.contentId).toBe(7);
  });

  it("is null for a content that isn't there, and reads an answer without a list as none", async () => {
    mocks.get.mockResolvedValue({ total: 0 });
    const { result } = renderHook(() => useAdminContentRow(7, true), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it("asks nothing when it isn't wanted or the sign-in isn't ready", () => {
    renderHook(() => useAdminContentRow(7, false), { wrapper });
    mocks.ready = false;
    renderHook(() => useAdminContentRow(7, true), { wrapper });
    expect(mocks.get).not.toHaveBeenCalled();
  });
});
