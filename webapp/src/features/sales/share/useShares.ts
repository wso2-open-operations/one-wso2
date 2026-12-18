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
import { authedDelete, authedGet, authedPost, HttpError } from "@api/http";
import { echoServiceUrls } from "@config/apiConfig";
import { useAccessToken } from "@hooks/useAccessToken";
import { useMeddpiccBasis } from "../meddpicc/api/useMeddpiccData";
import type { CallShares, NewShareLink, ShareLink } from "./shareTypes";

const sharesKey = (meetingId: number, userSub: string | undefined) => ["echo-shares", meetingId, userSub] as const;

/**
 * GET /meetings/{id}/shares. echo-backend decides who may share (the call's host, its
 * Opportunity's or Account's owner, or a sales admin) and answers 403 to anyone else; 503
 * means sharing is not set up. Neither is retried: both mean "no tab", not "try again".
 */
export function useCallShares(meetingId: number | null) {
  const { userSub, ready } = useMeddpiccBasis();
  const getAccessToken = useAccessToken();
  return useQuery<CallShares>({
    queryKey: sharesKey(meetingId ?? 0, userSub),
    enabled: ready && meetingId !== null,
    queryFn: async () => authedGet<CallShares>(echoServiceUrls.shares(meetingId as number), await getAccessToken()),
    retry: (failureCount, error) =>
      failureCount < 2 && !(error instanceof HttpError && [400, 403, 404, 409, 503].includes(error.status)),
  });
}

/** POST /meetings/{id}/shares: make a link. The list is refreshed after. */
export function useCreateShare(meetingId: number) {
  const qc = useQueryClient();
  const getAccessToken = useAccessToken();
  return useMutation<ShareLink, Error, NewShareLink>({
    mutationFn: async (body) => {
      const url = echoServiceUrls.shares(meetingId);
      const link = await authedPost<ShareLink>(url, await getAccessToken(), body);
      if (!link) throw new HttpError(url, 502, "");
      return link;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["echo-shares", meetingId] }),
  });
}

/**
 * DELETE /meetings/{id}/shares/{shareId}: nobody can open the link after this. A 404 means it
 * is already off (turned off elsewhere, or expired), which is what was asked for.
 */
export function useTurnOffShare(meetingId: number) {
  const qc = useQueryClient();
  const getAccessToken = useAccessToken();
  return useMutation<void, Error, number>({
    mutationFn: async (shareId) => {
      try {
        await authedDelete(echoServiceUrls.share(meetingId, shareId), await getAccessToken());
      } catch (error: unknown) {
        if (!(error instanceof HttpError && error.status === 404)) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["echo-shares", meetingId] }),
  });
}
