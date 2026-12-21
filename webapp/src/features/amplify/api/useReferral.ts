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

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { authedGet, authedPut } from "@api/http";
import { useAccessToken } from "@hooks/useAccessToken";
import { foldIdentityError } from "@hooks/useAsgardeoSub";
import { amplifyServiceUrls } from "@config/apiConfig";
import { amplifyRetry } from "../util/amplifyError";
import { isAmplifyReferralEnabled } from "../util/phase3";
import { COLLEAGUE_SEARCH_MAX_LENGTH, COLLEAGUE_SEARCH_MIN_LENGTH } from "../util/referral";
import type { ReferralAnswer, ReferralChannel, ReferralColleague } from "./amplifyTypes";
import { amplifyKey, useAmplifyQueryBasis } from "./useAmplifyData";

const REFERRAL = "referral";

/**
 * How the caller heard about Amplify (GET /me/referral, #2576). Off without the `amplifyReferral` (or
 * `amplifyPhase3`) flag, so the question never shows in a deployment that hasn't released it.
 */
export function useReferralAnswer() {
  const { getAccessToken, subState, retryIdentity, userSub, ready } = useAmplifyQueryBasis();
  const query = useQuery<ReferralAnswer>({
    queryKey: amplifyKey(REFERRAL, userSub),
    enabled: ready && isAmplifyReferralEnabled(),
    queryFn: async () => authedGet<ReferralAnswer>(amplifyServiceUrls.referral, await getAccessToken()),
    staleTime: 5 * 60 * 1000,
    retry: amplifyRetry,
  });
  return foldIdentityError(query, subState, retryIdentity);
}

export interface ReferralBody {
  channel: ReferralChannel;
  referrerId?: string;
  otherText?: string;
}

/** PUT /me/referral. The first answer stands; the reply replaces the cached answer either way. */
export function useSaveReferral() {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  const { userSub: sub } = useAmplifyQueryBasis();
  return useMutation<ReferralAnswer | null, Error, ReferralBody>({
    mutationFn: async (body) => authedPut<ReferralAnswer>(amplifyServiceUrls.referral, await getAccessToken(), body),
    onSuccess: (saved) => {
      if (saved) qc.setQueryData(amplifyKey(REFERRAL, sub), saved);
    },
    // Start the refetch without returning it, so the caller's onError (a failed skip closing) doesn't wait for it.
    onError: () => {
      void qc.invalidateQueries({ queryKey: amplifyKey(REFERRAL, sub) });
    },
  });
}

/** Colleagues whose name contains `query` (GET /referral/colleagues?q=); off outside 2 to 50 characters. */
export function useReferralColleagues(query: string) {
  const { getAccessToken, subState, retryIdentity, userSub, ready } = useAmplifyQueryBasis();
  const q = query.trim();
  const result = useQuery<ReferralColleague[]>({
    queryKey: amplifyKey("referral-colleagues", userSub, q),
    enabled: ready && q.length >= COLLEAGUE_SEARCH_MIN_LENGTH && q.length <= COLLEAGUE_SEARCH_MAX_LENGTH,
    queryFn: async () => {
      const url = `${amplifyServiceUrls.referralColleagues}?q=${encodeURIComponent(q)}`;
      const body = await authedGet<{ items: ReferralColleague[] }>(url, await getAccessToken());
      return body?.items ?? [];
    },
    staleTime: 30 * 1000,
    retry: amplifyRetry,
  });
  return foldIdentityError(result, subState, retryIdentity);
}
