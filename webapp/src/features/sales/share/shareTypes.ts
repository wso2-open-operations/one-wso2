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

// echo-backend's "Share externally" routes (GET/POST /meetings/{id}/shares,
// DELETE /meetings/{id}/shares/{shareId}): public links that let a customer
// watch a recorded call until the link expires.

import type { MeetingPart } from "../api/salesTypes";
import type { ExpiryHours } from "./shareExpiry";

/** One public link to the call. */
export interface ShareLink {
  id: number;
  /** The link to send the customer. */
  url: string;
  /** The recording parts it covers (recording part IDs). */
  recordingIds: number[];
  includeTranscript: boolean;
  includeSmartNotes: boolean;
  /** RFC 3339 UTC. */
  expiresAt: string;
  createdBy: string;
  createdAt: string;
}

/** GET /meetings/{id}/shares: what can be shared, and the live links. */
export interface CallShares {
  recordings: MeetingPart[];
  hasTranscript: boolean;
  hasSmartNotes: boolean;
  links: ShareLink[];
}

/** POST /meetings/{id}/shares. No recordings named means all of them. */
export interface NewShareLink {
  recordingIds: number[];
  includeTranscript: boolean;
  includeSmartNotes: boolean;
  /** 24, 36 or 48: echo-backend sets the expiry from its own clock. */
  expiresInHours: ExpiryHours;
}
