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

import {
  useInfiniteQuery,
  useQuery,
  type InfiniteData,
  type UseInfiniteQueryResult,
  type UseQueryResult,
} from "@tanstack/react-query";
import { authedGet } from "@api/http";
import { rewardsServiceUrls } from "@config/apiConfig";
import { foldIdentityError } from "@hooks/useAsgardeoSub";
import { isClaimNumber } from "../util/claimView";
import { rewardsRetry } from "../util/rewardsError";
import { useRewardsBasis, type RewardsKey } from "./rewardsBasis";
import type {
  RewardsClaim,
  RewardsClaimCounts,
  RewardsClaimList,
  RewardsClaimStatus,
  RewardsClaimSummary,
} from "./rewardsTypes";

/** How many claims one request asks for; the backend's own default. */
export const CLAIMS_PAGE_SIZE = 50;

/**
 * Decisions arrive from elsewhere, so a list or a claim is asked again once it is 30 seconds old, and at once when
 * a send or a withdrawal has marked it stale. The app's QueryClient asks nothing again on mount, so both hooks
 * say `refetchOnMount: true` themselves: without it, My claims would show the list as it was before the send.
 */
const CLAIMS_STALE_MS = 30_000;

/** Every claim loaded so far for one state, with the totals the newest page reported. */
export interface RewardsClaimsView {
  /** Newest first, each claim once. */
  readonly items: readonly RewardsClaimSummary[];
  /** The claims in this state (all of them for All), loaded or not. */
  readonly total: number;
  /** The caller's claims per state, whatever state is listed. */
  readonly counts: RewardsClaimCounts;
}

/** The pages as one list. A claim sent between two pages shifts the next offset by one, so repeats are dropped. */
function toView(data: InfiniteData<RewardsClaimList, number>): RewardsClaimsView {
  const newest = data.pages[data.pages.length - 1];
  const items = new Map<string, RewardsClaimSummary>();
  for (const page of data.pages) {
    for (const claim of page.items) if (!items.has(claim.claimNo)) items.set(claim.claimNo, claim);
  }
  return { items: [...items.values()], total: newest.total, counts: newest.counts };
}

/**
 * The caller's claims, newest first, fifty at a time (GET /claims?status=&limit=&offset=). `fetchNextPage` asks for
 * the next fifty at the offset of the claims already loaded; `hasNextPage` says whether any are left. The counts
 * do not depend on the state asked for, so the page keeps showing them while another state loads, but never
 * another person's: what was loaded for a different subject is not kept.
 *
 * @param status - Only the claims in this state; omit for all of them
 */
export function useClaims(status?: RewardsClaimStatus): UseInfiniteQueryResult<RewardsClaimsView, Error> {
  const { getToken, ready, key, sub, subState, retryIdentity } = useRewardsBasis();
  const query = useInfiniteQuery<RewardsClaimList, Error, RewardsClaimsView, RewardsKey, number>({
    queryKey: key("claims", status ?? "all"),
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      params.set("limit", String(CLAIMS_PAGE_SIZE));
      params.set("offset", String(pageParam));
      return authedGet<RewardsClaimList>(`${rewardsServiceUrls.claims}?${params}`, await getToken());
    },
    // The next offset is the number of claims loaded. An empty page ends the list, whatever the total says.
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, page) => n + page.items.length, 0);
      return last.items.length > 0 && loaded < last.total ? loaded : undefined;
    },
    select: toView,
    enabled: ready,
    staleTime: CLAIMS_STALE_MS,
    refetchOnMount: true,
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[1] === sub ? previous : undefined),
    retry: rewardsRetry,
  });
  // The folded result spreads the whole query, so `fetchNextPage` and `hasNextPage` come through it.
  return foldIdentityError(query, subState, retryIdentity) as UseInfiniteQueryResult<RewardsClaimsView, Error>;
}

/**
 * One whole claim (GET /claims/{claimNo}), with its note, files, links and history. Its files carry fresh
 * download URLs, so nothing else's answer stands in for it. Asks nothing for a claim number that does not look
 * like one, so an address typed by hand never reaches the backend.
 *
 * @param claimNo - The claim number, such as "RW-0012"
 */
export function useClaim(claimNo: string | undefined): UseQueryResult<RewardsClaim, Error> {
  const { getToken, ready, key, subState, retryIdentity } = useRewardsBasis();
  const query = useQuery<RewardsClaim, Error>({
    queryKey: key("claim", claimNo),
    queryFn: async () => authedGet<RewardsClaim>(rewardsServiceUrls.claim(String(claimNo)), await getToken()),
    enabled: ready && isClaimNumber(claimNo),
    staleTime: CLAIMS_STALE_MS,
    refetchOnMount: true,
    retry: rewardsRetry,
  });
  return foldIdentityError(query, subState, retryIdentity);
}
