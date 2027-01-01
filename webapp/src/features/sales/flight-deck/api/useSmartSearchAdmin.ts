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

import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { authedGet, authedPost, HttpError } from "@api/http";
import { useAccessToken } from "@hooks/useAccessToken";
import { flightDeckServiceUrls } from "@config/apiConfig";
import { STATUS_ORDER, type IndexFailure, type IndexStatus, type IndexStatusItem, type IndexStatusPage, type ReindexEstimate, type ReindexProgress, type ReindexStartAnswer } from "../admin/smartSearchAdmin";
import { ROOT } from "./flightDeckClient";
import { useFlightDeckBasis } from "./useFlightDeckHome";

/** Smart Search is switched off in the backend when it answers "not found" to its own admin calls. */
export const isSmartSearchOff = (error: unknown): boolean => error instanceof HttpError && error.status === 404;

const text = (v: unknown): string => (typeof v === "string" ? v : "");

/** The content Smart Search confirmed it failed to index. Always read afresh: what it shows changes as retries finish. */
export function useIndexFailures() {
  const { getAccessToken, userSub, ready } = useFlightDeckBasis();
  return useQuery<IndexFailure[]>({
    queryKey: [ROOT, userSub, "search-index", "failures"],
    enabled: ready,
    queryFn: async () => {
      const token = await getAccessToken();
      const raw = await authedGet<unknown[]>(flightDeckServiceUrls.smartSearchUnindexed(), token);
      return (Array.isArray(raw) ? raw : [])
        .filter((e): e is Record<string, unknown> => typeof e === "object" && e !== null && typeof (e as { contentId?: unknown }).contentId === "number")
        .map((e) => ({ contentId: e.contentId as number, description: text(e.description), contentLink: text(e.contentLink), routePath: text(e.routePath), errorMessage: text(e.errorMessage), updatedOn: text(e.updatedOn), contentHidden: e.contentHidden === true, pageHidden: e.pageHidden === true }));
    },
    staleTime: 0,
    refetchOnMount: true,
    // A switched-off Smart Search answers "not found"; asking again would not change that.
    retry: (count, error) => !isSmartSearchOff(error) && !(error instanceof HttpError && error.status >= 400 && error.status < 500) && count < 1,
  });
}

export function useRetryIndex() {
  const getAccessToken = useAccessToken();
  return useMutation<void, Error, number>({
    retry: false,
    mutationFn: async (contentId) => {
      const token = await getAccessToken();
      await authedPost(flightDeckServiceUrls.smartSearchRetry(contentId), token, {});
    },
  });
}

export interface IndexStatusQuery {
  contentType: string;
  contentSubtype: string;
  status: string;
  /** "hidden" (switched off, or on a hidden page), "published" (neither), or empty for all. */
  visibility: string;
  /** "newest" puts the latest content first; "oldest" is the order an index run works in, so what a run will index next. */
  sort: string;
  /** Only what was indexed at or after this time (Unix seconds). */
  indexedFrom?: number;
  /** Only what was indexed before this time (Unix seconds), or not indexed at all. */
  indexedBefore?: number;
  page: number;
  count: number;
}

const num = (v: unknown, fallback = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

const asReindex = (v: unknown): ReindexProgress | null => {
  if (typeof v !== "object" || v === null) return null;
  const r = v as Record<string, unknown>;
  if (typeof r.total !== "number" || typeof r.done !== "number" || typeof r.failed !== "number") return null;
  return { total: r.total, done: r.done, failed: r.failed, stopping: r.stopping === true };
};

const asStatus = (v: unknown): IndexStatus => (STATUS_ORDER.includes(v as IndexStatus) ? (v as IndexStatus) : "not_started");

export function useIndexStatus(query: IndexStatusQuery) {
  const { getAccessToken, userSub, ready } = useFlightDeckBasis();
  return useQuery<IndexStatusPage>({
    queryKey: [ROOT, userSub, "search-index", "status", query],
    enabled: ready,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const token = await getAccessToken();
      const raw = await authedGet<{ items?: unknown[]; page?: unknown; totalPages?: unknown; totalCount?: unknown; countIsApproximate?: unknown; running?: unknown; reindex?: unknown }>(flightDeckServiceUrls.smartSearchStatus(query), token);
      const items: IndexStatusItem[] = (Array.isArray(raw?.items) ? raw.items : [])
        .filter((i): i is Record<string, unknown> => typeof i === "object" && i !== null && typeof (i as { contentId?: unknown }).contentId === "number")
        .map((i) => ({
          contentId: i.contentId as number,
          description: text(i.description),
          contentType: text(i.contentType),
          contentSubtype: typeof i.contentSubtype === "string" ? i.contentSubtype : null,
          contentLink: text(i.contentLink),
          routePath: text(i.routePath),
          contentHidden: i.contentHidden === true,
          pageHidden: i.pageHidden === true,
          status: asStatus(i.status),
          failureReason: typeof i.failureReason === "string" ? i.failureReason : null,
          indexedAt: typeof i.indexedAt === "number" ? i.indexedAt : null,
        }));
      return {
        items,
        page: typeof raw?.page === "number" ? raw.page : 1,
        totalPages: typeof raw?.totalPages === "number" ? Math.max(1, raw.totalPages) : 1,
        totalCount: typeof raw?.totalCount === "number" ? raw.totalCount : 0,
        countIsApproximate: raw?.countIsApproximate === true,
        running: raw?.running === true,
        reindex: asReindex(raw?.reindex),
      };
    },
    staleTime: 0,
    refetchOnMount: true,
    // While everything is being indexed again, how far it has got is looked at on its own, so an admin who left the page open sees it move.
    refetchInterval: (q) => (q.state.data?.reindex ? 15_000 : false),
    retry: (count, error) => !(error instanceof HttpError && error.status >= 400 && error.status < 500) && count < 1,
  });
}

export function useStartIndexAll() {
  const getAccessToken = useAccessToken();
  return useMutation<boolean, Error, { contentType: string; contentSubtype: string; maxCount?: number; retryFailed: boolean; visibility: string }>({
    retry: false,
    mutationFn: async (vars) => {
      const token = await getAccessToken();
      const answer = await authedPost<{ started?: boolean }>(flightDeckServiceUrls.smartSearchIndexAll(vars), token, {});
      return answer?.started === true;
    },
  });
}

/** What indexing everything that is already indexed again would involve. Read afresh every time it is asked for. */
export function useReindexEstimate(enabled: boolean) {
  const { getAccessToken, userSub, ready } = useFlightDeckBasis();
  return useQuery<ReindexEstimate>({
    queryKey: [ROOT, userSub, "search-index", "reindex-estimate"],
    enabled: ready && enabled,
    queryFn: async () => {
      const token = await getAccessToken();
      const raw = await authedGet<Record<string, unknown>>(flightDeckServiceUrls.smartSearchReindexEstimate(), token);
      return {
        itemsToReindex: num(raw?.itemsToReindex),
        estimatedMinutes: typeof raw?.estimatedMinutes === "number" ? raw.estimatedMinutes : null,
        running: raw?.running === true,
      };
    },
    staleTime: 0,
    gcTime: 0,
    retry: (count, error) => !isSmartSearchOff(error) && !(error instanceof HttpError && error.status >= 400 && error.status < 500) && count < 1,
  });
}

/** Starts indexing everything already indexed again. */
export function useStartReindex() {
  const getAccessToken = useAccessToken();
  return useMutation<ReindexStartAnswer, Error, void>({
    retry: false,
    mutationFn: async () => {
      const token = await getAccessToken();
      const raw = await authedPost<{ started?: boolean; reason?: string | null; items?: number }>(flightDeckServiceUrls.smartSearchReindexAll(), token, {});
      return { started: raw?.started === true, reason: typeof raw?.reason === "string" ? raw.reason : null, items: num(raw?.items) };
    },
  });
}

/** Asks a running "re-index everything" to stop sending more. */
export function useStopReindex() {
  const getAccessToken = useAccessToken();
  return useMutation<boolean, Error, void>({
    retry: false,
    mutationFn: async () => {
      const token = await getAccessToken();
      const raw = await authedPost<{ stopping?: boolean }>(flightDeckServiceUrls.smartSearchReindexStop(), token, {});
      return raw?.stopping === true;
    },
  });
}
