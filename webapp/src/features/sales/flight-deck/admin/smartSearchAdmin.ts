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
  /** When it was last indexed, in Unix seconds; null when it has not been. */
  indexedAt: number | null;
}

/** How far a "re-index everything" run has got. */
export interface ReindexProgress {
  total: number;
  done: number;
  failed: number;
  /** True once an admin asked it to stop, while it finishes what is already being indexed. */
  stopping: boolean;
}

/** What indexing everything again would involve, as the admin is shown it before confirming. */
export interface ReindexEstimate {
  itemsToReindex: number;
  /** At least this long, when it could be worked out. */
  estimatedMinutes: number | null;
  /** An indexing run of some kind is already going. */
  running: boolean;
}

/** What starting it answered: whether it started, and if not, why. */
export interface ReindexStartAnswer {
  started: boolean;
  reason: string | null;
  items: number;
}

export interface IndexStatusPage {
  items: IndexStatusItem[];
  page: number;
  totalPages: number;
  totalCount: number;
  /** True when the totals are an upper bound, not exact. */
  countIsApproximate: boolean;
  running: boolean;
  /** Set while a "re-index everything" run is going. */
  reindex?: ReindexProgress | null;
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

/** A length of time in words an admin can plan around: "about 5 minutes", "about 2 hours", "about 2 hours 30 minutes". */
export function durationText(minutes: number): string {
  const total = Math.max(1, Math.round(minutes));
  if (total < 60) return `${total} minute${total === 1 ? "" : "s"}`;
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  const hoursText = `${hours} hour${hours === 1 ? "" : "s"}`;
  return rest === 0 ? hoursText : `${hoursText} ${rest} minute${rest === 1 ? "" : "s"}`;
}

/** What the admin is told once they asked to index everything again. */
export function reindexStartedMessage(items: number): string {
  return `Started! ${items} item${items === 1 ? " is" : "s are"} being indexed in the background. Search keeps working meanwhile. Click Refresh anytime to see how far it has got.`;
}

/** What the admin is told once indexing everything again is over. */
export function reindexFinishedMessage(progress: ReindexProgress): string {
  const head = progress.stopping ? "Stopped indexing everything again" : "Finished indexing everything again";
  // Neither done nor failed: it was never reached (the run stopped early) or could no longer be indexed when its turn came.
  const left = Math.max(0, progress.total - progress.done - progress.failed);
  let text = `${head}: ${progress.done} of ${progress.total} done`;
  if (progress.failed > 0) text += `, ${progress.failed} could not be finished`;
  if (left > 0) text += `, ${left} not reached`;
  text += ".";
  if (progress.failed > 0) text += " Those that could not be finished are taken out of search and listed under Unindexed Content with the reason. Use Retry on them once they are fixed.";
  if (left > 0) text += progress.stopping ? " Starting it again indexes everything again." : " The run stopped early, or they can no longer be indexed. Starting it again indexes everything again.";
  return text;
}

/** When something was last indexed, as an admin reads it, in their own time zone: "2 Jan 2027, 14:05". */
export function indexedAtText(seconds: number): string {
  return new Date(seconds * 1000).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** The start of a day typed as yyyy-mm-dd, in the admin's own time zone, in Unix seconds; null when it is not a real date. */
export function dayStartSeconds(typed: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typed);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(year, month - 1, day);
  // A day that does not exist (31 February) rolls over into the next month: that is not a date.
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return Math.floor(date.getTime() / 1000);
}

/** A day as the date box wants it (yyyy-mm-dd), in the admin's own time zone: 0 is today, 1 is yesterday. */
export function localDateText(daysAgo: number): string {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
