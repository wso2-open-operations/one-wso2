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

// One new joiner's onboarding documents on New Joiners: asked for only once a
// joiner is picked, and from that joiner's own address; and HR's two changes to
// them, verify and undo. The dialog always shows what the People App says the
// documents now are.

import { useMutation, useQuery, useQueryClient, type QueryClient, type QueryFilters } from "@tanstack/react-query";
import { useAsgardeo } from "@asgardeo/react";
import { authedDeleteJson, authedGet, authedPost } from "@api/http";
import { httpRetry } from "@api/errors";
import { useAccessToken } from "@hooks/useAccessToken";
import { foldIdentityError, useAsgardeoSub } from "@hooks/useAsgardeoSub";
import { peopleBackendUrl, peopleServiceUrls } from "@config/apiConfig";
import type { NewJoinerDocuments } from "./peopleOpsTypes";
import { NEW_JOINERS_KEY } from "./useNewJoiners";

export const NEW_JOINER_DOCUMENTS_KEY = ["people-ops", "new-joiner-documents"] as const;

export function useNewJoinerDocuments(candidateVacancyId: number | null) {
  const { isSignedIn } = useAsgardeo();
  const getAccessToken = useAccessToken();
  const { state: subState, retry: retryIdentity } = useAsgardeoSub();
  const userSub = subState.status === "ready" ? subState.sub : undefined;

  const query = useQuery<NewJoinerDocuments>({
    queryKey: [...NEW_JOINER_DOCUMENTS_KEY, userSub, candidateVacancyId],
    enabled: isSignedIn && Boolean(peopleBackendUrl) && Boolean(userSub) && candidateVacancyId !== null,
    queryFn: async () => {
      // refetch() runs even while disabled.
      if (candidateVacancyId === null) throw new Error("No new joiner picked.");
      const url = peopleServiceUrls.newJoinerDocuments(candidateVacancyId);
      const documents = await authedGet<NewJoinerDocuments>(url, await getAccessToken());
      if (!documents) throw new Error("The People App sent back no documents.");
      return documents;
    },
    // The joiner can upload at any time: open it fresh.
    staleTime: 0,
    retry: httpRetry,
  });
  return foldIdentityError(query, subState, retryIdentity);
}

// The documents query of one joiner, whoever is signed in.
function joinerDocuments(candidateVacancyId: number | null): QueryFilters {
  return { queryKey: NEW_JOINER_DOCUMENTS_KEY, predicate: (query) => query.queryKey.at(-1) === candidateVacancyId };
}

function requireJoiner(candidateVacancyId: number | null): number {
  if (candidateVacancyId === null) throw new Error("No new joiner picked.");
  return candidateVacancyId;
}

function requireDocuments(documents: NewJoinerDocuments | null): NewJoinerDocuments {
  if (!documents) throw new Error("The People App sent back no documents.");
  return documents;
}

// The New Joiners list behind the dialog shows where each joiner's documents
// stand, so it is read again whenever that may have changed.
function readListAgain(qc: QueryClient): void {
  void qc.invalidateQueries({ queryKey: NEW_JOINERS_KEY });
}

// After any failure — a 409 because the joiner changed them meanwhile, say —
// the documents are read again, so the dialog shows where they really stand.
function useChangeDocuments(
  candidateVacancyId: number | null,
  change: (url: string, accessToken: string) => Promise<NewJoinerDocuments | null>,
) {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<NewJoinerDocuments, Error, void>({
    mutationFn: async () => {
      const url = peopleServiceUrls.newJoinerDocumentsVerification(requireJoiner(candidateVacancyId));
      return requireDocuments(await change(url, await getAccessToken()));
    },
    onSuccess: (documents) => {
      qc.setQueriesData<NewJoinerDocuments>(joinerDocuments(candidateVacancyId), documents);
      readListAgain(qc);
    },
    onError: () => {
      void qc.refetchQueries(joinerDocuments(candidateVacancyId));
      readListAgain(qc);
    },
  });
}

// Verifies the documents the joiner has marked ready.
export function useVerifyDocuments(candidateVacancyId: number | null) {
  return useChangeDocuments(candidateVacancyId, (url, token) => authedPost<NewJoinerDocuments>(url, token, {}));
}

// Takes the verification back: the documents go back to in progress.
export function useUndoVerification(candidateVacancyId: number | null) {
  return useChangeDocuments(candidateVacancyId, (url, token) => authedDeleteJson<NewJoinerDocuments>(url, token, undefined));
}
