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

import { authedGet, authedPost } from "@api/http";
import { echoServiceUrls } from "@config/apiConfig";
import type { CallTrackers } from "../types";

export interface TrackersClient {
  /** The trackers that came up in one call, with each mention. */
  callTrackers(meetingId: number): Promise<CallTrackers>;
  /** Records that the user opened or copied a Flight Deck item from the tracker's tab. Usage counting only. */
  opened(trackerId: number): Promise<void>;
}

export function httpTrackersClient(getAccessToken: () => Promise<string>): TrackersClient {
  return {
    callTrackers: async (meetingId) => {
      const body = await authedGet<Partial<CallTrackers>>(
        echoServiceUrls.callTrackers(meetingId),
        await getAccessToken(),
      );
      return { meetingId: body.meetingId ?? meetingId, trackers: body.trackers ?? [] };
    },
    opened: async (trackerId) => {
      await authedPost<unknown>(echoServiceUrls.trackerOpened(trackerId), await getAccessToken(), undefined);
    },
  };
}
