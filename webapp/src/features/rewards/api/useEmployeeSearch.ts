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

import { keepPreviousData, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { authedGet } from "@api/http";
import { rewardsServiceUrls } from "@config/apiConfig";
import { foldIdentityError } from "@hooks/useAsgardeoSub";
import { useDebouncedValue } from "@hooks/useDebouncedValue";
import { rewardsRetry } from "../util/rewardsError";
import { useRewardsBasis } from "./rewardsBasis";
import type { RewardsEmployee } from "./rewardsTypes";

/** The backend refuses a query shorter than this, after trimming. */
export const EMPLOYEE_SEARCH_MIN_LENGTH = 3;
const DEBOUNCE_MS = 300;
/** The directory changes daily, so an answer is good for the length of a form. */
const STALE_MS = 5 * 60_000;

/**
 * Active employees whose name or email starts with what was typed, for naming an organizer (GET /employees?q=).
 * It waits until typing has paused for 300 ms and until there are three characters, so a burst of typing is one
 * request and nothing shorter is ever sent. The answer is kept by the trimmed query. While a longer query loads
 * the people of the one before stay on show, so a list never flashes empty between terms. Cutting the query
 * short again drops them at once. A failed identity lookup shows as this query's error, as it does for the other
 * Rewards queries.
 *
 * @param q - What is typed in the search box
 */
export function useEmployeeSearch(q: string): UseQueryResult<readonly RewardsEmployee[], Error> {
  const { getToken, ready, key, subState, retryIdentity } = useRewardsBasis();
  const typed = q.trim();
  const settled = useDebouncedValue(typed, DEBOUNCE_MS);
  const long = typed.length >= EMPLOYEE_SEARCH_MIN_LENGTH && settled.length >= EMPLOYEE_SEARCH_MIN_LENGTH;
  const term = long ? settled : "";
  const query = useQuery<readonly RewardsEmployee[], Error>({
    queryKey: key("employees", term),
    queryFn: async () =>
      authedGet<RewardsEmployee[]>(`${rewardsServiceUrls.employees}?q=${encodeURIComponent(term)}`, await getToken()),
    enabled: ready && term !== "",
    placeholderData: term === "" ? undefined : keepPreviousData,
    staleTime: STALE_MS,
    retry: rewardsRetry,
  });
  return foldIdentityError(query, subState, retryIdentity);
}
