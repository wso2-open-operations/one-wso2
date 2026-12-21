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
import { FLIGHT_DECK_ADMIN_GROUP_ID, FLIGHT_DECK_EDITOR_ID, FLIGHT_DECK_INSIGHTS_ID, FLIGHT_DECK_SEARCH_INDEX_ID } from "./adminPaths";

vi.setConfig({ testTimeout: 20_000 });

const { RequestTimeoutError } = vi.hoisted(() => ({ RequestTimeoutError: class RequestTimeoutError extends Error {} }));
const mocks = vi.hoisted(() => ({ get: vi.fn(), retryIdentity: vi.fn(), userSub: "u1" as string | undefined, subState: { status: "ready", sub: "u1" } as { status: string; sub?: string; message?: string } }));
vi.mock("@api/http", () => ({
  authedGet: mocks.get,
  HttpError: class HttpError extends Error {
    status = 0;
  },
  RequestTimeoutError,
}));
vi.mock("@config/apiConfig", () => ({ flightDeckServiceUrls: { privileges: () => "https://fd.test/employee-privileges" } }));
vi.mock("../api/useFlightDeckHome", () => ({ useFlightDeckBasis: () => ({ getAccessToken: async () => "tok", userSub: mocks.userSub, configured: true, subState: mocks.subState, retryIdentity: mocks.retryIdentity }) }));

import { flightDeckAdminVisibility, useFlightDeckAdminGate, type FlightDeckAdminGate } from "./useFlightDeckAdminGate";

// One client for a whole test: a new one on every render would forget what it had learned.
let client = new QueryClient();
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;

beforeEach(() => {
  mocks.get.mockReset();
  mocks.retryIdentity.mockReset();
  mocks.userSub = "u1";
  mocks.subState = { status: "ready", sub: "u1" };
  client = new QueryClient();
});

describe("when who the person is can't be worked out", () => {
  it("keeps waiting while the identity is still loading", () => {
    mocks.userSub = undefined;
    mocks.subState = { status: "loading" };
    const { result } = renderHook(() => useFlightDeckAdminGate(true), { wrapper });
    expect(result.current).toMatchObject({ isResolving: true, isError: false });
    expect(mocks.get).not.toHaveBeenCalled();
  });

  it("reports the failure instead of waiting for ever, and retries the identity, not the privilege list", () => {
    mocks.userSub = undefined;
    mocks.subState = { status: "error", message: "could not read the sign-in" };
    const { result } = renderHook(() => useFlightDeckAdminGate(true), { wrapper });
    expect(result.current).toMatchObject({ isResolving: false, isError: true, isAdmin: false, canViewInsights: false });
    result.current.retry();
    expect(mocks.retryIdentity).toHaveBeenCalledTimes(1);
    expect(mocks.get).not.toHaveBeenCalled();
  });
});

describe("who the gate says someone is", () => {
  it("knows an admin from the privilege list", async () => {
    mocks.get.mockResolvedValue([1, 537]);
    const { result } = renderHook(() => useFlightDeckAdminGate(true), { wrapper });
    await waitFor(() => expect(result.current.isResolving).toBe(false));
    expect(result.current).toMatchObject({ isAdmin: true, isAnalyticsViewer: false, canViewInsights: true });
  });

  it("knows a member of the analytics viewer group, who is not an admin", async () => {
    mocks.get.mockResolvedValue([1, 612]);
    const { result } = renderHook(() => useFlightDeckAdminGate(true), { wrapper });
    await waitFor(() => expect(result.current.isResolving).toBe(false));
    expect(result.current).toMatchObject({ isAdmin: false, isAnalyticsViewer: true, canViewInsights: true });
  });

  it("gives everyone else nothing", async () => {
    mocks.get.mockResolvedValue([1]);
    const { result } = renderHook(() => useFlightDeckAdminGate(true), { wrapper });
    await waitFor(() => expect(result.current.isResolving).toBe(false));
    expect(result.current).toMatchObject({ isAdmin: false, isAnalyticsViewer: false, canViewInsights: false });
  });

  it("gives nothing, and reports the failure, when the check itself fails", async () => {
    mocks.get.mockRejectedValue(new Error("down"));
    const { result } = renderHook(() => useFlightDeckAdminGate(true), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true), { timeout: 8000 });
    expect(result.current).toMatchObject({ isAdmin: false, canViewInsights: false });
  });

  it("reports a request that timed out as the same failure, at once", async () => {
    mocks.get.mockRejectedValue(new RequestTimeoutError("no answer"));
    const { result } = renderHook(() => useFlightDeckAdminGate(true), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current).toMatchObject({ isAdmin: false, canViewInsights: false });
    expect(mocks.get).toHaveBeenCalledTimes(1);
  });

  it("doesn't ask while it is told not to", () => {
    renderHook(() => useFlightDeckAdminGate(false), { wrapper });
    expect(mocks.get).not.toHaveBeenCalled();
  });
});

describe("what the menu shows", () => {
  const gate = (over: Partial<FlightDeckAdminGate>): FlightDeckAdminGate => ({ isAdmin: false, isAnalyticsViewer: false, canViewInsights: false, isResolving: false, isError: false, retry: () => undefined, ...over });
  const seen = (g: FlightDeckAdminGate) => [FLIGHT_DECK_ADMIN_GROUP_ID, FLIGHT_DECK_EDITOR_ID, FLIGHT_DECK_SEARCH_INDEX_ID, FLIGHT_DECK_INSIGHTS_ID].filter((id) => flightDeckAdminVisibility(g).canSee(id));

  it("shows an admin every Admin Panel row", () => {
    expect(seen(gate({ isAdmin: true, canViewInsights: true }))).toEqual([FLIGHT_DECK_ADMIN_GROUP_ID, FLIGHT_DECK_EDITOR_ID, FLIGHT_DECK_SEARCH_INDEX_ID, FLIGHT_DECK_INSIGHTS_ID]);
  });

  it("shows the analytics viewer group the Admin Panel with only Insights in it", () => {
    expect(seen(gate({ isAnalyticsViewer: true, canViewInsights: true }))).toEqual([FLIGHT_DECK_ADMIN_GROUP_ID, FLIGHT_DECK_INSIGHTS_ID]);
  });

  it("shows no one else any of it, and nothing while the answer is on its way", () => {
    expect(seen(gate({}))).toEqual([]);
    expect(seen(gate({ isAdmin: true, canViewInsights: true, isResolving: true }))).toEqual([]);
  });

  it("says nothing about rows that are not its own", () => {
    expect(flightDeckAdminVisibility(gate({ isAdmin: true, canViewInsights: true })).canSee("sales-echo")).toBe(false);
  });
});
