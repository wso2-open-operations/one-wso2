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

vi.setConfig({ testTimeout: 20_000 });

const mocks = vi.hoisted(() => {
  class HttpError extends Error {
    status = 0;
  }
  class RequestTimeoutError extends Error {}
  return { get: vi.fn(), HttpError, RequestTimeoutError };
});
vi.mock("@api/http", () => ({
  authedGet: mocks.get,
  HttpError: mocks.HttpError,
  RequestTimeoutError: mocks.RequestTimeoutError,
}));
vi.mock("@config/apiConfig", () => ({
  flightDeckServiceUrls: { privileges: () => "https://fd.test/employee-privileges" },
}));
vi.mock("../api/useFlightDeckHome", () => ({
  useFlightDeckBasis: () => ({
    getAccessToken: async () => "tok",
    userSub: "u1",
    configured: true,
    subState: { status: "ready", sub: "u1" },
    retryIdentity: () => {},
  }),
}));

import { PRIVILEGES_TIMEOUT_MS, useEmployeePrivileges } from "./useEmployeePrivileges";

let client = new QueryClient();
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);

beforeEach(() => {
  mocks.get.mockReset();
  client = new QueryClient();
});

describe("useEmployeePrivileges", () => {
  it("gives the request a short timeout", async () => {
    mocks.get.mockResolvedValue([1]);
    const { result } = renderHook(() => useEmployeePrivileges(true), { wrapper });
    await waitFor(() => expect(result.current.isResolving).toBe(false));
    expect(mocks.get).toHaveBeenCalledWith("https://fd.test/employee-privileges", "tok", undefined, {
      timeoutMs: PRIVILEGES_TIMEOUT_MS,
    });
    expect(PRIVILEGES_TIMEOUT_MS).toBeLessThanOrEqual(5000);
  });

  it("falls through to no privileges, at once and without a second attempt, when the request times out", async () => {
    mocks.get.mockRejectedValue(new mocks.RequestTimeoutError("no answer"));
    const { result } = renderHook(() => useEmployeePrivileges(true), { wrapper });
    await waitFor(() => expect(result.current.isResolving).toBe(false));
    expect(result.current).toMatchObject({ privileges: undefined, isError: true });
    expect(mocks.get).toHaveBeenCalledTimes(1);
  });

  it("still retries other failures once", async () => {
    mocks.get.mockRejectedValueOnce(new Error("boom")).mockResolvedValue([1]);
    const { result } = renderHook(() => useEmployeePrivileges(true), { wrapper });
    await waitFor(() => expect(result.current.privileges).toEqual([1]), { timeout: 5000 });
    expect(mocks.get).toHaveBeenCalledTimes(2);
  });
});
