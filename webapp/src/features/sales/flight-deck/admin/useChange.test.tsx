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

const mocks = vi.hoisted(() => ({ ready: true }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "tok" }));
vi.mock("@api/http", () => ({ authedGet: vi.fn(), authedPost: vi.fn(), authedPatch: vi.fn(), authedPut: vi.fn(), authedDelete: vi.fn(), HttpError: class HttpError extends Error {} }));
vi.mock("@config/apiConfig", () => ({ flightDeckServiceUrls: {} }));
vi.mock("../api/useFlightDeckHome", () => ({ useFlightDeckBasis: () => ({ userSub: "u1", ready: mocks.ready, configured: mocks.ready }) }));

import { useChange } from "./useAdminContent";

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;

beforeEach(() => { mocks.ready = true; });

describe("an admin change", () => {
  it("runs with the person's token when signed in and the backend is set", async () => {
    const run = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useChange<number>(run), { wrapper });
    await act(async () => { result.current.mutate(5); });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(run).toHaveBeenCalledWith(5, "tok");
  });

  it("sends nothing, and asks for no token, when not signed in or no backend is set", async () => {
    mocks.ready = false;
    const run = vi.fn();
    const { result } = renderHook(() => useChange<number>(run), { wrapper });
    await act(async () => { result.current.mutate(5); });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(run).not.toHaveBeenCalled();
    expect(result.current.error?.message).toMatch(/isn't connected/);
  });
});
