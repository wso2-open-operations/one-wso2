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
import { isPreviewEnabled } from "@config/previewFeatures";
import { salesRetry } from "../../util/salesError";
import type { CallTrackers, NewTracker, Tracker, TrackerCalls, TrackerChange, TrackerList } from "../types";
import { httpTrackersClient, type TrackerCallsQuery, type TrackersClient } from "./trackersClient";

/** Whether Smart Trackers is on: the flag is set and the Echo backend is connected. */
export function areTrackersOn(): boolean {
  return isPreviewEnabled("smartTrackers") && isEchoBackendConfigured();
}

function useTrackersBasis() {
  const { isSignedIn } = useAsgardeo();
  const getAccessToken = useAccessToken();
  const { state: subState, retry: retryIdentity } = useAsgardeoSub();
  const userSub = subState.status === "ready" ? subState.sub : undefined;
  const client: TrackersClient = useMemo(() => httpTrackersClient(getAccessToken), [getAccessToken]);
  const ready = areTrackersOn() && isSignedIn && Boolean(userSub);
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
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === trackerId ? previous : undefined,
    retry: salesRetry,
  });
  return foldIdentityError(result, subState, retryIdentity);
}

/**
 * Make, change and delete trackers. Each one makes every tracker read stale: a keyword change
 * rescans past calls on the backend, so the results are looked at again, not kept.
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
