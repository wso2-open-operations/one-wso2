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

import { useQuery } from "@tanstack/react-query";
import { authedGet } from "@api/http";
import { httpRetry } from "@api/errors";
import type { VisibilityAnswer } from "@components/side-rail/visibilityFold";
import { flightDeckServiceUrls } from "@config/apiConfig";
import { ROOT } from "../api/flightDeckClient";
import { useFlightDeckBasis } from "../api/useFlightDeckHome";
import { ANALYTICS_VIEWER_PRIVILEGE, FLIGHT_DECK_ADMIN_GROUP_ID, FLIGHT_DECK_ADMIN_ITEM_IDS, FLIGHT_DECK_INSIGHTS_ID, SALES_ADMIN_PRIVILEGE } from "./adminPaths";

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
  const { getAccessToken, userSub, configured, subState, retryIdentity } = useFlightDeckBasis();
  const ask = enabled && configured;
  // Who the person is could not be worked out: that is a failure to show, not more waiting.
  const identityFailed = ask && subState.status === "error";
  const query = useQuery<number[]>({
    queryKey: [ROOT, userSub, "privileges"],
    enabled: ask && Boolean(userSub),
    queryFn: async () => {
      const token = await getAccessToken();
      const list = await authedGet<number[]>(flightDeckServiceUrls.privileges(), token);
      return Array.isArray(list) ? list : [];
    },
    staleTime: 5 * 60 * 1000,
    retry: httpRetry,
  });
  const isAdmin = Boolean(query.data?.includes(SALES_ADMIN_PRIVILEGE));
  const isAnalyticsViewer = Boolean(query.data?.includes(ANALYTICS_VIEWER_PRIVILEGE));
  return {
    isAdmin,
    isAnalyticsViewer,
    canViewInsights: isAdmin || isAnalyticsViewer,
    isResolving: ask && !identityFailed && (query.isPending || Boolean(!userSub)),
    isError: identityFailed || (ask && query.isError),
    retry: () => (identityFailed ? retryIdentity() : void query.refetch()),
  };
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
