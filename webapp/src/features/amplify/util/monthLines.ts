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

import type { CoinConversion, HistoryItem, LedgerEntry } from "../api/amplifyTypes";
import { coinsText, ordinal, pointsText, type MonthlyCoins } from "./coins";
import { num, utcDayShort } from "./dashboardFormat";

/** The UTC calendar month (`YYYY-MM`) of an API timestamp; the monthly rule counts UTC months. */
export function monthKey(timestamp: string): string {
  const d = new Date(timestamp);
  return Number.isNaN(d.getTime()) ? timestamp.slice(0, 7) : d.toISOString().slice(0, 7);
}

/** "November", or "November 2025" outside the current year. */
export function monthName(month: string, now: Date): string {
  const [y, m] = month.split("-").map(Number);
  const name = new Date(Date.UTC(y, (m || 1) - 1, 1)).toLocaleString("en-US", { month: "long", timeZone: "UTC" });
  return y === now.getUTCFullYear() ? name : `${name} ${y}`;
}

/** What the month line needs besides the rows. */
export interface MonthLineContext {
  /** Points per month from GET /me/points `monthly` (`month` as `YYYY-MM…`). */
  monthlyPoints: ReadonlyMap<string, number>;
  /** The monthly rule's numbers (GET /me/points `coins`), or null under the older block rule. */
  monthly: MonthlyCoins | null;
  now: Date;
  /**
   * Whether every history row is loaded (no next page). With paged history a closed month's settled rows may not be
   * loaded yet, so without them its outcome isn't known: the line then gives the points only.
   */
  complete?: boolean;
}

/** Points per `YYYY-MM` from GET /me/points `monthly`. */
export function monthlyPointsMap(monthly: readonly { month: string; points: number }[] | undefined): Map<string, number> {
  const map = new Map<string, number>();
  for (const m of monthly ?? []) map.set(m.month.slice(0, 7), m.points);
  return map;
}

const isLedger = (item: HistoryItem): item is LedgerEntry => item.kind !== "COIN_CONVERSION";

/**
 * The line above a month's activity, saying what that month's points became, e.g. "November · 150 points · converted
 * to 15 Coins", "October · 60 points · under 100: not converted, points don't carry over" or, for the current month,
 * "December · 60 of 100 so far · under 100 at month end, these points won't convert or carry over". A closed month
 * that didn't convert doesn't quote today's target (an admin can change it later).
 *
 * @param month - `YYYY-MM`
 * @param rows - Every history row loaded so far (all months): a month's Coins are on the conversion that took its rows
 */
export function monthLineText(month: string, rows: readonly HistoryItem[], ctx: MonthLineContext): string {
  const label = monthName(month, ctx.now);
  const ledger = rows.filter(isLedger).filter((r) => monthKey(r.createdAt) === month);
  const points = ctx.monthlyPoints.get(month) ?? ledger.reduce((sum, r) => sum + r.points, 0);
  const rule = ctx.monthly;
  if (!rule) return `${label} · ${pointsText(points)}`;
  const target = num(rule.threshold);

  if (month === ctx.now.toISOString().slice(0, 7)) {
    if (rule.reached) {
      const on = utcDayShort(rule.convertsOn);
      return `${label} · ${pointsText(rule.monthPoints)} so far · will convert ${on ? `on ${on}` : "next month"}`;
    }
    return (
      `${label} · ${num(rule.monthPoints)} of ${target} so far · ` +
      `under ${target} at month end, these points won't convert or carry over`
    );
  }

  const monthRows = ledger.filter((r) => !r.earlierPoints);
  const paid = new Set(monthRows.filter((r) => r.settlement === "PAID" && r.coinReference).map((r) => r.coinReference));
  if (paid.size > 0) {
    const coins = rows
      .filter((r): r is CoinConversion => r.kind === "COIN_CONVERSION" && paid.has(r.reference))
      .reduce((sum, c) => sum + c.coins, 0);
    return `${label} · ${pointsText(points)} · ${coins > 0 ? `converted to ${coinsText(coins)}` : "converted to Coins"}`;
  }
  if (ledger.some((r) => r.earlierPoints && r.settlement === "PAID")) {
    return `${label} · ${pointsText(points)} · converted with the one-time catch-up`;
  }
  if (ledger.some((r) => r.earlierPoints && r.settlement === "EXPIRED")) {
    return `${label} · ${pointsText(points)} · earlier points under the target: not converted`;
  }
  if (monthRows.some((r) => r.settlement === "EXPIRED")) {
    // Decided: it didn't reach the target of its time, which today's (editable) target may not be.
    return `${label} · ${pointsText(points)} · not converted (under the monthly target); points don't carry over`;
  }
  // No settled row loaded: with more history to load, its paid or expired rows may simply not be here yet.
  if (!ctx.complete) return `${label} · ${pointsText(points)}`;
  if (points < rule.threshold) {
    return `${label} · ${pointsText(points)} · under ${target}: won't convert, points don't carry over`;
  }
  // Reached the target and not decided yet: it converts on the next conversion day.
  return `${label} · ${pointsText(points)} · converts on the ${ordinal(rule.conversionDay)}`;
}
