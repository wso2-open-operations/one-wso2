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

import type { PastLeaderboard } from "../api/amplifyTypes";

/** The first month with a board (Amplify phase 1 went live in October 2026). The backend refuses anything earlier. */
export const HISTORY_START = "2026-10";

/** The most closed months the picker offers. */
export const PAST_MONTHS_OFFERED = 12;

/** `YYYY-MM` of the UTC month holding `d`. */
function monthKey(year: number, monthIndex: number): string {
  const d = new Date(Date.UTC(year, monthIndex, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * The closed months, newest first: last month, then back at most `count` months, never before `HISTORY_START`.
 * Months are UTC, like the boards, so the month that just ended is offered as soon as it has ended in UTC.
 */
export function closedMonths(now: Date = new Date(), count = PAST_MONTHS_OFFERED): string[] {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  // `YYYY-MM` strings compare in date order.
  return Array.from({ length: count }, (_, i) => monthKey(y, m - 1 - i)).filter((k) => k >= HISTORY_START);
}

/** "November 2026" for `2026-11`; the input unchanged when it isn't a month. */
export function monthTitle(month: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return month;
  const d = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return d.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

/** One CSV cell: quoted when it holds a comma, quote or line break, and never read as a formula by a spreadsheet. */
export function csvCell(value: string | number | null | undefined): string {
  let s = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** The board as CSV: rank, name, email, points, reachedAt, one row per person in rank order. */
export function pastLeaderboardCsv(board: PastLeaderboard): string {
  const rows = [["rank", "name", "email", "points", "reachedAt"].join(",")];
  for (const e of board.entries) {
    rows.push([e.rank, e.displayName, e.email, e.points, e.reachedAt].map(csvCell).join(","));
  }
  return `${rows.join("\r\n")}\r\n`;
}
