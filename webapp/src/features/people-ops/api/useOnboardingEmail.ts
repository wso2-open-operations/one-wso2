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

// One new joiner's onboarding email on New Joiners: what was sent once it is
// sent, otherwise HR's draft, otherwise the template — and the changes HR can
// make to it: save a draft, reset it to the template, send it. Nothing is asked
// for until a joiner is picked. A 404 means the joiner has no onboarding email
// (no template for their country and employment type); like a 403, it is not
// retried.

import { useMutation, useQuery, useQueryClient, type QueryClient, type QueryFilters } from "@tanstack/react-query";
import { useAsgardeo } from "@asgardeo/react";
import { authedDelete, authedGet, authedPost, authedPut, HttpError } from "@api/http";
import { httpRetry } from "@api/errors";
import { useAccessToken } from "@hooks/useAccessToken";
import { foldIdentityError, useAsgardeoSub } from "@hooks/useAsgardeoSub";
import { peopleBackendUrl, peopleServiceUrls } from "@config/apiConfig";
import type { OnboardingEmail, OnboardingEmailDraft } from "./peopleOpsTypes";
import { NEW_JOINERS_KEY } from "./useNewJoiners";

export const ONBOARDING_EMAIL_KEY = ["people-ops", "onboarding-email"] as const;

export function useOnboardingEmail(candidateVacancyId: number | null) {
  const { isSignedIn } = useAsgardeo();
  const getAccessToken = useAccessToken();
  const { state: subState, retry: retryIdentity } = useAsgardeoSub();
  const userSub = subState.status === "ready" ? subState.sub : undefined;

  const query = useQuery<OnboardingEmail>({
    queryKey: [...ONBOARDING_EMAIL_KEY, userSub, candidateVacancyId],
    enabled: isSignedIn && Boolean(peopleBackendUrl) && Boolean(userSub) && candidateVacancyId !== null,
    queryFn: async () => {
      // refetch() runs even while disabled.
      if (candidateVacancyId === null) throw new Error("No new joiner picked.");
      const url = peopleServiceUrls.newJoinerOnboardingEmail(candidateVacancyId);
      const email = await authedGet<OnboardingEmail>(url, await getAccessToken());
      if (!email) throw new Error("The People App sent back no onboarding email.");
      return email;
    },
    // The template and its files can change at any time: open it fresh.
    staleTime: 0,
    retry: httpRetry,
  });
  return foldIdentityError(query, subState, retryIdentity);
}

// The email query of one joiner, whoever is signed in.
function joinerEmail(candidateVacancyId: number | null): QueryFilters {
  return { queryKey: ONBOARDING_EMAIL_KEY, predicate: (query) => query.queryKey.at(-1) === candidateVacancyId };
}

function requireJoiner(candidateVacancyId: number | null): number {
  if (candidateVacancyId === null) throw new Error("No new joiner picked.");
  return candidateVacancyId;
}

function requireEmail(email: OnboardingEmail | null): OnboardingEmail {
  if (!email) throw new Error("The People App sent back no onboarding email.");
  return email;
}

// The New Joiners list behind the dialog shows where each email stands, so it
// is read again whenever that may have changed.
function readListAgain(qc: QueryClient): void {
  void qc.invalidateQueries({ queryKey: NEW_JOINERS_KEY });
}

// A 409 means the email was sent meanwhile: read it again, so the dialog shows
// it as sent instead of letting HR keep editing.
function readAgainIfSent(qc: QueryClient, candidateVacancyId: number | null, err: unknown): void {
  if (!(err instanceof HttpError && err.status === 409)) return;
  void qc.refetchQueries(joinerEmail(candidateVacancyId));
  readListAgain(qc);
}

// Saves HR's draft: the subject, body and cc. The People App answers with the
// email as it now stands, which the dialog shows.
export function useSaveOnboardingEmail(candidateVacancyId: number | null) {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<OnboardingEmail, Error, OnboardingEmailDraft>({
    mutationFn: async (draft) => {
      const url = peopleServiceUrls.newJoinerOnboardingEmail(requireJoiner(candidateVacancyId));
      return requireEmail(await authedPut<OnboardingEmail>(url, await getAccessToken(), draft));
    },
    onSuccess: (email) => {
      qc.setQueriesData<OnboardingEmail>(joinerEmail(candidateVacancyId), email);
      readListAgain(qc);
    },
    onError: (err) => readAgainIfSent(qc, candidateVacancyId, err),
  });
}

// Throws HR's draft away. The email is then read again, back to the template.
export function useResetOnboardingEmail(candidateVacancyId: number | null) {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<void, Error, void>({
    mutationFn: async () => {
      const url = peopleServiceUrls.newJoinerOnboardingEmail(requireJoiner(candidateVacancyId));
      await authedDelete(url, await getAccessToken());
    },
    onSuccess: () => {
      readListAgain(qc);
      return qc.refetchQueries(joinerEmail(candidateVacancyId));
    },
    onError: (err) => readAgainIfSent(qc, candidateVacancyId, err),
  });
}

// Sends the email, once, from what the People App has saved: unsaved changes
// must be saved first. After any failure the email is read again, so the
// dialog shows whether it went out.
export function useSendOnboardingEmail(candidateVacancyId: number | null) {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<OnboardingEmail, Error, void>({
    mutationFn: async () => {
      const url = peopleServiceUrls.newJoinerOnboardingEmailSend(requireJoiner(candidateVacancyId));
      return requireEmail(await authedPost<OnboardingEmail>(url, await getAccessToken(), {}));
    },
    onSuccess: (email) => {
      qc.setQueriesData<OnboardingEmail>(joinerEmail(candidateVacancyId), email);
      readListAgain(qc);
    },
    onError: () => {
      void qc.refetchQueries(joinerEmail(candidateVacancyId));
      readListAgain(qc);
    },
  });
}
