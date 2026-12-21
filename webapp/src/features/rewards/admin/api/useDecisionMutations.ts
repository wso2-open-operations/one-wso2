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
import { authedPost } from "@api/http";
import { rewardsServiceUrls } from "@config/apiConfig";
import { useRewardsBasis, type RewardsKey } from "@features/rewards/api/rewardsBasis";
import type { RewardsApprovalClaim, RewardsApproveBody, RewardsRejectBody } from "@features/rewards/api/rewardsTypes";
import { isLostAnswer, isStaleDecision, tokenBeforeSend } from "../util/decisionRules";
import { approvalListKeys } from "./useApprovals";

/** `useRewardsBasis().key`: the cache key for a part of the signed-in person's Rewards data. */
type KeyOf = (...parts: readonly unknown[]) => RewardsKey;

/** What an approval moves besides the claim: People Operations' payments, and the treasury wallet's balance. */
const payoutKeys = (key: KeyOf): RewardsKey[] => [key("admin", "payments"), key("admin", "treasury")];

interface DecisionOptions {
  /** The keys a decision moves besides the claim and the three lists: marked stale, never waited for. */
  readonly alsoRefresh?: (key: KeyOf) => readonly RewardsKey[];
  /**
   * Whether a failure may have been stored without an answer (see `isLostAnswer`). Such a failure is handled like a
   * refusal that means the claim changed, and `alsoRefresh` is marked stale too, as what it moves may have moved.
   * Default: none is, as a rejection has nothing but the claim to move.
   */
  readonly isUnclear?: (err: unknown) => boolean;
}

/**
 * What approving and rejecting a claim share: POST the body to `url`, and keep the drawer, the lists and the cache
 * telling the truth about the claim.
 *
 * On success the answer, which is the whole claim with its decision and signed file URLs, seeds the claim's detail
 * (`setQueryData`, after cancelling any detail request still in flight: a decision can run long enough for a read
 * of the claim as it was to be on its way, and its late answer would bring the decision's buttons back), so the
 * drawer shows the decision at once and nothing asks for it again; then the three lists, and what `alsoRefresh`
 * names, are marked stale and refetch behind it, without being waited for, because a decision moves a claim out of
 * My Approvals and All Waiting and into Decided by Me. (An answer with no claim in it cannot seed anything, so then
 * the detail is invalidated too and the mutation waits for its refetch.)
 *
 * A refusal that means the claim is not what the drawer shows (409 `already_decided`, `claim_withdrawn`,
 * `state_conflict` or `claimant_left`, or a 404: it is no longer the reader's) has nothing to put in its place, and nor has a failure
 * `isUnclear` calls possibly stored: the detail and the lists are marked stale, and the mutation settles once the
 * claim's own refetch has, so the drawer never shows a stale button after the dialog has closed. Any other failure,
 * including a refused reason and a failure to get the access token (nothing was sent, see `tokenBeforeSend`),
 * changes nothing.
 */
function useDecision<TBody>(
  claimNo: string,
  url: string,
  { alsoRefresh, isUnclear = () => false }: DecisionOptions = {},
): UseMutationResult<RewardsApprovalClaim | null, Error, TBody> {
  const { getToken, key } = useRewardsBasis();
  const client = useQueryClient();
  const refreshLists = (): void => {
    for (const queryKey of approvalListKeys(key)) void client.invalidateQueries({ queryKey });
  };
  const refreshMore = (): void => {
    for (const queryKey of alsoRefresh?.(key) ?? []) void client.invalidateQueries({ queryKey });
  };
  const claimKey = key("approvals", "claim", claimNo);
  const refreshClaim = (): Promise<void> => client.invalidateQueries({ queryKey: claimKey });
  return useMutation<RewardsApprovalClaim | null, Error, TBody>({
    // Never paused for a lost connection: the dialog cannot be closed while a decision is pending, so a paused one
    // would hold it on "Approving…" or "Rejecting…" until the connection came back. Offline, it fails, and the
    // dialog says so.
    networkMode: "always",
    mutationFn: async (body) => authedPost<RewardsApprovalClaim>(url, await tokenBeforeSend(getToken), body),
    onSuccess: async (claim) => {
      refreshLists();
      refreshMore();
      if (!claim?.claimNo) return refreshClaim();
      await client.cancelQueries({ queryKey: claimKey });
      client.setQueryData(claimKey, claim);
    },
    onError: (err) => {
      const unclear = isUnclear(err);
      if (!unclear && !isStaleDecision(err)) return;
      refreshLists();
      if (unclear) refreshMore();
      return refreshClaim();
    },
  });
}

/**
 * Reject a waiting claim (POST /approvals/claims/{claimNo}/rejection) with the version the approver opened and the
 * reason the employee will see. It never retries by itself: the person decides again, on what they now see. What
 * happens to the claim, the lists and the cache is {@link useDecision}'s; a rejection moves nothing else.
 *
 * @param claimNo - The claim to reject, such as "RW-0012"
 */
export function useRejectClaim(
  claimNo: string,
): UseMutationResult<RewardsApprovalClaim | null, Error, RewardsRejectBody> {
  return useDecision<RewardsRejectBody>(claimNo, rewardsServiceUrls.approvalRejection(claimNo));
}

/**
 * Approve a waiting claim (POST /approvals/claims/{claimNo}/approval) with the version the approver opened. The
 * backend approves and answers at once, with the claim APPROVED and its payment PENDING; its retry job pays it
 * within a minute, so the claim reads PAID only a little later (the drawer asks for it again for that). It is given
 * no timeout of its own, so only the browser's and the gateway's limits apply. It never retries by itself: a second
 * approval of a claim already approved is refused (409 `already_decided`), so a person who tries again is told what
 * became of the first.
 *
 * What happens to the claim, the lists and the cache is {@link useDecision}'s, and an approval also marks the
 * payments and the treasury stale, on success and on an approval that may have been stored without an answer (see
 * `isLostAnswer`), as the claim's new payment is in them.
 *
 * @param claimNo - The claim to approve, such as "RW-0012"
 */
export function useApproveClaim(
  claimNo: string,
): UseMutationResult<RewardsApprovalClaim | null, Error, RewardsApproveBody> {
  return useDecision<RewardsApproveBody>(claimNo, rewardsServiceUrls.approvalApproval(claimNo), {
    alsoRefresh: payoutKeys,
    isUnclear: isLostAnswer,
  });
}
