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

import type { VisibilityAnswer } from "@components/side-rail/visibilityFold";
import { ANALYTICS_VIEWER_PRIVILEGE, FLIGHT_DECK_ADMIN_GROUP_ID, FLIGHT_DECK_ADMIN_ITEM_IDS, FLIGHT_DECK_INSIGHTS_ID, SALES_ADMIN_PRIVILEGE } from "./adminPaths";
import { useEmployeePrivileges } from "./useEmployeePrivileges";

export interface FlightDeckAdminGate {
  isAdmin: boolean;
  isAnalyticsViewer: boolean;
  canViewInsights: boolean;
  isResolving: boolean;
  isError: boolean;
  retry: () => void;
}

/** `enabled` so the question is only asked while Sales is open; with no answer the admin screens are never shown. */
export function useFlightDeckAdminGate(enabled: boolean): FlightDeckAdminGate {
  const { privileges, isResolving, isError, retry } = useEmployeePrivileges(enabled);
  const isAdmin = Boolean(privileges?.includes(SALES_ADMIN_PRIVILEGE));
  const isAnalyticsViewer = Boolean(privileges?.includes(ANALYTICS_VIEWER_PRIVILEGE));
  return { isAdmin, isAnalyticsViewer, canViewInsights: isAdmin || isAnalyticsViewer, isResolving, isError, retry };
}

export function flightDeckAdminVisibility(gate: FlightDeckAdminGate): VisibilityAnswer {
  return {
    canSee: (id) => {
      if (!FLIGHT_DECK_ADMIN_ITEM_IDS.has(id) || gate.isResolving) return false;
      return id === FLIGHT_DECK_ADMIN_GROUP_ID || id === FLIGHT_DECK_INSIGHTS_ID ? gate.canViewInsights : gate.isAdmin;
    },
    resolving: gate.isResolving,
    retry: gate.retry,
  };
}
