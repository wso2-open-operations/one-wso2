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


// What the Echo backend's Smart Trackers routes return. Only
// what the screens read is declared.

import type { EchoCall } from "../echoCalls/types";

export type TrackerType = "COMPETITOR" | "TOPIC" | "PRODUCT" | "OBJECTION";

/** Who sees a tracker: only the person who made it (PRIVATE), or everyone (SHARED). */
export type TrackerScope = "PRIVATE" | "SHARED";

/** One tracker: a named list of keywords looked for in call transcripts. */
export interface Tracker {
  id: number;
  name: string;
  type: TrackerType;
  active: boolean;
  keywords: string[];
  /** Phrases that cancel a match inside them, such as "Hong Kong" for Kong. */
  exclusions: string[];
  /** Who sees it. */
  scope: TrackerScope;
  /** Whether the signed-in user created it. */
  mine: boolean;
  /**
   * Whether the signed-in user may change or delete it: the owner of a private tracker, the
   * creator or a tracker admin of a shared one.
   */
  canEdit: boolean;
  /**
   * True while the tracker's matches do not yet reflect its current keywords and exclusions: the
   * backend checks a new or edited tracker against past calls shortly after it is saved, and its
   * matches may be missing or out of date until then.
   */
  scanPending: boolean;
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

/** GET /trackers: every tracker, the ones switched off too, and whether the caller may change them. */
export interface TrackerList {
  trackers: Tracker[];
  /** Whether the caller is a tracker admin: may make, change, switch off and delete trackers. */
  canManage: boolean;
  /** Whether the caller may make a tracker shared; anyone may make a private one. */
  canShare: boolean;
  /** How many private trackers one person may have. */
  privateLimit: number;
}

/** What a new tracker is made from. */
export interface NewTracker {
  name: string;
  type: TrackerType;
  keywords: string[];
  exclusions?: string[];
  scope: TrackerScope;
}

/** What changes of a tracker; a field left out is kept, and a list replaces the whole list. */
export interface TrackerChange {
  name?: string;
  type?: TrackerType;
  keywords?: string[];
  exclusions?: string[];
  /** Only sent when visibility changes. */
  scope?: TrackerScope;
  active?: boolean;
}

/** One call of a tracker's page: the call as the calls list has it, with the tracker's mentions. */
export interface TrackerCall extends EchoCall {
  mentionCount: number;
  /** The first few; the call's own Trackers tab has them all. */
  mentions: TrackerMention[];
}

/** GET /trackers/{id}/calls */
export interface TrackerCalls {
  tracker: Tracker;
  count: number;
  /** The date of the oldest call whose transcript has been checked for the tracker; null when not known. */
  coveredSince: string | null;
  calls: TrackerCall[];
}
