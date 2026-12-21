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

import { useEffect, useRef, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { authedDelete, authedGet, authedPost, authedPut, HttpError } from "@api/http";
import { httpRetry } from "@api/errors";
import { isacServiceUrls as urls } from "@config/apiConfig";
import { isacErrorMessage } from "../lib/isacError";
import type { IsacLeadPage } from "../api/isacTypes";
import { fetchIsacExport, required, RUN_POLL_MS, runPollInterval, useBase, useIsacMe } from "../api/useIsac";
import type {
  ActivityLogPage,
  ActivitySummary,
  EnrichBackfillRun,
  EnrichBackfillStart,
  EnrichEntity,
  IndustryMapping,
  LeadBackfillRun,
  LeadSyncReport,
  LeadSyncRunRow,
  NaicsCode,
  StageAlertsRun,
  StageAlertsStatus,
} from "./adminTypes";

const ROOT = ["isac", "admin"] as const;

/** True when ISAC itself treats the caller as an admin; it refuses everything here otherwise. */
export function useIsIsacAdmin(): boolean {
  return useIsacMe().data?.role === "admin";
}

/** A job's "running" flag, re-read while it stays true: shows a run started elsewhere. */
export function useRunningFlag(name: string, url: string) {
  const { getAccessToken, ready } = useBase();
  return useQuery<{ running: boolean }>({
    queryKey: [...ROOT, "running", name],
    enabled: ready,
    queryFn: async () => authedGet<{ running: boolean }>(url, await getAccessToken()),
    refetchInterval: (q) => (q.state.data?.running ? RUN_POLL_MS : false),
    retry: httpRetry,
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Reads a run until it leaves "running", stopping quietly once the page is gone. Each read goes to `onRead`. */
export function useWatchRun() {
  const { getAccessToken } = useBase();
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const watch = async <T extends { status: string }>(url: string, onRead?: (run: T) => void): Promise<T | null> => {
    for (;;) {
      if (!alive.current) return null;
      const run = await authedGet<T>(url, await getAccessToken());
      if (!alive.current) return null;
      onRead?.(run);
      if (run.status !== "running") return run;
      await sleep(RUN_POLL_MS);
    }
  };
  return { watch, alive };
}

// ---- canonical lead backfill -------------------------------------------------

export function useStartLeadBackfill() {
  const { getAccessToken } = useBase();
  return useMutation({
    mutationFn: async () => required(await authedPost<{ run_id: string }>(urls.leadBackfill, await getAccessToken(), {}), "run id"),
  });
}

export function useLeadBackfillRun(runId: string | null) {
  const { getAccessToken, ready } = useBase();
  return useQuery<LeadBackfillRun>({
    queryKey: [...ROOT, "lead-backfill", runId ?? ""],
    enabled: ready && runId !== null,
    queryFn: async () => authedGet<LeadBackfillRun>(urls.leadBackfillRun(runId!), await getAccessToken()),
    refetchInterval: (q) => runPollInterval(q.state),
    retry: httpRetry,
  });
}

// ---- enrichment backfill -------------------------------------------------------

/** Leads enriched and still waiting, across the whole backlog. */
export function useEnrichProgress(enabled: boolean) {
  const { getAccessToken, ready } = useBase();
  return useQuery({
    queryKey: [...ROOT, "enrich-progress"],
    enabled: ready && enabled,
    queryFn: async () => {
      const token = await getAccessToken();
      const count = async (filter: string) =>
        (await authedGet<IsacLeadPage>(urls.leadList(new URLSearchParams({ enrichment_filter: filter, page_size: "1" })), token)).total;
      const [enriched, pending] = await Promise.all([count("enriched"), count("none")]);
      return { enriched, pending };
    },
    retry: httpRetry,
  });
}

export const MAX_ENRICH_BATCH = 500;

export interface EnrichLoop {
  running: boolean;
  run: EnrichBackfillRun | null;
  batches: number;
  /** Totals across every batch of this start. */
  tally: { ok: number; failed: number; ineligible: number };
  info: string | null;
  error: string | null;
  /** Stop couldn't cancel the batch in flight: no new batch starts, but this one may run on. */
  cancelError: string | null;
  /** What the current or last start enriched, so its result keeps its own label. */
  entity: EnrichEntity | null;
}

const IDLE: EnrichLoop = {
  running: false,
  run: null,
  batches: 0,
  tally: { ok: 0, failed: 0, ineligible: 0 },
  info: null,
  error: null,
  cancelError: null,
  entity: null,
};

/**
 * Enrichment backfill, batch by batch. Each batch spends credits, so nothing is retried:
 * a failed start or read ends the loop. "Until done" starts the next batch only after a
 * clean finish, and Stop cancels the batch in flight on ISAC's side.
 */
export function useEnrichBackfill(onBusyElsewhere: () => void) {
  const { getAccessToken } = useBase();
  const qc = useQueryClient();
  const { watch, alive } = useWatchRun();
  const [state, setState] = useState<EnrichLoop>(IDLE);
  const stopped = useRef(false);
  const runId = useRef<string | null>(null);
  const patch = (p: Partial<EnrichLoop> | ((s: EnrichLoop) => Partial<EnrichLoop>)) => {
    if (alive.current) setState((s) => ({ ...s, ...(typeof p === "function" ? p(s) : p) }));
  };

  const start = async (opts: { entity: EnrichEntity; sources: string[]; count: number; untilDone: boolean }) => {
    stopped.current = false;
    setState({ ...IDLE, running: true, entity: opts.entity });
    try {
      for (;;) {
        const r = required(
          await authedPost<EnrichBackfillStart>(urls.enrichBackfill, await getAccessToken(), {
            entity: opts.entity,
            sources: opts.sources,
            count: opts.count,
          }),
          "run",
        );
        if (r.status === "empty" || !r.run_id) {
          patch({ info: r.message ?? "Nothing left to enrich in range." });
          return;
        }
        runId.current = r.run_id;
        // Leaving ends the loop, so with more batches to come the page must stay open.
        const leave = opts.untilDone ? "Keep this page open until it finishes." : "You can leave this page.";
        patch((s) => ({ batches: s.batches + 1, info: `Enriching ${r.selected.toLocaleString()} ${opts.entity}… ${leave}` }));
        // Stop pressed while this batch was being started: cancel it now that it has an id.
        if (stopped.current) await cancel();
        const done = await watch<EnrichBackfillRun>(urls.enrichBackfillRun(r.run_id), (run) => patch({ run }));
        if (!done) return;
        patch((s) => ({
          tally: { ok: s.tally.ok + (done.ok ?? 0), failed: s.tally.failed + (done.failed ?? 0), ineligible: s.tally.ineligible + (done.ineligible ?? 0) },
        }));
        void qc.invalidateQueries({ queryKey: [...ROOT, "enrich-progress"] });
        if (done.status !== "done" || !opts.untilDone || stopped.current) {
          if (done.status === "cancelled") patch({ info: "Stopped. Records already enriched keep their data." });
          return;
        }
      }
    } catch (e) {
      if (e instanceof HttpError && e.status === 409) {
        patch({ info: "An enrichment run is already in progress. Watching it." });
        onBusyElsewhere();
      } else {
        patch({ error: isacErrorMessage(e) });
      }
    } finally {
      runId.current = null;
      patch({ running: false });
    }
  };

  async function cancel() {
    const id = runId.current;
    if (!id) return;
    try {
      await authedPost<unknown>(urls.enrichBackfillCancel(id), await getAccessToken(), {});
      patch({ cancelError: null });
    } catch (e) {
      console.error("Couldn't cancel enrichment backfill run", id, e);
      patch({ cancelError: isacErrorMessage(e) });
    }
  }

  // No further batch starts once stopped, even if the cancel fails; Stop can be pressed again to retry it.
  const stop = async () => {
    stopped.current = true;
    patch({ info: "Stopping after the current record…" });
    await cancel();
  };

  return { ...state, start, stop, dismiss: () => patch({ info: null, error: null, cancelError: null }) };
}

// ---- Salesforce sync backfill ------------------------------------------------------

export const RUNS_PER_PAGE = 10;

/** One page of live batches; dry-run previews are not listed. */
export function useLeadSyncRuns(page: number) {
  const { getAccessToken, ready } = useBase();
  return useQuery({
    queryKey: [...ROOT, "lead-sync", "runs", page],
    enabled: ready,
    queryFn: async () => {
      const params = new URLSearchParams({ type: "bulk", mode: "live", limit: String(RUNS_PER_PAGE), page: String(page) });
      const r = await authedGet<{ items: LeadSyncRunRow[]; total?: number }>(urls.leadSyncBulkRuns(params), await getAccessToken());
      const items = r.items.filter((i) => !i.dry_run);
      return { items, total: r.total ?? items.length };
    },
    placeholderData: keepPreviousData,
    retry: httpRetry,
  });
}

/** Where the next batch continues: the latest live batch's cursor. */
export function useLeadSyncCursor() {
  const { getAccessToken, ready } = useBase();
  return useQuery({
    queryKey: [...ROOT, "lead-sync", "cursor"],
    enabled: ready,
    queryFn: async () => {
      const params = new URLSearchParams({ type: "bulk", mode: "live", limit: "10" });
      const r = await authedGet<{ items: LeadSyncRunRow[] }>(urls.leadSyncBulkRuns(params), await getAccessToken());
      return r.items.find((i) => !i.dry_run && i.cursor)?.cursor ?? null;
    },
    retry: httpRetry,
  });
}

export function useLeadSyncFailedTotal() {
  const { getAccessToken, ready } = useBase();
  return useQuery({
    queryKey: [...ROOT, "lead-sync", "failed"],
    enabled: ready,
    queryFn: async () => (await authedGet<{ total: number }>(urls.leadSyncFailed(new URLSearchParams({ page_size: "1" })), await getAccessToken())).total,
    retry: httpRetry,
  });
}

/** Starting, stopping and reading Salesforce sync batches. A start writes to Salesforce, so it is never retried. */
export function useLeadSyncApi() {
  const { getAccessToken } = useBase();
  const qc = useQueryClient();
  return {
    start: async (body: Record<string, unknown>) =>
      required(await authedPost<{ run_id: string }>(urls.leadSyncBulk, await getAccessToken(), body), "run id").run_id,
    runUrl: (runId: string) => urls.syncRun(runId),
    cancel: async (runId: string) => {
      await authedPost<unknown>(urls.leadSyncBulkCancel(runId), await getAccessToken(), {});
    },
    report: async (runId: string, refresh = false) =>
      authedGet<LeadSyncReport>(urls.leadSyncBulkReport(runId, refresh ? new URLSearchParams({ refresh: "true" }) : undefined), await getAccessToken()),
    download: async (url: string) => fetchIsacExport(url, await getAccessToken()),
    refreshLists: () => void qc.invalidateQueries({ queryKey: [...ROOT, "lead-sync"] }),
  };
}

// ---- stage alerts --------------------------------------------------------------------

export function useStageAlertsStatus() {
  const { getAccessToken, ready } = useBase();
  return useQuery<StageAlertsStatus>({
    queryKey: [...ROOT, "stage-alerts"],
    enabled: ready,
    queryFn: async () => authedGet<StageAlertsStatus>(urls.stageAlertsStatus, await getAccessToken()),
    retry: httpRetry,
  });
}

export function useSendStageAlertTest() {
  const { getAccessToken } = useBase();
  return useMutation({
    mutationFn: async () => required(await authedPost<{ ok: boolean; to: string }>(urls.stageAlertsTestEmail, await getAccessToken(), {}), "result"),
  });
}

/** Emails followers about every pending move, so it is never retried. */
export function useRunStageAlerts() {
  const { getAccessToken } = useBase();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => required(await authedPost<StageAlertsRun>(urls.stageAlertsRun, await getAccessToken(), {}), "result"),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [...ROOT, "stage-alerts"] }),
  });
}

// ---- activity log --------------------------------------------------------------------

export function useActivitySummary(days: number) {
  const { getAccessToken, ready } = useBase();
  return useQuery<ActivitySummary>({
    queryKey: [...ROOT, "activity", "summary", days],
    enabled: ready,
    queryFn: async () => authedGet<ActivitySummary>(urls.activitySummary(new URLSearchParams({ days: String(days) })), await getAccessToken()),
    placeholderData: keepPreviousData,
    retry: httpRetry,
  });
}

export const USER_LOG_PAGE = 25;

/** One person's actions since `dateFrom`, a page at a time; read only once their row is opened. */
export function useUserActivity(userSub: string, dateFrom: string, page: number, enabled: boolean) {
  const { getAccessToken, ready } = useBase();
  return useQuery<ActivityLogPage>({
    queryKey: [...ROOT, "activity", "user", userSub, dateFrom, page],
    enabled: ready && enabled,
    queryFn: async () =>
      authedGet<ActivityLogPage>(
        urls.activityLogs(new URLSearchParams({ user_sub: userSub, date_from: dateFrom, page: String(page), page_size: String(USER_LOG_PAGE) })),
        await getAccessToken(),
      ),
    placeholderData: keepPreviousData,
    retry: httpRetry,
  });
}

// ---- NAICS → Salesforce Industry mapping ------------------------------------------

const INDUSTRY = [...ROOT, "industry"] as const;

export function useIndustryMapping() {
  const { getAccessToken, ready } = useBase();
  return useQuery<IndustryMapping>({
    queryKey: [...INDUSTRY, "mapping"],
    enabled: ready,
    queryFn: async () => authedGet<IndustryMapping>(urls.industryMapping, await getAccessToken()),
    retry: httpRetry,
  });
}

export function useNaicsSearch(q: string) {
  const { getAccessToken, ready } = useBase();
  const term = q.trim();
  return useQuery<NaicsCode[]>({
    queryKey: [...INDUSTRY, "naics", term],
    enabled: ready && term.length > 0,
    queryFn: async () => (await authedGet<{ results: NaicsCode[] }>(urls.industryNaics(term), await getAccessToken())).results,
    placeholderData: keepPreviousData,
    retry: httpRetry,
  });
}

/** Maps a prefix to an industry (`industry` set) or unmaps it (`industry` null). */
export function useSaveIndustryPrefix() {
  const { getAccessToken } = useBase();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ prefix, industry }: { prefix: string; industry: string | null }) => {
      const token = await getAccessToken();
      if (industry === null) await authedDelete(urls.industryPrefix(prefix), token);
      else await authedPut(urls.industryPrefix(prefix), token, { industry });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: INDUSTRY }),
  });
}
