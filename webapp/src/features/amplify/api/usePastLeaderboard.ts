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
import { amplifyServiceUrls } from "@config/apiConfig";
import { foldIdentityError } from "@hooks/useAsgardeoSub";
import { amplifyRetry } from "../util/amplifyError";
import { amplifyKey, useAmplifyQueryBasis } from "./useAmplifyData";
import type { PastLeaderboard } from "./amplifyTypes";

/**
 * A closed month's final company board (`YYYY-MM`), CAN_ADMIN only. A closed month never changes, so the answer
 * is kept for the session once loaded. Asks nothing until a month is picked.
 */
export function usePastLeaderboard(month: string | undefined) {
  const { getAccessToken, subState, retryIdentity, userSub, ready } = useAmplifyQueryBasis();
  const query = useQuery<PastLeaderboard>({
    queryKey: amplifyKey("past-leaderboard", userSub, month ?? ""),
    enabled: ready && Boolean(month),
    queryFn: async () => authedGet<PastLeaderboard>(amplifyServiceUrls.leaderboardMonth(month ?? ""), await getAccessToken()),
    staleTime: Infinity,
    retry: amplifyRetry,
  });
  return foldIdentityError(query, subState, retryIdentity);
}
