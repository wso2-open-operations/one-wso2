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


// What the Echo backend's Smart Trackers routes return (GET /calls/{meetingId}/trackers). Only
// what the screens read is declared.

export type TrackerType = "COMPETITOR" | "TOPIC" | "PRODUCT" | "OBJECTION";

/** One tracker: a named list of keywords looked for in call transcripts. */
export interface Tracker {
  id: number;
  name: string;
  type: TrackerType;
  active: boolean;
  keywords: string[];
  /** Phrases that cancel a match inside them, such as "Hong Kong" for Kong. */
  exclusions: string[];
  /** Whether the signed-in user may change or delete it (a tracker admin). */
  canEdit: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Who said a line, as the backend worked it out from the speaker's name; UNKNOWN is common. */
export type MentionRole = "CUSTOMER" | "WSO2" | "UNKNOWN";

/** One transcript line that holds keywords of a tracker. */
export interface TrackerMention {
  transcriptName: string;
  /** The line's number in its transcript, from 1. */
  line: number;
  speaker: string;
  authorRole: MentionRole;
  text: string;
  /** Seconds into the call, as the MEDDPICC quotes count them. */
  offsetSeconds: number;
  /** The tracker's keywords the line holds, spelled as the tracker lists them. */
  keywords: string[];
}

export interface KeywordCount {
  keyword: string;
  count: number;
}

/** One tracker's mentions in one call. */
export interface CallTracker {
  tracker: Tracker;
  /** Lines that hold any of its keywords. */
  count: number;
  keywords: KeywordCount[];
  mentions: TrackerMention[];
}

/** GET /calls/{meetingId}/trackers: the trackers that came up in the call; none when none did. */
export interface CallTrackers {
  meetingId: number;
  trackers: CallTracker[];
}
