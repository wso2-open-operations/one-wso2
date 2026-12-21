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


// The Smart Trackers routes behind one interface, as the Echo calls client is: the backend over
// HTTP here, and a stand-in the tests can swap in.

import { authedDelete, authedGet, authedPatch, authedPost } from "@api/http";
import { echoServiceUrls } from "@config/apiConfig";
import type { CallTrackers, NewTracker, Tracker, TrackerCalls, TrackerChange, TrackerList } from "../types";

export interface TrackerCallsQuery {
  page: number;
  pageSize: number;
  owners: string[];
  regions: string[];
}

export interface TrackersClient {
  /** The trackers that came up in one call, with each mention. */
  callTrackers(meetingId: number): Promise<CallTrackers>;
  trackers(): Promise<TrackerList>;
  create(tracker: NewTracker): Promise<Tracker>;
  update(trackerId: number, change: TrackerChange): Promise<Tracker>;
  remove(trackerId: number): Promise<void>;
  /** The past calls one tracker's keywords came up in. */
  trackerCalls(trackerId: number, query: TrackerCallsQuery): Promise<TrackerCalls>;
  /** Records that the user opened or copied a Flight Deck item from the tracker's tab. Usage counting only. */
  opened(trackerId: number): Promise<void>;
}

/** A tracker as the backend sent it; an older backend leaves `scanPending` out, which means not pending. */
export function normaliseTracker(tracker: Tracker): Tracker {
  return { ...tracker, scanPending: tracker.scanPending === true };
}

function required<T>(body: T | null, what: string): T {
  if (body === null) throw new Error(`The server sent no ${what}.`);
  return body;
}

export function httpTrackersClient(getAccessToken: () => Promise<string>): TrackersClient {
  return {
    callTrackers: async (meetingId) => {
      const body = await authedGet<Partial<CallTrackers>>(
        echoServiceUrls.callTrackers(meetingId),
        await getAccessToken(),
      );
      const trackers = (body.trackers ?? []).map((entry) => ({ ...entry, tracker: normaliseTracker(entry.tracker) }));
      return { meetingId: body.meetingId ?? meetingId, trackers };
    },
    trackers: async () => {
      const body = await authedGet<Partial<TrackerList>>(echoServiceUrls.trackers, await getAccessToken());
      return {
        trackers: (body.trackers ?? []).map(normaliseTracker),
        canManage: body.canManage ?? false,
        canShare: body.canShare ?? false,
        privateLimit: body.privateLimit ?? 0,
      };
    },
    create: async (tracker) =>
      normaliseTracker(
        required(await authedPost<Tracker>(echoServiceUrls.trackers, await getAccessToken(), tracker), "tracker"),
      ),
    update: async (trackerId, change) =>
      normaliseTracker(
        required(
          await authedPatch<Tracker>(echoServiceUrls.tracker(trackerId), await getAccessToken(), change),
          "tracker",
        ),
      ),
    remove: async (trackerId) => authedDelete(echoServiceUrls.tracker(trackerId), await getAccessToken()),
    trackerCalls: async (trackerId, query) => {
      const body = await authedGet<TrackerCalls>(
        echoServiceUrls.trackerCalls(trackerId, query),
        await getAccessToken(),
      );
      return {
        ...body,
        tracker: normaliseTracker(body.tracker),
        coveredSince: body.coveredSince ?? null,
        calls: body.calls ?? [],
      };
    },
    opened: async (trackerId) => {
      await authedPost<unknown>(echoServiceUrls.trackerOpened(trackerId), await getAccessToken(), undefined);
    },
  };
}
