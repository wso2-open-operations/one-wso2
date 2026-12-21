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


// Smart Trackers, from the Echo backend (ONE_WSO2_ECHO_BACKEND_URL), behind the `smartTrackers`
// preview flag. Nothing is fetched while either is off.
//
// Keys are scoped to the signed-in subject, as the other Sales hooks are.

import { useCallback, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAsgardeo } from "@asgardeo/react";
import { useAccessToken } from "@hooks/useAccessToken";
import { foldIdentityError, useAsgardeoSub } from "@hooks/useAsgardeoSub";
import { isEchoBackendConfigured } from "@config/apiConfig";
import { usePreviewEnabled } from "@hooks/usePreviewEnabled";
import { salesRetry } from "@features/sales/util/salesError";
import type { CallTrackers, NewTracker, Tracker, TrackerCalls, TrackerChange, TrackerList } from "../types";
import { httpTrackersClient, type TrackerCallsQuery, type TrackersClient } from "./trackersClient";

/** How often to look again while a tracker is still being checked against past calls. */
export const PENDING_REFETCH_MS = 5000;

/** The interval for the list: every 5 seconds while any tracker is pending, off otherwise. */
export function listRefetchInterval(data: TrackerList | undefined): number | false {
  return data?.trackers.some((t) => t.scanPending) ? PENDING_REFETCH_MS : false;
}

/** The interval for one tracker's calls: every 5 seconds while that tracker is pending, off otherwise. */
export function callsRefetchInterval(data: TrackerCalls | undefined): number | false {
  return data?.tracker.scanPending ? PENDING_REFETCH_MS : false;
}

/** How often to look again at a call's trackers while one is still being checked against past calls. */
export const CALL_PENDING_REFETCH_MS = 5000;

/** The interval for a call's trackers: every 5 seconds while any is still being checked, off otherwise. */
export function callTrackersRefetchInterval(data: CallTrackers | undefined): number | false {
  return data?.trackers.some((c) => c.tracker.scanPending) ? CALL_PENDING_REFETCH_MS : false;
}

/**
 * Whether Smart Trackers is on for the signed-in person: the flag is on for them (for everyone,
 * or `"preview"` and they are in the Sales preview group) and the Echo backend is connected.
 * Follows the person's preview membership once it is known.
 */
export function useTrackersOn(): boolean {
  const flagOn = usePreviewEnabled("smartTrackers");
  return flagOn && isEchoBackendConfigured();
}

function useTrackersBasis() {
  const { isSignedIn } = useAsgardeo();
  const getAccessToken = useAccessToken();
  const { state: subState, retry: retryIdentity } = useAsgardeoSub();
  const userSub = subState.status === "ready" ? subState.sub : undefined;
  const client: TrackersClient = useMemo(() => httpTrackersClient(getAccessToken), [getAccessToken]);
  const trackersOn = useTrackersOn();
  const ready = trackersOn && isSignedIn && Boolean(userSub);
  return { client, userSub, ready, subState, retryIdentity };
}

/**
 * The trackers that came up in one call. A minute fresh: mentions of a new transcript or a
 * changed tracker arrive as the backend's scan reaches them, so a reopened tab looks again.
 */
export function useCallTrackers(meetingId: number | null) {
  const { client, userSub, ready, subState, retryIdentity } = useTrackersBasis();
  const result = useQuery<CallTrackers>({
    queryKey: ["call-trackers", userSub, meetingId],
    enabled: ready && meetingId !== null,
    queryFn: () => client.callTrackers(meetingId as number),
    staleTime: 60 * 1000,
    // Looks again only while a tracker is being checked, and not while the page is hidden.
    refetchInterval: (query) => callTrackersRefetchInterval(query.state.data),
    retry: salesRetry,
  });
  return foldIdentityError(result, subState, retryIdentity);
}

/** Every tracker, with whether the caller may change them. */
export function useTrackerList() {
  const { client, userSub, ready, subState, retryIdentity } = useTrackersBasis();
  const result = useQuery<TrackerList>({
    queryKey: ["trackers", userSub],
    enabled: ready,
    queryFn: () => client.trackers(),
    staleTime: 60 * 1000,
    // The shared client turns this off by default; a reopened page should show others' changes.
    refetchOnMount: true,
    // Looks again only while a tracker is being checked, and not while the page is hidden.
    refetchInterval: (query) => listRefetchInterval(query.state.data),
    retry: salesRetry,
  });
  return foldIdentityError(result, subState, retryIdentity);
}

/**
 * The past calls one tracker came up in. The previous page stays while the next loads, as the
 * calls list does, so the list does not collapse on every filter click.
 */
export function useTrackerCalls(trackerId: number | null, query: TrackerCallsQuery) {
  const { client, userSub, ready, subState, retryIdentity } = useTrackersBasis();
  const { page, pageSize, owners, regions } = query;
  const result = useQuery<TrackerCalls>({
    queryKey: ["tracker-calls", userSub, trackerId, page, pageSize, owners, regions],
    enabled: ready && trackerId !== null,
    queryFn: () => client.trackerCalls(trackerId as number, { page, pageSize, owners, regions }),
    staleTime: 30 * 1000,
    refetchOnMount: true,
    refetchInterval: (query) => callsRefetchInterval(query.state.data),
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === trackerId ? previous : undefined,
    retry: salesRetry,
  });
  return foldIdentityError(result, subState, retryIdentity);
}

/**
 * Looks again at one tracker's calls, for when the list says it is being checked but the calls on
 * screen say it is not: nothing else refetches those, as they poll only by their own answer.
 */
export function useRefreshTrackerCalls(trackerId: number): () => void {
  const { userSub } = useTrackersBasis();
  const qc = useQueryClient();
  return useCallback(() => {
    void qc.invalidateQueries({ queryKey: ["tracker-calls", userSub, trackerId] });
  }, [qc, userSub, trackerId]);
}

/**
 * Make, change and delete trackers. Each one makes every tracker read stale: a new or changed
 * tracker is checked against past calls on the backend, so the list and the calls are fetched
 * again as soon as the save returns, which shows the tracker as still checking.
 */
function useTrackerMutations() {
  const { client, userSub } = useTrackersBasis();
  const qc = useQueryClient();
  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["trackers", userSub] }),
      qc.invalidateQueries({ queryKey: ["tracker-calls", userSub] }),
      qc.invalidateQueries({ queryKey: ["call-trackers", userSub] }),
    ]);
  };
  return { client, refresh };
}

export function useCreateTracker() {
  const { client, refresh } = useTrackerMutations();
  return useMutation<Tracker, Error, NewTracker>({ mutationFn: (t) => client.create(t), onSuccess: refresh });
}

export function useUpdateTracker() {
  const { client, refresh } = useTrackerMutations();
  return useMutation<Tracker, Error, { id: number; change: TrackerChange }>({
    mutationFn: ({ id, change }) => client.update(id, change),
    onSuccess: refresh,
  });
}

export function useDeleteTracker() {
  const { client, refresh } = useTrackerMutations();
  return useMutation<void, Error, number>({ mutationFn: (id) => client.remove(id), onSuccess: refresh });
}

/**
 * Reports that the user opened or copied a Flight Deck item from a tracker's tab, so the pilot
 * can count it. Fire and forget: a failure is ignored and never shown.
 */
export function useTrackerOpened(): (trackerId: number) => void {
  const { client, ready } = useTrackersBasis();
  return useCallback(
    (trackerId: number) => {
      if (!ready) return;
      void client.opened(trackerId).catch(() => undefined);
    },
    [client, ready],
  );
}
