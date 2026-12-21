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
import { authedGet, RequestTimeoutError } from "@api/http";
import { httpRetry } from "@api/errors";
import { flightDeckServiceUrls } from "@config/apiConfig";
import { ROOT } from "../api/flightDeckClient";
import { useFlightDeckBasis } from "../api/useFlightDeckHome";

/**
 * How long the request may go unanswered. Sign-in to a deployment with a Sales preview waits on this
 * answer behind a full-page spinner, so it has to be short. A timeout is not retried (see `retry`
 * below), which makes 5 seconds the longest anyone waits before the app opens as not a member.
 */
export const PRIVILEGES_TIMEOUT_MS = 5000;

export interface EmployeePrivileges {
  /** The privilege numbers Flight Deck's backend gave this person; undefined until they are known or if they could not be read. */
  privileges: readonly number[] | undefined;
  /** The answer is still being worked out: the identity or the list. Never true once either has failed. */
  isResolving: boolean;
  /** Who the person is, or the list itself, could not be worked out. */
  isError: boolean;
  retry: () => void;
}

/**
 * The privileges Flight Deck's backend gives the signed-in person. Every caller shares one request and
 * its 5 minute cache. `enabled` so the question is only asked when something needs the answer; a
 * deployment without the backend configured is never asked, and has no privileges.
 */
export function useEmployeePrivileges(enabled: boolean): EmployeePrivileges {
  const { getAccessToken, userSub, configured, subState, retryIdentity } = useFlightDeckBasis();
  const ask = enabled && configured;
  // Who the person is could not be worked out: that is a failure to show, not more waiting.
  const identityFailed = ask && subState.status === "error";
  const query = useQuery<number[]>({
    queryKey: [ROOT, userSub, "privileges"],
    enabled: ask && Boolean(userSub),
    queryFn: async () => {
      const token = await getAccessToken();
      const list = await authedGet<number[]>(flightDeckServiceUrls.privileges(), token, undefined, {
        timeoutMs: PRIVILEGES_TIMEOUT_MS,
      });
      return Array.isArray(list) ? list : [];
    },
    staleTime: 5 * 60 * 1000,
    // A backend that did not answer in time is not asked again: the retry would double the wait. The
    // admin screens show the failure with their own Retry button.
    retry: (failureCount, error) => !(error instanceof RequestTimeoutError) && httpRetry(failureCount, error),
  });
  return {
    privileges: query.data,
    isResolving: ask && !identityFailed && (query.isPending || Boolean(!userSub)),
    isError: identityFailed || (ask && query.isError),
    retry: () => (identityFailed ? retryIdentity() : void query.refetch()),
  };
}
