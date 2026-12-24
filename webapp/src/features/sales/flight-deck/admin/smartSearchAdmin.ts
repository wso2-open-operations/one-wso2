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

export interface IndexFailure {
  contentId: number;
  description: string;
  contentLink: string;
  routePath: string;
  errorMessage: string;
  updatedOn: string;
  /** The content itself is switched off. */
  contentHidden: boolean;
  /** The page it is on, or a page above that, is hidden. */
  pageHidden: boolean;
}

export type IndexStatus = "not_started" | "queued" | "in_progress" | "indexed" | "failed";

export const STATUS_META: Record<IndexStatus, { label: string; color: "default" | "info" | "success" | "error" | "warning" }> = {
  not_started: { label: "Not started", color: "default" },
  queued: { label: "Queued", color: "warning" },
  in_progress: { label: "In progress", color: "info" },
  indexed: { label: "Indexed", color: "success" },
  failed: { label: "Failed", color: "error" },
};

export const STATUS_ORDER: readonly IndexStatus[] = ["not_started", "queued", "in_progress", "indexed", "failed"];

export interface IndexStatusItem {
  contentId: number;
  description: string;
  contentType: string;
  contentSubtype: string | null;
  contentLink: string;
  routePath: string;
  contentHidden: boolean;
  pageHidden: boolean;
  status: IndexStatus;
  failureReason: string | null;
}

export interface IndexStatusPage {
  items: IndexStatusItem[];
  page: number;
  totalPages: number;
  totalCount: number;
  /** True when the totals are an upper bound, not exact. */
  countIsApproximate: boolean;
  running: boolean;
}

/** Page sizes: failures on the first screen, and rows on the status list by default. */
export const FAILURES_PER_PAGE = 10;
export const STATUS_PAGE_SIZE = 20;

/** How long after a retry the result is looked for: after the backend's own 65-second wait, so its answer can be read. */
export const RETRY_CHECK_AFTER_MS = 75_000;

/** A content missing from the list is simply not a known failure; a failure is a new answer only when its time moved, since the old record can still be listed right after a retry. */
export function describeRetryOutcome(fresh: readonly IndexFailure[], contentId: number, updatedBefore: string | undefined): { message: string; resolved: boolean } {
  const failing = fresh.find((e) => e.contentId === contentId);
  if (!failing) return { message: "No failure so far - this content is indexed or still being indexed. If it fails, it will show up here.", resolved: true };
  if (failing.updatedOn !== updatedBefore) return { message: `This still failed to index: ${failing.errorMessage}`, resolved: true };
  return { message: "", resolved: false };
}

/** Previewing "Index everything" with a maximum: the backend returns whole pages, so the totals and last page are cut to the maximum. */
export function previewWindow(data: IndexStatusPage, limit: number, pageSize: number): IndexStatusPage {
  const totalCount = Math.min(data.totalCount, limit);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const page = Math.min(data.page, totalPages);
  const remaining = totalCount - (page - 1) * pageSize;
  return { ...data, totalCount, totalPages, page, items: data.items.slice(0, Math.max(0, remaining)) };
}

/** A number typed in a box: empty or not a real number is "none", otherwise a whole number from 1 up to the largest a browser holds exactly. */
export function positiveCount(typed: string): string {
  if (typed.trim() === "") return "";
  const n = Number(typed);
  return Number.isFinite(n) ? String(Math.min(Number.MAX_SAFE_INTEGER, Math.max(1, Math.floor(n)))) : "";
}

export function indexEverythingMessage(started: boolean, retryFailed: boolean, limit: string): string {
  if (!started) return "This is already in progress from before - it hasn't finished yet. Click Refresh to check how it's going.";
  const target = limit ? `up to ${limit} items` : "everything";
  const action = retryFailed ? (limit ? `retry up to ${limit} failed items` : "retry every failed item") : `index ${target}`;
  return `Started! We'll ${action} matching these filters. This keeps going on its own - click Refresh anytime to check progress.`;
}
