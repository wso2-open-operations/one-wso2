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

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { authedGet } from "@api/http";
import { rewardsServiceUrls } from "@config/apiConfig";
import { foldIdentityError } from "@hooks/useAsgardeoSub";
import { rewardsRetry } from "../util/rewardsError";
import { useRewardsBasis } from "./rewardsBasis";
import type { RewardsCatalog } from "./rewardsTypes";

/** The catalog changes only by seed, and the backend lets the browser keep it five minutes. */
const CATALOG_STALE_MS = 5 * 60_000;

/**
 * The launch date, the claim window and every activity (GET /catalog). It needs no HR check, so HR can be down.
 * A failed identity lookup shows as this query's error, and its refetch retries the lookup, so a page waiting on
 * the catalog never sits on a disabled query.
 */
export function useCatalog(): UseQueryResult<RewardsCatalog, Error> {
  const { getToken, ready, key, subState, retryIdentity } = useRewardsBasis();
  const query = useQuery<RewardsCatalog, Error>({
    queryKey: key("catalog"),
    queryFn: async () => authedGet<RewardsCatalog>(rewardsServiceUrls.catalog, await getToken()),
    enabled: ready,
    staleTime: CATALOG_STALE_MS,
    retry: rewardsRetry,
  });
  return foldIdentityError(query, subState, retryIdentity);
}
