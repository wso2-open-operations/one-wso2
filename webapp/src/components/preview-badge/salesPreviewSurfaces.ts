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

import type { RailBadge, RailBadgeMap } from "@components/side-rail/railBadge";
import { isShownAsPreview } from "@config/previewFeatures";
import type { SalesPreviewFeature, SalesPreviewMembership } from "@config/salesPreview";
import { CADO2_GROUP_ID } from "@constants/cado2Apps";
import { SALES_FLIGHT_DECK_GROUP_ID, SALES_OVERVIEW_ITEM_ID, SALES_TRACKERS_ITEM_ID } from "@constants/salesRailIds";
import { FLIGHT_DECK_ADMIN_GROUP_ID } from "@features/sales/flight-deck/admin/adminPaths";
import type { DealTab, MeetingTab } from "@features/sales/util/salesPaths";
import { useSalesPreviewMembership } from "@hooks/usePreviewEnabled";
import { PREVIEW_BADGE } from "./salesPreviewBadge";

/** Where a Sales preview feature shows in the rail and in tab bars. */
export interface SalesPreviewSurfaces {
  /**
   * Rail rows and groups that exist only while the feature is on. A group that is wholly the
   * feature is listed by its own id, not its rows', so its header carries the badge.
   */
  railIds: readonly string[];
  /** Tabs, by id, that exist only while the feature is on. */
  tabIds: readonly string[];
}

/**
 * Every Sales preview feature's rail rows and tabs. The Sales rail drops these for anyone the
 * feature is off for (perspectives.test.ts checks the two agree), and the Preview badge marks
 * them for a member of the preview group.
 */
export const SALES_PREVIEW_SURFACES: Readonly<Record<SalesPreviewFeature, SalesPreviewSurfaces>> = {
  quickquote: { railIds: [CADO2_GROUP_ID], tabIds: [] },
  flightDeck: { railIds: [SALES_FLIGHT_DECK_GROUP_ID, FLIGHT_DECK_ADMIN_GROUP_ID], tabIds: [] },
  salesDashboard: { railIds: [SALES_OVERVIEW_ITEM_ID], tabIds: [] },
  salesJourney: { railIds: [], tabIds: [] },
  aiSalesJourney: { railIds: [], tabIds: [] },
  echoNextSteps: { railIds: [], tabIds: ["next-steps" satisfies DealTab] },
  smartTrackers: { railIds: [SALES_TRACKERS_ITEM_ID], tabIds: ["trackers" satisfies MeetingTab] },
};

/**
 * The Preview badge for each rail row and tab of the Sales features a person sees only as a
 * member of the preview group.
 *
 * @param membership - The person's Sales preview membership, or null while it is unknown.
 */
export function salesPreviewRailBadges(membership: SalesPreviewMembership | null): RailBadgeMap {
  const badges: Record<string, RailBadge> = {};
  for (const [feature, surfaces] of Object.entries(SALES_PREVIEW_SURFACES)) {
    if (!isShownAsPreview(feature as SalesPreviewFeature, membership)) continue;
    for (const id of [...surfaces.railIds, ...surfaces.tabIds]) badges[id] = PREVIEW_BADGE;
  }
  return badges;
}

/**
 * {@link salesPreviewRailBadges} as a rail badge source, following the person's membership.
 *
 * @param enabled - Whether Sales is the active perspective. Off reports no badges.
 */
export function useSalesPreviewRailBadges(enabled: boolean): RailBadgeMap {
  const membership = useSalesPreviewMembership();
  return enabled ? salesPreviewRailBadges(membership) : {};
}
