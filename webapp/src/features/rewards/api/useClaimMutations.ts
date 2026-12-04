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

import { useMutation, useQueryClient, type UseMutationResult } from "@tanstack/react-query";
import { HttpError, authedPost } from "@api/http";
import { rewardsServiceUrls } from "@config/apiConfig";
import { errorCodeOf } from "../util/rewardsError";
import { useRewardsBasis } from "./rewardsBasis";
import type { RewardsClaim, RewardsCreateClaim } from "./rewardsTypes";

const NO_CLAIM = "We didn't get a clear answer from Rewards. Retry sends the same claim, never a second one.";

/**
 * Send a claim (POST /claims). A 201 and a 200 (a repeat of the first send, found by its `clientRequestId`) are
 * both a sent claim. It never retries by itself: the page decides, and keeps the same id when it does.
 *
 * On success it marks the claim's detail, the claims lists and every year of limits stale, so the next screen
 * asks again. The answer is NOT copied into the detail cache: its files carry `url: null`, and the claim drawer
 * needs signed URLs, which only GET /claims/{claimNo} gives. It does not wait for the refetches: the page moves
 * on to the list, which asks for itself.
 */
export function useSubmitClaim(): UseMutationResult<RewardsClaim, Error, RewardsCreateClaim> {
  const { getToken, key } = useRewardsBasis();
  const client = useQueryClient();
  return useMutation<RewardsClaim, Error, RewardsCreateClaim>({
    mutationFn: async (body) => {
      const claim = await authedPost<RewardsClaim>(rewardsServiceUrls.claims, await getToken(), body);
      // The same send again returns the claim, so a retry is safe where the answer was lost or empty.
      if (!claim?.claimNo) throw new Error(NO_CLAIM);
      return claim;
    },
    onSuccess: (claim) => {
      void client.invalidateQueries({ queryKey: key("claim", claim.claimNo) });
      void client.invalidateQueries({ queryKey: key("claims") });
      void client.invalidateQueries({ queryKey: key("limits") });
    },
  });
}

/** True for the withdrawal's 409 `state_conflict`: the claim is no longer waiting, so it was decided first. */
export function isStateConflict(err: unknown): boolean {
  return err instanceof HttpError && err.status === 409 && errorCodeOf(err) === "state_conflict";
}

/**
 * Withdraw a waiting claim (POST /claims/{claimNo}/withdrawal). It never retries by itself.
 *
 * On success the answer, which is the whole claim with signed file URLs, seeds the claim's detail
 * (`setQueryData`), so the drawer shows the withdrawn claim at once and nothing asks for it again; then the claims
 * lists and every year of limits are marked stale and refetch behind it, without being waited for. The claim's
 * own detail is not invalidated. (An answer with no claim in it cannot seed anything, so then the detail is
 * invalidated too and the mutation waits for its refetch.)
 *
 * A 409 `state_conflict` (the claim was decided first) means the claim is not what the drawer shows, and nothing
 * was answered to put in its place: the detail, the lists and the limits are all marked stale, and the mutation
 * settles once the claim's own refetch has, so the drawer never shows a stale Withdraw button after the dialog
 * has closed. Any other failure changes nothing.
 *
 * @param claimNo - The claim to withdraw, such as "RW-0012"
 */
export function useWithdrawClaim(claimNo: string): UseMutationResult<RewardsClaim | null, Error, void> {
  const { getToken, key } = useRewardsBasis();
  const client = useQueryClient();
  const refreshLists = (): void => {
    void client.invalidateQueries({ queryKey: key("claims") });
    void client.invalidateQueries({ queryKey: key("limits") });
  };
  const refreshClaim = (): Promise<void> => client.invalidateQueries({ queryKey: key("claim", claimNo) });
  return useMutation<RewardsClaim | null, Error, void>({
    mutationFn: async () => authedPost<RewardsClaim>(rewardsServiceUrls.claimWithdrawal(claimNo), await getToken(), {}),
    onSuccess: (claim) => {
      refreshLists();
      if (!claim?.claimNo) return refreshClaim();
      client.setQueryData(key("claim", claimNo), claim);
    },
    onError: (err) => {
      if (!isStateConflict(err)) return;
      refreshLists();
      return refreshClaim();
    },
  });
}
