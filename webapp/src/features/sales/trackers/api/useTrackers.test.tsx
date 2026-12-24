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

import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setSalesPreviewMembership } from "@config/salesPreview";
import type { CallTrackers } from "../types";

// The hooks' own gating is under test, so only what they sit on is stubbed: the identity, and
// the client that would call the Echo backend.
const client = vi.hoisted(() => ({ callTrackers: vi.fn(), opened: vi.fn() }));
vi.mock("@config/apiConfig", () => ({ isEchoBackendConfigured: () => true }));
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@hooks/useAsgardeoSub", () => ({
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "user-under-test" }, retry: vi.fn() }),
  foldIdentityError: (result: unknown) => result,
}));
vi.mock("./trackersClient", () => ({ httpTrackersClient: () => client }));

import { CALL_PENDING_REFETCH_MS, useCallTrackers, useTrackerOpened } from "./useTrackers";

const MEETING_ID = 7;
const TRACKER_ID = 3;

const call = (scanPending: boolean): CallTrackers => ({
  meetingId: MEETING_ID,
  trackers: [
    {
      tracker: { id: TRACKER_ID, scanPending } as CallTrackers["trackers"][number]["tracker"],
      count: 0,
      keywords: [],
      mentions: [],
    },
  ],
});

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);

const saved = window.config;
const setFlag = (value: boolean | "preview") => {
  window.config = { ...(saved ?? {}), ONE_WSO2_PREVIEW_FEATURES: { smartTrackers: value } } as Window["config"];
};

beforeEach(() => {
  client.callTrackers.mockReset();
  client.opened.mockReset();
  client.callTrackers.mockResolvedValue(call(false));
  client.opened.mockResolvedValue(undefined);
  setSalesPreviewMembership(null);
});
afterEach(() => {
  window.config = saved;
  setSalesPreviewMembership(null);
  vi.useRealTimers();
});

describe("Smart Trackers hooks with the feature off", () => {
  it("asks the backend for nothing when the flag is off", async () => {
    setFlag(false);
    const { result } = renderHook(() => useCallTrackers(MEETING_ID), { wrapper });
    // Give a query that wrongly ran a moment to start.
    await act(async () => {
      await Promise.resolve();
    });
    expect(client.callTrackers).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe("idle");
  });

  it("asks for nothing under preview when the person is not a member", async () => {
    setFlag("preview");
    setSalesPreviewMembership({ sub: "user-under-test", member: false });
    renderHook(() => useCallTrackers(MEETING_ID), { wrapper });
    await act(async () => {
      await Promise.resolve();
    });
    expect(client.callTrackers).not.toHaveBeenCalled();
  });

  it("asks for nothing while the call is not known yet", async () => {
    setFlag(true);
    renderHook(() => useCallTrackers(null), { wrapper });
    await act(async () => {
      await Promise.resolve();
    });
    expect(client.callTrackers).not.toHaveBeenCalled();
  });

  it("asks for the call's trackers once the feature is on for the person", async () => {
    setFlag("preview");
    setSalesPreviewMembership({ sub: "user-under-test", member: true });
    const { result } = renderHook(() => useCallTrackers(MEETING_ID), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(client.callTrackers).toHaveBeenCalledWith(MEETING_ID);
  });

  it("reports an opened item only when the feature is on", () => {
    setFlag(false);
    const off = renderHook(() => useTrackerOpened(), { wrapper });
    off.result.current(TRACKER_ID);
    expect(client.opened).not.toHaveBeenCalled();

    setFlag(true);
    const on = renderHook(() => useTrackerOpened(), { wrapper });
    on.result.current(TRACKER_ID);
    expect(client.opened).toHaveBeenCalledExactlyOnceWith(TRACKER_ID);
  });

  it("ignores a failed report of an opened item", async () => {
    setFlag(true);
    client.opened.mockRejectedValue(new Error("down"));
    const { result } = renderHook(() => useTrackerOpened(), { wrapper });
    expect(() => result.current(TRACKER_ID)).not.toThrow();
    await act(async () => {
      await Promise.resolve();
    });
  });
});

describe("useCallTrackers polling", () => {
  const FEW_POLLS = 3;

  it("looks again every few seconds while a tracker is being checked, and stops once none is", async () => {
    setFlag(true);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    client.callTrackers.mockResolvedValue(call(true));
    const { result } = renderHook(() => useCallTrackers(MEETING_ID), { wrapper });
    await waitFor(() => expect(result.current.data?.trackers[0].tracker.scanPending).toBe(true));
    const first = client.callTrackers.mock.calls.length;

    await act(() => vi.advanceTimersByTimeAsync(CALL_PENDING_REFETCH_MS * FEW_POLLS));
    expect(client.callTrackers.mock.calls.length).toBeGreaterThan(first);

    // The scan finishes: the next look sees it, and nothing is asked after that.
    client.callTrackers.mockResolvedValue(call(false));
    await act(() => vi.advanceTimersByTimeAsync(CALL_PENDING_REFETCH_MS));
    await waitFor(() => expect(result.current.data?.trackers[0].tracker.scanPending).toBe(false));
    const settled = client.callTrackers.mock.calls.length;
    await act(() => vi.advanceTimersByTimeAsync(CALL_PENDING_REFETCH_MS * FEW_POLLS));
    expect(client.callTrackers.mock.calls.length).toBe(settled);
  });

  it("does not poll when no tracker is being checked", async () => {
    setFlag(true);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { result } = renderHook(() => useCallTrackers(MEETING_ID), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    await act(() => vi.advanceTimersByTimeAsync(CALL_PENDING_REFETCH_MS * FEW_POLLS));
    expect(client.callTrackers).toHaveBeenCalledTimes(1);
  });
});
