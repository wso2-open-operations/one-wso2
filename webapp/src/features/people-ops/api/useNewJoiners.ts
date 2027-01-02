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

// Everyone whose latest ATS offer is accepted and whose start date falls in a
// range — the New Joiners page. The People App backend reads them from the ATS
// database, filters the dates, and serves them to admins and the recruitment
// team; anyone else gets a 403, which is not retried. With mine, only the new
// joiners whose onboarding email template names the caller as recruiter. With no usable range (a date half typed, or "to"
// before "from") nothing is requested.
//
// And one new joiner on their own, whatever their start date, for a link to
// their documents that the loaded list hasn't got.

import { useQuery } from "@tanstack/react-query";
import { useAsgardeo } from "@asgardeo/react";
import { authedGet } from "@api/http";
import { httpRetry } from "@api/errors";
import { useAccessToken } from "@hooks/useAccessToken";
import { foldIdentityError, useAsgardeoSub } from "@hooks/useAsgardeoSub";
import { peopleBackendUrl, peopleServiceUrls } from "@config/apiConfig";
import { newJoinersQueryString, type StartRange } from "../onboarding/newJoiners";
import type { NewJoiner } from "./peopleOpsTypes";

export const NEW_JOINERS_KEY = ["people-ops", "new-joiners"] as const;

export function useNewJoiners(range: StartRange | null, mine: boolean) {
  const { isSignedIn } = useAsgardeo();
  const getAccessToken = useAccessToken();
  const { state: subState, retry: retryIdentity } = useAsgardeoSub();
  const userSub = subState.status === "ready" ? subState.sub : undefined;

  const query = useQuery<NewJoiner[]>({
    // Keyed on the range itself, so "no usable dates" (null) never shares an
    // entry with "everyone" ({ from: null, to: null }). "Mine" is its own entry.
    queryKey: [...NEW_JOINERS_KEY, userSub, range, mine],
    enabled: isSignedIn && Boolean(peopleBackendUrl) && Boolean(userSub) && range !== null,
    queryFn: async () => {
      // refetch() runs even while disabled. With no dates to send, fail rather
      // than store an empty list that would read as "nobody".
      if (range === null) throw new Error("No usable start dates to load new joiners for.");
      const url = peopleServiceUrls.newJoiners + newJoinersQueryString(range, mine);
      return (await authedGet<NewJoiner[]>(url, await getAccessToken())) ?? [];
    },
    staleTime: 60 * 1000,
    retry: httpRetry,
  });
  return foldIdentityError(query, subState, retryIdentity);
}

export function useNewJoiner(candidateVacancyId: number | null) {
  const { isSignedIn } = useAsgardeo();
  const getAccessToken = useAccessToken();
  const { state: subState, retry: retryIdentity } = useAsgardeoSub();
  const userSub = subState.status === "ready" ? subState.sub : undefined;

  const query = useQuery<NewJoiner>({
    // Under the list's key, so whatever reads the list again reads them again too.
    queryKey: [...NEW_JOINERS_KEY, userSub, "joiner", candidateVacancyId],
    enabled: isSignedIn && Boolean(peopleBackendUrl) && Boolean(userSub) && candidateVacancyId !== null,
    queryFn: async () => {
      // refetch() runs even while disabled.
      if (candidateVacancyId === null) throw new Error("No new joiner picked.");
      const url = peopleServiceUrls.newJoiner(candidateVacancyId);
      const joiner = await authedGet<NewJoiner>(url, await getAccessToken());
      if (!joiner) throw new Error("The People App sent back no new joiner.");
      return joiner;
    },
    staleTime: 60 * 1000,
    retry: httpRetry,
  });
  return foldIdentityError(query, subState, retryIdentity);
}
