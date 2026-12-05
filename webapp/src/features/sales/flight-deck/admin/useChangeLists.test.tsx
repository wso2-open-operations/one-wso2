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
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

vi.setConfig({ testTimeout: 30_000 });

const http = vi.hoisted(() => ({ post: vi.fn(), del: vi.fn(), patch: vi.fn() }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "tok" }));
vi.mock("@api/http", () => ({ authedGet: vi.fn(), authedPost: http.post, authedPatch: http.patch, authedPut: vi.fn(), authedDelete: http.del, HttpError: class HttpError extends Error {} }));
vi.mock("@config/apiConfig", () => ({ flightDeckServiceUrls: { tags: () => "https://fd.test/tags", tag: (name: string) => `https://fd.test/tags/${name}`, routes: () => "https://fd.test/routes" } }));
vi.mock("../api/useFlightDeckHome", () => ({ useFlightDeckBasis: () => ({ userSub: "u1", ready: true, configured: true }) }));

import { useChange } from "./useAdminContent";
import { useCreateTag, useDeleteTag } from "./useStructureAdmin";

const client = new QueryClient();
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const refreshed = (spy: { mock: { calls: unknown[][] } }): string[] => spy.mock.calls.map((c) => (c[0] as { queryKey: readonly string[] }).queryKey[2]);

beforeEach(() => {
  http.post.mockReset().mockResolvedValue(undefined);
  http.del.mockReset().mockResolvedValue(undefined);
  vi.restoreAllMocks();
});

describe("what an admin change refreshes", () => {
  it("refreshes every list for an ordinary change", async () => {
    const spy = vi.spyOn(client, "invalidateQueries").mockResolvedValue(undefined);
    const { result } = renderHook(() => useChange<number>(async () => undefined), { wrapper });
    await act(async () => { result.current.mutate(1); });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(refreshed(spy)).toHaveLength(15);
    expect(refreshed(spy)).toEqual(expect.arrayContaining(["feed", "board", "library-search", "admin-contents", "tags"]));
  });

  it("refreshes only the lists it is given", async () => {
    const spy = vi.spyOn(client, "invalidateQueries").mockResolvedValue(undefined);
    const { result } = renderHook(() => useChange<number>(async () => undefined, ["tags"]), { wrapper });
    await act(async () => { result.current.mutate(1); });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(refreshed(spy)).toEqual(["tags"]);
  });

  it("refreshes only the tag list when a tag is made or taken away", async () => {
    const spy = vi.spyOn(client, "invalidateQueries").mockResolvedValue(undefined);
    const { result } = renderHook(() => ({ create: useCreateTag(), remove: useDeleteTag() }), { wrapper });
    await act(async () => { await result.current.create.mutateAsync({ tagName: "Webinars" }); });
    await act(async () => { await result.current.remove.mutateAsync({ tagName: "Webinars" }); });
    expect(refreshed(spy)).toEqual(["tags", "tags"]);
  });
});
