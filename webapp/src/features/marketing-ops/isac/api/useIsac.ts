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

// ISAC data layer — the ISAC backend's endpoints as TanStack Query hooks.
//
// ISAC's own frontend drove these with useEffect + useState per page, with its own
// debounce, retry-with-backoff and polling loop. Each of those is a query key, a
// `retry` policy or a `refetchInterval` here.
//
// Lead data is org-wide, so only the identity query carries the user's `sub`; the
// list keys carry their serialized filters instead, so two filter sets are two
// caches and returning to one is instant.

import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useAsgardeo } from "@asgardeo/react";
import { authedGet, authedPost, fetchWithReauth, HttpError } from "@api/http";
import { httpRetry } from "@api/errors";
import { useAccessToken } from "@hooks/useAccessToken";
import { foldIdentityError, useAsgardeoSub } from "@hooks/useAsgardeoSub";
import { isIsacBackendConfigured, isacServiceUrls as urls } from "@config/apiConfig";
import type {
  IsacApplyBody,
  IsacBulkRun,
  IsacDashboard,
  IsacFollowedCompany,
  IsacTrendMonth,
  IsacFunnelStage,
  IsacGeoMap,
  IsacHistoryKind,
  IsacHistoryPage,
  IsacLeadDetail,
  IsacLeadFacets,
  IsacLeadPage,
  IsacLeadSyncState,
  IsacMe,
  IsacPreview,
  IsacSyncRun,
} from "./isacTypes";
import type { AskEvent, StoredThread, ThreadList } from "../ask/askTypes";
import type { AskUploadResult, DiscoverResult } from "../ask/askUpload";
import { readSseFrames } from "../ask/askStream";

const ROOT = ["isac"] as const;
const LEADS = [...ROOT, "leads"] as const;

const KEY = {
  me: (sub: string | undefined) => [...ROOT, "me", sub] as const,
  leadList: (qs: string) => [...LEADS, "list", qs] as const,
  leadFunnel: (qs: string) => [...LEADS, "funnel", qs] as const,
  leadFacets: [...LEADS, "facets"] as const,
  bulkRun: (runId: string) => [...LEADS, "bulk", runId] as const,
  detail: (leadId: number) => [...LEADS, "detail", leadId] as const,
  history: (leadId: number, kind: IsacHistoryKind) => [...LEADS, "history", leadId, kind] as const,
  syncState: (leadId: number) => [...LEADS, "sync", leadId] as const,
  syncRun: (runId: string) => [...ROOT, "sync-run", runId] as const,
  dashboard: [...ROOT, "dashboard"] as const,
  trends: [...ROOT, "trends"] as const,
  follows: (sub: string | undefined) => [...ROOT, "follows", sub] as const,
  askThreads: (sub: string | undefined) => [...ROOT, "ask", "threads", sub] as const,
  regionMap: [...ROOT, "countries", "region-map"] as const,
  subdivisions: [...ROOT, "countries", "subdivisions"] as const,
};

// How often a running job is re-read. ISAC's own pages used 1.5 s.
export const RUN_POLL_MS = 1500;

export function useBase() {
  const { isSignedIn } = useAsgardeo();
  const getAccessToken = useAccessToken();
  return { getAccessToken, ready: isSignedIn && isIsacBackendConfigured() };
}

// authedPost returns null for an empty body. None of these endpoints answers with
// one on success, so an empty body is a broken response, not data.
export function required<T>(value: T | null, what: string): T {
  if (value === null) throw new Error(`ISAC returned no ${what}.`);
  return value;
}

// ---- identity --------------------------------------------------------------

// GET /users/me — admin or user. Keyed per user so switching accounts in the same
// tab never serves the previous person's role from cache.
export function useIsacMe(enabled = true) {
  const { getAccessToken, ready } = useBase();
  const { state: subState, retry: retryIdentity } = useAsgardeoSub();
  const userSub = subState.status === "ready" ? subState.sub : undefined;

  const query = useQuery<IsacMe>({
    queryKey: KEY.me(userSub),
    enabled: enabled && ready && Boolean(userSub),
    queryFn: async () => authedGet<IsacMe>(urls.me, await getAccessToken()),
    staleTime: 5 * 60 * 1000,
    retry: httpRetry,
  });

  return foldIdentityError(query, subState, retryIdentity);
}

/** ISAC admins and the Marketing Ops groups ISAC allows may send to Salesforce; undefined until /users/me answers. */
export function useIsacCanSyncSalesforce(): boolean | undefined {
  const me = useIsacMe().data;
  return me ? me.can_sync_salesforce === true : undefined;
}

// ---- dashboard -------------------------------------------------------------

export function useIsacDashboard() {
  const { getAccessToken, ready } = useBase();
  return useQuery<IsacDashboard>({
    queryKey: KEY.dashboard,
    enabled: ready,
    queryFn: async () => authedGet<IsacDashboard>(urls.dashboard, await getAccessToken()),
    retry: httpRetry,
  });
}

export function useIsacTrends() {
  const { getAccessToken, ready } = useBase();
  return useQuery<IsacTrendMonth[]>({
    queryKey: KEY.trends,
    enabled: ready,
    queryFn: async () => {
      const res = await authedGet<{ months: IsacTrendMonth[] }>(urls.trends, await getAccessToken());
      return res.months;
    },
    retry: httpRetry,
  });
}

// Keyed per user: it's what this person follows.
export function useIsacFollows() {
  const { getAccessToken, ready } = useBase();
  const { state, retry } = useAsgardeoSub();
  const sub = state.status === "ready" ? state.sub : undefined;
  const query = useQuery<IsacFollowedCompany[]>({
    queryKey: KEY.follows(sub),
    enabled: ready && Boolean(sub),
    queryFn: async () => authedGet<IsacFollowedCompany[]>(urls.myFollows, await getAccessToken()),
    retry: httpRetry,
  });
  return foldIdentityError(query, state, retry);
}

// ---- Ask AI ----------------------------------------------------------------

export function useIsacAskThreads() {
  const { getAccessToken, ready } = useBase();
  const { state, retry } = useAsgardeoSub();
  const sub = state.status === "ready" ? state.sub : undefined;
  const query = useQuery<ThreadList>({
    queryKey: KEY.askThreads(sub),
    enabled: ready && Boolean(sub),
    queryFn: async () => authedGet<ThreadList>(urls.askSessions, await getAccessToken()),
    retry: httpRetry,
  });
  return foldIdentityError(query, state, retry);
}

export function useRefreshIsacAskThreads() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: [...ROOT, "ask", "threads"] });
}

export function useIsacAskApi() {
  const { getAccessToken } = useBase();
  return {
    openThread: async (id: number) => authedGet<StoredThread>(urls.askSession(id), await getAccessToken()),
    deleteThread: async (id: number) => {
      const url = urls.askSession(id);
      const res = await fetchWithReauth(url, { method: "DELETE" }, await getAccessToken());
      if (!res.ok && res.status !== 404) throw new HttpError(url, res.status, await res.text().catch(() => ""));
    },
    rate: async (sessionId: number, turnId: string, rating: number | null) =>
      authedPost<unknown>(urls.askRating(sessionId, turnId), await getAccessToken(), { rating }),
    resolve: async (tool: string, input: Record<string, unknown>, cap?: number) =>
      required(
        await authedPost<{ total: number; items: Record<string, unknown>[]; truncated?: boolean }>(
          urls.askResolve,
          await getAccessToken(),
          { tool, input, ...(cap ? { cap } : {}) },
        ),
        "results",
      ),
    // A CSV to enrich (spends credits; the caller confirms first) or an account list to
    // find who ISAC holds there (free). Multipart, so the browser sets the boundary.
    upload: async (mode: "enrich" | "contacts", file: File) => {
      const url = mode === "enrich" ? urls.askEnrichCsv : urls.askAccountContacts;
      const body = new FormData();
      body.append("file", file);
      const res = await fetchWithReauth(url, { method: "POST", body }, await getAccessToken());
      if (!res.ok) throw new HttpError(url, res.status, await res.text().catch(() => ""));
      return (await res.json()) as AskUploadResult;
    },
    // Free: who ZoomInfo and Apollo have at the accounts, without contact details.
    discover: async (accounts: { name?: string; domain?: string }[]) =>
      required(await authedPost<DiscoverResult>(urls.askDiscoverContacts, await getAccessToken(), { accounts }), "contacts"),
    // Saves discovered people to their account, so they can be revealed.
    saveContacts: async (companyId: number, contacts: Record<string, unknown>[], totalAvailable: unknown) =>
      required(
        await authedPost<{ saved: { id: number }[] }>(urls.contactSave, await getAccessToken(), {
          company_id: companyId,
          contacts,
          total_available: totalAvailable ?? null,
        }),
        "saved contacts",
      ),
    // POST /ask and read its server-sent events until the stream ends. Never
    // replayed on a 401 (fetchWithReauth), so a question is never asked twice.
    stream: async (body: { prompt: string; session_id: number | null }, onEvent: (e: AskEvent) => void) => {
      const res = await fetchWithReauth(
        urls.ask,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
        await getAccessToken(),
      );
      if (!res.ok || !res.body) throw new HttpError(urls.ask, res.status, await res.text().catch(() => ""));
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finished = false;
      const handle = (chunk: string) => {
        const { events, rest } = readSseFrames(buffer + chunk);
        buffer = rest;
        for (const e of events) {
          if (e.type === "done" || e.type === "error") finished = true;
          onEvent(e);
        }
      };
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        handle(decoder.decode(value, { stream: true }));
      }
      // The last frame may arrive without its closing blank line.
      handle(decoder.decode() + "\n\n");
      // A connection closed cleanly mid-answer (a gateway timeout, a restart) is
      // still a failure: without done or error the answer is cut short.
      if (!finished) throw new Error("The connection to ISAC dropped before the answer finished.");
    },
  };
}

// ---- leads -----------------------------------------------------------------

// One page of leads. The previous page stays on screen while the next loads, so
// paging and filtering don't flash an empty table.
export function useIsacLeads(params: URLSearchParams) {
  const { getAccessToken, ready } = useBase();
  return useQuery<IsacLeadPage>({
    queryKey: KEY.leadList(params.toString()),
    enabled: ready,
    queryFn: async () => authedGet<IsacLeadPage>(urls.leadList(params), await getAccessToken()),
    placeholderData: keepPreviousData,
    retry: httpRetry,
  });
}

export function useIsacLeadFunnel(params: URLSearchParams) {
  const { getAccessToken, ready } = useBase();
  return useQuery<IsacFunnelStage[]>({
    queryKey: KEY.leadFunnel(params.toString()),
    enabled: ready,
    queryFn: async () => {
      const res = await authedGet<{ stages: IsacFunnelStage[] }>(
        urls.leadFunnel(params),
        await getAccessToken(),
      );
      return res.stages;
    },
    placeholderData: keepPreviousData,
    retry: httpRetry,
  });
}

// The filter bar's region and source options. ISAC caches them server-side, and
// they change only with new data, so a long staleTime is right.
export function useIsacLeadFacets() {
  const { getAccessToken, ready } = useBase();
  return useQuery<IsacLeadFacets>({
    queryKey: KEY.leadFacets,
    enabled: ready,
    queryFn: async () => authedGet<IsacLeadFacets>(urls.leadFacets, await getAccessToken()),
    staleTime: 10 * 60 * 1000,
    retry: httpRetry,
  });
}

// Static reference data: region → countries, country → states.
function useGeoMap(key: readonly string[], url: string) {
  const { getAccessToken, ready } = useBase();
  return useQuery<IsacGeoMap>({
    queryKey: key,
    enabled: ready,
    queryFn: async () => authedGet<IsacGeoMap>(url, await getAccessToken()),
    staleTime: 60 * 60 * 1000,
    retry: httpRetry,
  });
}

export const useIsacRegionMap = () => useGeoMap(KEY.regionMap, urls.regionMap);
export const useIsacSubdivisions = () => useGeoMap(KEY.subdivisions, urls.subdivisions);

// Everything a lead change can move.
function useInvalidateLeads() {
  const qc = useQueryClient();
  return () => {
    for (const part of ["list", "funnel", "detail", "history", "sync"]) {
      void qc.invalidateQueries({ queryKey: [...LEADS, part] });
    }
  };
}

// ---- bulk enrichment -------------------------------------------------------

// POST /lead-enrichment/bulk. Spends provider credits, so never retried (the
// shared QueryClient already doesn't retry mutations), and the caller confirms
// first. The server allows 10 starts an hour; a 429 surfaces as its message.
export function useStartIsacBulkEnrich() {
  const { getAccessToken } = useBase();
  return useMutation({
    mutationFn: async (leadIds: number[]) =>
      required(
        await authedPost<{ run_id: string; total: number }>(
          urls.leadBulkEnrich,
          await getAccessToken(),
          { lead_ids: leadIds },
        ),
        "run id",
      ),
  });
}

// When to read a running job again, given the last read. Keep polling while it
// runs, or after a transient failure (5xx, network). Stop once it has finished, or
// on a 4xx (an unknown or expired run), which re-asking won't change.
export function runPollInterval(state: {
  data?: { status: string };
  error: unknown;
}): number | false {
  if (state.data && state.data.status !== "running") return false;
  if (state.error instanceof HttpError && state.error.status >= 400 && state.error.status < 500) {
    return false;
  }
  return RUN_POLL_MS;
}

// Polls one bulk run until it leaves "running", then refreshes the leads it
// touched. `runId` null means no run to watch.
export function useIsacBulkRun(runId: string | null) {
  const { getAccessToken, ready } = useBase();
  const invalidateLeads = useInvalidateLeads();
  return useQuery<IsacBulkRun>({
    queryKey: KEY.bulkRun(runId ?? ""),
    enabled: ready && runId !== null,
    queryFn: async () => {
      const run = await authedGet<IsacBulkRun>(urls.leadBulkEnrichRun(runId!), await getAccessToken());
      if (run.status !== "running") invalidateLeads();
      return run;
    },
    refetchInterval: (query) => runPollInterval(query.state),
    retry: httpRetry,
  });
}

// ---- one lead --------------------------------------------------------------

export function useIsacLead(leadId: number) {
  const { getAccessToken, ready } = useBase();
  return useQuery<IsacLeadDetail>({
    queryKey: KEY.detail(leadId),
    enabled: ready && Number.isInteger(leadId) && leadId > 0,
    queryFn: async () => authedGet<IsacLeadDetail>(urls.leadDetail(leadId), await getAccessToken()),
    retry: httpRetry,
  });
}

const HISTORY_PAGE_SIZE = 50;

export type IsacHistoryEntity = "lead" | "company";

// Leads and companies share one history feed shape, paged by before_id.
export function useIsacHistory(entity: IsacHistoryEntity, id: number, kind: IsacHistoryKind) {
  const { getAccessToken, ready } = useBase();
  return useInfiniteQuery({
    queryKey: entity === "lead" ? KEY.history(id, kind) : [...ROOT, "companies", "history", id, kind],
    enabled: ready,
    initialPageParam: null as number | null,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams({ limit: String(HISTORY_PAGE_SIZE) });
      if (kind !== "all") params.set("kind", kind);
      if (pageParam) params.set("before_id", String(pageParam));
      const url = entity === "lead" ? urls.leadHistory(id, params) : urls.companyHistory(id, params);
      return authedGet<IsacHistoryPage>(url, await getAccessToken());
    },
    getNextPageParam: (last) => last.next_before_id,
    retry: httpRetry,
  });
}

export function useIsacLeadSyncState(leadId: number) {
  const { getAccessToken, ready } = useBase();
  return useQuery<IsacLeadSyncState>({
    queryKey: KEY.syncState(leadId),
    enabled: ready,
    queryFn: async () => authedGet<IsacLeadSyncState>(urls.leadSyncState(leadId), await getAccessToken()),
    retry: httpRetry,
  });
}

// POST /crm-sync/leads — writes to Salesforce, so never retried.
export function useSendIsacLeadToSalesforce() {
  const { getAccessToken } = useBase();
  return useMutation({
    mutationFn: async (leadId: number) =>
      required(
        await authedPost<{ run_id: string }>(urls.leadSync, await getAccessToken(), { lead_ids: [leadId] }),
        "run id",
      ),
  });
}

export function useIsacSyncRun(runId: string | null) {
  const { getAccessToken, ready } = useBase();
  const invalidateLeads = useInvalidateLeads();
  return useQuery<IsacSyncRun>({
    queryKey: KEY.syncRun(runId ?? ""),
    enabled: ready && runId !== null,
    queryFn: async () => {
      const run = await authedGet<IsacSyncRun>(urls.syncRun(runId!), await getAccessToken());
      if (run.status !== "running") invalidateLeads();
      return run;
    },
    refetchInterval: (query) => runPollInterval(query.state),
    retry: httpRetry,
  });
}

// POST /crm-sync/leads/refresh — asks Salesforce how queued sends turned out.
export function useRefreshIsacLeadSync() {
  const { getAccessToken } = useBase();
  const invalidateLeads = useInvalidateLeads();
  return useMutation({
    mutationFn: async () => authedPost<unknown>(urls.leadSyncRefresh, await getAccessToken(), {}),
    onSuccess: invalidateLeads,
  });
}

// ---- single-lead enrichment ------------------------------------------------

// POST /lead-enrichment/preview — a live lookup at every provider. A mutation, not
// a query, on purpose: it costs credits, so it runs exactly when the dialog asks
// and is never refetched on focus or retried.
export function useIsacLeadPreview() {
  const { getAccessToken } = useBase();
  return useMutation({
    mutationFn: async (leadId: number) =>
      required(
        await authedPost<IsacPreview>(urls.leadPreview(leadId), await getAccessToken(), {}),
        "preview",
      ),
  });
}

export function useApplyIsacLeadEnrichment() {
  const { getAccessToken } = useBase();
  const invalidateLeads = useInvalidateLeads();
  return useMutation({
    mutationFn: async (body: IsacApplyBody) =>
      authedPost<unknown>(urls.leadApply, await getAccessToken(), body),
    onSuccess: invalidateLeads,
  });
}

// ---- CSV export ------------------------------------------------------------

export interface IsacExport {
  blob: Blob;
  filename: string | null;
  total: number | null;
  truncated: boolean;
}

// A CSV export (leads or companies), read with the export headers ISAC's CORS exposes for exactly this.
export async function fetchIsacExport(url: string, accessToken: string): Promise<IsacExport> {
  const res = await fetchWithReauth(url, {}, accessToken);
  if (!res.ok) throw new HttpError(url, res.status, await res.text().catch(() => ""));
  const match = (res.headers.get("Content-Disposition") ?? "").match(/filename="?([^";]+)/i);
  const total = res.headers.get("X-Total-Count");
  return {
    blob: await res.blob(),
    filename: match?.[1] ?? null,
    total: total !== null ? Number(total) : null,
    truncated: res.headers.get("X-Export-Truncated") === "true",
  };
}

export const fetchIsacLeadExport = (params: URLSearchParams, accessToken: string) =>
  fetchIsacExport(urls.leadExport(params), accessToken);
