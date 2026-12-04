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
import type { RewardsLimit } from "./rewardsTypes";

/** The years the backend answers for; a year outside them is a 400. */
const FIRST_YEAR = 2000;
const LAST_YEAR = 2100;

/**
 * The caller's yearly slots, one row per activity that has a limit (GET /users/me/limits?year=). The year is the
 * one of the claim's date, so changing the date across New Year asks for the new year. A limit must be live on
 * the form, so every mount asks again. A year the backend would refuse (a date typed as year 0002, say) asks
 * nothing.
 *
 * @param year - The calendar year of the date completed
 */
export function useLimits(year: number): UseQueryResult<readonly RewardsLimit[], Error> {
  const { getToken, ready, key, subState, retryIdentity } = useRewardsBasis();
  const inRange = Number.isInteger(year) && year >= FIRST_YEAR && year <= LAST_YEAR;
  const query = useQuery<readonly RewardsLimit[], Error>({
    queryKey: key("limits", year),
    queryFn: async () => authedGet<RewardsLimit[]>(`${rewardsServiceUrls.limits}?year=${year}`, await getToken()),
    enabled: ready && inRange,
    staleTime: 0,
    refetchOnMount: "always",
    retry: rewardsRetry,
  });
  return foldIdentityError(query, subState, retryIdentity);
}
