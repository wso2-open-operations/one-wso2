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

import type { ParEmployeeSummary } from "../api/types";

/**
 * When the Employee PAR Summary says a shared PAR was completed: when it last changed, as the database's clock shows
 * it. Nothing for one not shared.
 */
export function completedOn(summary: ParEmployeeSummary): string | undefined {
  return summary.parLeadStatus === "SHARED" ? summary.parUpdatedOn : undefined;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/;
const CLOCK_TIME_RE = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})/;

/** A `YYYY-MM-DD` date as "Jun 16, 2025": read from the text, so it's the same day in every time zone. */
export function formatSummaryDate(value: string): string {
  const match = DATE_RE.exec(value);
  const month = match ? MONTHS[Number(match[2]) - 1] : undefined;
  if (!match || !month) return value;
  return `${month} ${Number(match[3])}, ${match[1]}`;
}

/**
 * A database clock time such as "2025-06-16 15:45:21.341647" as "Jun 16, 2025, 03:45 PM". Not converted to the
 * viewer's time zone, so everyone sees the same time.
 */
export function formatClockTime(value: string): string {
  const match = CLOCK_TIME_RE.exec(value);
  if (!match) return value;
  const [, day, hours, minutes] = match;
  const hour = Number(hours);
  return `${formatSummaryDate(day)}, ${String(hour % 12 || 12).padStart(2, "0")}:${minutes} ${hour < 12 ? "AM" : "PM"}`;
}

/** Who shared a PAR the system rated after a missed deadline. */
export const SHARED_BY_SYSTEM = "SYSTEM";

/** An employee's PARs, newest cycle first. */
export function newestCycleFirst(summaries: ParEmployeeSummary[]): ParEmployeeSummary[] {
  return [...summaries].sort((a, b) => b.parCycleId - a.parCycleId);
}

/** Who the summary names as having shared a PAR: whoever shared it, or the lead when the PAR doesn't say. */
export function sharedByEmail(summary: ParEmployeeSummary): string | undefined {
  return summary.parSharedBy || summary.parLeadEmail || undefined;
}
