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
import type { Tracker, TrackerCalls, TrackerList } from "../types";

const client = {
  callTrackers: vi.fn(),
  trackers: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  trackerCalls: vi.fn(),
  opened: vi.fn(),
};
vi.mock("./trackersClient", () => ({ httpTrackersClient: () => client }));
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@hooks/useAsgardeoSub", () => ({
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "u1" }, retry: vi.fn() }),
  foldIdentityError: <T,>(result: T) => result,
}));
vi.mock("@config/apiConfig", () => ({ isEchoBackendConfigured: () => true }));
vi.mock("@config/previewFeatures", () => ({ isPreviewEnabled: () => true }));

import {
  callsRefetchInterval,
  listRefetchInterval,
  PENDING_REFETCH_MS,
  useCallTrackers,
  useCreateTracker,
  useDeleteTracker,
  useRefreshTrackerCalls,
  useTrackerCalls,
  useTrackerList,
  useUpdateTracker,
} from "./useTrackers";

const tracker = (over: Partial<Tracker> = {}): Tracker => ({
  id: 1,
  name: "Kong",
  type: "COMPETITOR",
  active: true,
  keywords: ["Kong"],
  exclusions: [],
  scope: "SHARED",
  mine: false,
  canEdit: true,
  scanPending: false,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
  ...over,
});
const listOf = (...trackers: Tracker[]): TrackerList => ({
  trackers,
  canManage: true,
  canShare: true,
  privateLimit: 3,
});
const callsOf = (t: Tracker): TrackerCalls => ({ tracker: t, count: 0, coveredSince: null, calls: [] });

const wrapper = (qc: QueryClient) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  };
const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
const query = { page: 0, pageSize: 10, owners: [], regions: [] };

beforeEach(() => vi.resetAllMocks());

describe("refetch while a tracker is being checked", () => {
  it("is on, every 5 seconds, only while a tracker is pending", () => {
    expect(PENDING_REFETCH_MS).toBe(5000);
    expect(listRefetchInterval(listOf(tracker(), tracker({ id: 2, scanPending: true })))).toBe(5000);
    expect(listRefetchInterval(listOf(tracker()))).toBe(false);
    expect(listRefetchInterval(undefined)).toBe(false);
    expect(callsRefetchInterval(callsOf(tracker({ scanPending: true })))).toBe(5000);
    expect(callsRefetchInterval(callsOf(tracker()))).toBe(false);
    expect(callsRefetchInterval(undefined)).toBe(false);
  });

  it("polls the list while pending and stops once it is clear", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      client.trackers
        .mockResolvedValueOnce(listOf(tracker({ scanPending: true })))
        .mockResolvedValue(listOf(tracker()));
      const { result } = renderHook(() => useTrackerList(), { wrapper: wrapper(newClient()) });
      await waitFor(() => expect(result.current.data?.trackers[0].scanPending).toBe(true));
      expect(client.trackers).toHaveBeenCalledTimes(1);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(PENDING_REFETCH_MS + 100);
      });
      await waitFor(() => expect(result.current.data?.trackers[0].scanPending).toBe(false));
      expect(client.trackers).toHaveBeenCalledTimes(2);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(PENDING_REFETCH_MS * 3);
      });
      expect(client.trackers).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("polls a tracker's calls while pending and stops once it is clear", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      client.trackerCalls
        .mockResolvedValueOnce(callsOf(tracker({ scanPending: true })))
        .mockResolvedValue(callsOf(tracker()));
      const { result } = renderHook(() => useTrackerCalls(1, query), { wrapper: wrapper(newClient()) });
      await waitFor(() => expect(result.current.data?.tracker.scanPending).toBe(true));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(PENDING_REFETCH_MS + 100);
      });
      await waitFor(() => expect(result.current.data?.tracker.scanPending).toBe(false));
      expect(client.trackerCalls).toHaveBeenCalledTimes(2);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(PENDING_REFETCH_MS * 3);
      });
      expect(client.trackerCalls).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("changing a tracker", () => {
  const cases = [
    [
      "creates",
      "create",
      (m: Mutations) => m.create.mutateAsync({ name: "Mesh", type: "TOPIC", keywords: ["mesh"], scope: "PRIVATE" }),
    ],
    ["updates", "update", (m: Mutations) => m.update.mutateAsync({ id: 1, change: { active: false } })],
    ["deletes", "remove", (m: Mutations) => m.remove.mutateAsync(1)],
  ] as const;

  type Mutations = {
    create: ReturnType<typeof useCreateTracker>;
    update: ReturnType<typeof useUpdateTracker>;
    remove: ReturnType<typeof useDeleteTracker>;
  };

  const setup = async () => {
    client.trackers.mockResolvedValue(listOf(tracker()));
    client.trackerCalls.mockResolvedValue(callsOf(tracker()));
    client.callTrackers.mockResolvedValue({ meetingId: 5, trackers: [] });
    const qc = newClient();
    const { result } = renderHook(
      () => ({
        list: useTrackerList(),
        calls: useTrackerCalls(1, query),
        call: useCallTrackers(5),
        create: useCreateTracker(),
        update: useUpdateTracker(),
        remove: useDeleteTracker(),
      }),
      { wrapper: wrapper(qc) },
    );
    await waitFor(() => expect(result.current.calls.data).toBeDefined());
    await waitFor(() => expect(result.current.call.data).toBeDefined());
    expect(client.trackers).toHaveBeenCalledTimes(1);
    expect(client.trackerCalls).toHaveBeenCalledTimes(1);
    expect(client.callTrackers).toHaveBeenCalledTimes(1);
    return { qc, result };
  };

  it.each(cases)("%s: fetches the list, the open tracker's calls and the call tab again", async (_, name, run) => {
    client[name].mockResolvedValue(tracker({ id: 9, scanPending: true }));
    const { qc, result } = await setup();
    const invalidated = vi.spyOn(qc, "invalidateQueries");

    await act(async () => {
      await run(result.current);
    });
    expect(client.trackers).toHaveBeenCalledTimes(2);
    expect(client.trackerCalls).toHaveBeenCalledTimes(2);
    expect(client.callTrackers).toHaveBeenCalledTimes(2);
    expect(invalidated.mock.calls.map(([filters]) => filters?.queryKey)).toEqual(
      expect.arrayContaining([["trackers", "u1"], ["tracker-calls", "u1"], ["call-trackers", "u1"]]),
    );
  });

  it.each(cases)("%s: leaves what was fetched alone when it is refused", async (_, name, run) => {
    client[name].mockRejectedValue(new Error("refused"));
    const { qc, result } = await setup();
    const invalidated = vi.spyOn(qc, "invalidateQueries");

    await act(async () => {
      await expect(run(result.current)).rejects.toThrow("refused");
    });
    expect(invalidated).not.toHaveBeenCalled();
    expect(client.trackers).toHaveBeenCalledTimes(1);
    expect(client.trackerCalls).toHaveBeenCalledTimes(1);
    expect(client.callTrackers).toHaveBeenCalledTimes(1);
  });
});

describe("looking at one tracker's calls again", () => {
  it("fetches only that tracker's calls again", async () => {
    client.trackerCalls.mockResolvedValue(callsOf(tracker()));
    client.trackers.mockResolvedValue(listOf(tracker()));
    const qc = newClient();
    const { result } = renderHook(
      () => ({ list: useTrackerList(), calls: useTrackerCalls(1, query), refresh: useRefreshTrackerCalls(1) }),
      { wrapper: wrapper(qc) },
    );
    await waitFor(() => expect(result.current.calls.data).toBeDefined());
    await waitFor(() => expect(result.current.list.data).toBeDefined());
    const invalidated = vi.spyOn(qc, "invalidateQueries");

    act(() => result.current.refresh());
    await waitFor(() => expect(client.trackerCalls).toHaveBeenCalledTimes(2));
    expect(invalidated).toHaveBeenCalledWith({ queryKey: ["tracker-calls", "u1", 1] });
    expect(client.trackers).toHaveBeenCalledTimes(1);
  });
});
