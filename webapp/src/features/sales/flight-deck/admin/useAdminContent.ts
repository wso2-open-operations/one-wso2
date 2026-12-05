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

import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { authedDelete, authedGet, authedPatch, authedPost, authedPut, HttpError } from "@api/http";
import { httpRetry } from "@api/errors";
import { useAccessToken } from "@hooks/useAccessToken";
import { flightDeckServiceUrls } from "@config/apiConfig";
import { ROOT } from "../api/flightDeckClient";
import { useFlightDeckBasis } from "../api/useFlightDeckHome";
import type { AdminContentPage, AdminContentRow } from "../api/flightDeckTypes";

export const ADMIN_PAGE_SIZE = 15;

export interface AdminContentQuery {
  search: string;
  /** "published", "review" (due for review), "mustread" (marked as must-reads), "hidden" (shown as Retired), or "" for all. */
  status: "" | "published" | "review" | "mustread" | "hidden";
  area: string;
  page: number;
}

export function useAdminContents(query: AdminContentQuery, enabled: boolean) {
  const { getAccessToken, userSub, ready } = useFlightDeckBasis();
  return useQuery<AdminContentPage>({
    queryKey: [ROOT, userSub, "admin-contents", query.search, query.status, query.area, query.page],
    enabled: ready && enabled,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const token = await getAccessToken();
      const page = await authedGet<AdminContentPage>(
        flightDeckServiceUrls.adminContents({ search: query.search, status: query.status, area: query.area, limit: ADMIN_PAGE_SIZE, offset: query.page * ADMIN_PAGE_SIZE }),
        token,
      );
      return { items: Array.isArray(page?.items) ? page.items : [], total: page?.total ?? 0, published: page?.published ?? 0, hidden: page?.hidden ?? 0, toReview: page?.toReview ?? 0, mustReads: page?.mustReads ?? 0 };
    },
    staleTime: 15 * 1000,
    retry: httpRetry,
  });
}

/**
 * Null when the backend didn't send that content; the row is taken by its own id, never the first one returned.
 * The backend filters by `contentId` itself (Pitstop `adminContentConditions`: `AND c.content_id = ...`), so the row comes back
 * whatever page of the list it would be on.
 */
export function useAdminContentRow(contentId: number, enabled: boolean) {
  const { getAccessToken, userSub, ready } = useFlightDeckBasis();
  return useQuery<AdminContentRow | null>({
    // The key begins like the list's, so every change an admin makes refreshes this too.
    queryKey: [ROOT, userSub, "admin-contents", "one", contentId],
    enabled: ready && enabled,
    queryFn: async () => {
      const token = await getAccessToken();
      const page = await authedGet<AdminContentPage>(flightDeckServiceUrls.adminContents({ search: "", status: "", area: "", limit: ADMIN_PAGE_SIZE, offset: 0, contentId }), token);
      return (Array.isArray(page?.items) ? page.items : []).find((r) => r && r.contentId === contentId) ?? null;
    },
    staleTime: 15 * 1000,
    retry: httpRetry,
  });
}

/** Pages are asked for one at a time ("Show more"). */
export function useAdminContentPicker(search: string, enabled: boolean) {
  const { getAccessToken, userSub, ready } = useFlightDeckBasis();
  return useInfiniteQuery({
    queryKey: [ROOT, userSub, "admin-contents", "picker", search],
    enabled: ready && enabled,
    initialPageParam: 0,
    queryFn: async ({ pageParam }): Promise<AdminContentPage> => {
      const token = await getAccessToken();
      const page = await authedGet<AdminContentPage>(flightDeckServiceUrls.adminContents({ search, status: "published", area: "", limit: ADMIN_PAGE_SIZE, offset: pageParam * ADMIN_PAGE_SIZE }), token);
      return { items: Array.isArray(page?.items) ? page.items : [], total: page?.total ?? 0, published: page?.published ?? 0, hidden: page?.hidden ?? 0, toReview: page?.toReview ?? 0, mustReads: page?.mustReads ?? 0 };
    },
    getNextPageParam: (last, all) => (all.reduce((n, p) => n + p.items.length, 0) < last.total && last.items.length > 0 ? all.length : undefined),
    staleTime: 15 * 1000,
    retry: httpRetry,
  });
}

const EVERY_LIST = ["admin-contents", "feed", "board", "section", "recent", "must-reads", "stats", "library-search", "page-sections", "page", "routes", "home-layout", "testimonials", "buttons", "tags"] as const;

/** "all" also refetches lists of screens that aren't open: the app never re-reads a list when its screen opens again. */
function refresh(queryClient: QueryClient, userSub: string | undefined, lists: readonly string[]) {
  for (const part of lists) {
    void queryClient.invalidateQueries({ queryKey: [ROOT, userSub, part], refetchType: "all" });
  }
}

/** `lists` are the families the change can affect: all of them unless a change touches only a few (a new tag changes only the tag list). */
export function useChange<TVars>(run: (vars: TVars, token: string) => Promise<unknown>, lists: readonly string[] = EVERY_LIST) {
  const getAccessToken = useAccessToken();
  const { userSub, ready } = useFlightDeckBasis();
  const queryClient = useQueryClient();
  return useMutation<void, Error, TVars>({
    retry: false,
    mutationFn: async (vars) => {
      // Not signed in or no backend set: send nothing, so the token never goes to this site's own address.
      if (!ready) throw new Error("Flight Deck isn't connected.");
      await run(vars, await getAccessToken());
    },
    onSettled: () => refresh(queryClient, userSub, lists),
  });
}

export function useCreateContent() {
  return useChange<Record<string, unknown>>((payload, token) => authedPost(flightDeckServiceUrls.contents(), token, payload));
}

export function useSetMustRead() {
  return useChange<{ contentId: number; mark: boolean }>(({ contentId, mark }, token) => (mark ? authedPut(flightDeckServiceUrls.mustRead(contentId), token, {}) : authedDelete(flightDeckServiceUrls.mustRead(contentId), token)));
}

export function useUpdateContent() {
  return useChange<{ contentId: number; payload: Record<string, unknown> }>(({ contentId, payload }, token) => authedPatch(flightDeckServiceUrls.content(contentId), token, payload));
}

export function useDeleteContent() {
  return useChange<{ contentId: number }>(({ contentId }, token) => authedDelete(flightDeckServiceUrls.content(contentId), token));
}

/** `null` when the backend has Smart Search off (it answers 404), so there is no field to fill in. */
export function useTranscriptLink(contentId: number | null, enabled: boolean) {
  const { getAccessToken, userSub, ready } = useFlightDeckBasis();
  return useQuery<string | null>({
    queryKey: [ROOT, userSub, "transcript-link", contentId],
    enabled: ready && enabled && contentId !== null,
    queryFn: async () => {
      const token = await getAccessToken();
      try {
        const answer = await authedGet<{ transcriptLink?: string }>(flightDeckServiceUrls.transcriptLink(contentId as number), token);
        return answer?.transcriptLink ?? "";
      } catch (error) {
        if (error instanceof HttpError && error.status === 404) return null;
        throw error;
      }
    },
    staleTime: 0,
    gcTime: 0,
    retry: httpRetry,
  });
}
