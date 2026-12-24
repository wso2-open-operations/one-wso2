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



// Who sees a tracker, and what that means for the lists and the private limit. The backend
// decides; these only tell the person early.

import type { Tracker, TrackerScope } from "../types";

/** The Trackers page's list filter. */
export type ScopeFilter = "ALL" | "SHARED" | "MINE";

export const SCOPE_FILTERS: readonly { value: ScopeFilter; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "SHARED", label: "Shared" },
  { value: "MINE", label: "Mine (private)" },
];

export const SCOPE_LABEL: Record<TrackerScope, string> = { PRIVATE: "Private", SHARED: "Shared" };

/** Mine is the private trackers the caller made; the shared ones the caller made are under Shared. */
export function filterByScope(trackers: readonly Tracker[], filter: ScopeFilter): Tracker[] {
  switch (filter) {
    case "SHARED":
      return trackers.filter((t) => t.scope === "SHARED");
    case "MINE":
      return trackers.filter((t) => t.scope === "PRIVATE" && t.mine);
    default:
      return [...trackers];
  }
}

/** How many private trackers the caller has made. */
export function privateUsed(trackers: readonly Tracker[]): number {
  return trackers.filter((t) => t.scope === "PRIVATE" && t.mine).length;
}

/**
 * What stops a tracker from being saved with the chosen visibility; null when nothing does. A
 * tracker that is already private takes no further place, so changing it is never held.
 */
export function visibilityError(opts: {
  chosen: TrackerScope;
  current: TrackerScope | undefined;
  canShare: boolean;
  used: number;
  limit: number;
}): string | null {
  const { chosen, current, canShare, used, limit } = opts;
  if (chosen === "SHARED" && current !== "SHARED" && !canShare) return "Your account cannot share trackers.";
  if (chosen === "PRIVATE" && current !== "PRIVATE" && used >= limit) {
    return `You already have ${used} of ${limit} private trackers. Delete one, or share one, to make another.`;
  }
  return null;
}
